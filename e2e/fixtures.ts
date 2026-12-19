import AxeBuilder from '@axe-core/playwright';
import {
  test as base,
  _electron as electron,
  type ElectronApplication,
  expect,
  type Page,
  type TestInfo,
} from '@playwright/test';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const projectRoot = path.resolve(__dirname, '..');
const e2eAppDir = path.join(projectRoot, '.vite/e2e');
const visualProofDir = path.join(projectRoot, 'test-results/visual-proof');
const require = createRequire(path.join(projectRoot, 'package.json'));

const DEFAULT_LAUNCH_WINDOW_SIZE = {
  height: 740,
  width: 1120,
} as const;

const MINIMUM_LAUNCH_WINDOW_SIZE = {
  height: 620,
  width: 900,
} as const;

const VISUAL_PROOF_VIEWPORT = {
  height: 800,
  width: 1280,
} as const;

const BLOCKING_A11Y_IMPACTS = new Set(['critical', 'serious']);

const BLOCKED_ENV_KEYS = new Set(['ELECTRON_RUN_AS_NODE', 'NODE_OPTIONS']);
const BLOCKED_ENV_PREFIXES = ['CONVEX_', 'VITE_'];
// WHY: TensorFlow Lite writes this informational CPU delegate message to C++ stderr, which MediaPipe's Emscripten runtime forwards to console.error.
const BENIGN_MEDIAPIPE_CONSOLE_ERRORS = new Set([
  'INFO: Created TensorFlow Lite XNNPACK delegate for CPU.',
]);
const LOCAL_ENV_FILE_NAMES = [
  '.env',
  '.env.local',
  '.env.development',
  '.env.development.local',
  '.env.production',
  '.env.production.local',
];

type ElectronFixtures = {
  electronApp: ElectronApplication;
  launchElectron: (
    userDataDir: string,
    options?: LaunchElectronOptions,
  ) => Promise<ElectronApplication>;
  page: Page;
  userDataDir: string;
};

type LaunchedAppRecord = {
  app: ElectronApplication;
  capturedTracePath: null | string;
  closed: boolean;
  originalClose: () => Promise<void>;
  tracingActive: boolean;
};

type LaunchElectronOptions = {
  extraArgs?: readonly string[];
  useFakeMedia?: boolean;
};

const resolveElectronBinary = (): string => {
  const electronPath: unknown = require('electron');
  if (typeof electronPath !== 'string' || electronPath.length === 0) {
    throw new Error('Failed to resolve Electron binary path');
  }
  return electronPath;
};

const readLocalEnvKeys = async (): Promise<Set<string>> => {
  const keys = new Set<string>();
  await Promise.all(
    LOCAL_ENV_FILE_NAMES.map(async (fileName) => {
      try {
        const content = await fs.readFile(
          path.join(projectRoot, fileName),
          'utf8',
        );
        for (const rawLine of content.split(/\r?\n/u)) {
          const line = rawLine.trim();
          if (line.length === 0 || line.startsWith('#')) {
            continue;
          }
          const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/u.exec(
            line,
          );
          if (match?.[1]) {
            keys.add(match[1]);
          }
        }
      } catch {
        return;
      }
    }),
  );
  return keys;
};

const buildSanitizedEnv = async (): Promise<Record<string, string>> => {
  const localEnvKeys = await readLocalEnvKeys();
  const env: Record<string, string> = {};

  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined) {
      continue;
    }
    if (
      BLOCKED_ENV_KEYS.has(key) ||
      localEnvKeys.has(key) ||
      BLOCKED_ENV_PREFIXES.some((prefix) => key.startsWith(prefix))
    ) {
      continue;
    }
    env[key] = value;
  }

  env.NODE_ENV = 'test';
  const e2eConvexUrl = process.env.E2E_CONVEX_URL?.trim();
  if (e2eConvexUrl) {
    env.VITE_CONVEX_URL = e2eConvexUrl;
  }

  return env;
};

const getElectronArgs = (
  userDataDir: string,
  options?: LaunchElectronOptions,
): string[] => {
  const args = [e2eAppDir, `--user-data-dir=${userDataDir}`];
  const isLinuxRoot =
    process.platform === 'linux' &&
    typeof process.getuid === 'function' &&
    process.getuid() === 0;

  if (process.platform === 'linux' && (process.env.CI || isLinuxRoot)) {
    args.push('--no-sandbox', '--disable-dev-shm-usage');
    if (options?.useFakeMedia) {
      // WHY: @mediapipe/tasks-vision uploads video frames via WebGL even on the CPU delegate, so Linux CI needs SwiftShader instead of --disable-gpu.
      args.push(
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
      );
    } else {
      args.push('--disable-gpu');
    }
  }

  if (options?.useFakeMedia) {
    args.push(
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
    );
  }

  if (options?.extraArgs) {
    args.push(...options.extraArgs);
  }

  return args;
};

const launchApp = async (
  userDataDir: string,
  options?: LaunchElectronOptions,
): Promise<ElectronApplication> => {
  const executablePath = resolveElectronBinary();
  const env = await buildSanitizedEnv();

  return await electron.launch({
    args: getElectronArgs(userDataDir, options),
    cwd: projectRoot,
    env,
    executablePath,
  });
};

export const test = base.extend<ElectronFixtures>({
  electronApp: async ({ launchElectron, userDataDir }, use) => {
    const app = await launchElectron(userDataDir);
    await use(app);
  },
  launchElectron: async ({}, use, testInfo) => {
    const launched: LaunchedAppRecord[] = [];
    const monitoredPages = new WeakSet<Page>();
    const runtimeErrors: string[] = [];
    const preCloseTraceState: {
      count: number;
      dirPromise: null | Promise<string>;
    } = {
      count: 0,
      dirPromise: null,
    };

    const getPreCloseTraceDir = (): Promise<string> => {
      if (!preCloseTraceState.dirPromise) {
        preCloseTraceState.dirPromise = fs.mkdtemp(
          path.join(os.tmpdir(), 'upright-e2e-traces-'),
        );
      }
      return preCloseTraceState.dirPromise;
    };

    const attachWindowDiagnostics = (window: Page): void => {
      if (monitoredPages.has(window)) {
        return;
      }
      monitoredPages.add(window);
      window.on('pageerror', (error) => {
        runtimeErrors.push(`pageerror: ${error.stack ?? error.message}`);
      });
      window.on('console', (message) => {
        if (
          message.type() === 'error' &&
          !BENIGN_MEDIAPIPE_CONSOLE_ERRORS.has(message.text().trim())
        ) {
          runtimeErrors.push(`console.error: ${message.text()}`);
        }
      });
    };

    const captureTraceBeforeClose = async (
      record: LaunchedAppRecord,
    ): Promise<void> => {
      if (!record.tracingActive || record.closed) {
        return;
      }
      record.tracingActive = false;
      try {
        const traceDir = await getPreCloseTraceDir();
        preCloseTraceState.count += 1;
        const tempTracePath = path.join(
          traceDir,
          `pre-close-${String(preCloseTraceState.count)}.zip`,
        );
        await record.app.context().tracing.stop({ path: tempTracePath });
        record.capturedTracePath = tempTracePath;
      } catch {
        return;
      }
    };

    try {
      await use(async (dir, options) => {
        const app = await launchApp(dir, options);
        const originalClose = app.close.bind(app);
        const record: LaunchedAppRecord = {
          app,
          capturedTracePath: null,
          closed: false,
          originalClose,
          tracingActive: false,
        };
        launched.push(record);

        let closePromise: null | Promise<void> = null;
        // WHY: Capture instance trace before mid-test app.close() (e.g. restart tests) so pre-restart traces are preserved on failure or in CI.
        app.close = async () => {
          if (!closePromise) {
            closePromise = (async () => {
              await captureTraceBeforeClose(record);
              await originalClose();
            })();
          }
          await closePromise;
        };

        app.on('close', () => {
          record.closed = true;
        });
        app.on('window', attachWindowDiagnostics);
        for (const existingWindow of app.windows()) {
          attachWindowDiagnostics(existingWindow);
        }

        // WHY: Playwright ignores use.trace for _electron.launch(), so start tracing explicitly on each Electron context.
        await app.context().tracing.start({
          screenshots: true,
          snapshots: true,
          sources: true,
        });
        record.tracingActive = true;

        return app;
      });
    } finally {
      const hasRuntimeErrors = runtimeErrors.length > 0;
      const failed =
        testInfo.status !== testInfo.expectedStatus || hasRuntimeErrors;
      const shouldSaveTrace = failed || Boolean(process.env.CI);

      if (failed) {
        let screenshotIndex = 0;
        for (const record of launched) {
          if (record.closed) {
            continue;
          }
          for (const window of record.app.windows()) {
            if (window.isClosed()) {
              continue;
            }
            const fileName =
              screenshotIndex === 0
                ? 'failure.png'
                : `failure-${String(screenshotIndex + 1)}.png`;
            const screenshotPath = testInfo.outputPath(fileName);
            try {
              await window.screenshot({ path: screenshotPath });
              await testInfo.attach(fileName, {
                contentType: 'image/png',
                path: screenshotPath,
              });
              screenshotIndex += 1;
            } catch {
              continue;
            }
          }
        }
      }

      let traceIndex = 0;
      for (const record of launched) {
        const traceName =
          traceIndex === 0
            ? 'trace.zip'
            : `trace-${String(traceIndex + 1)}.zip`;
        const attachmentName =
          traceIndex === 0 ? 'trace' : `trace-${String(traceIndex + 1)}`;

        if (record.capturedTracePath) {
          if (shouldSaveTrace) {
            try {
              const tracePath = testInfo.outputPath(traceName);
              await fs.mkdir(path.dirname(tracePath), { recursive: true });
              await fs.copyFile(record.capturedTracePath, tracePath);
              await testInfo.attach(attachmentName, {
                contentType: 'application/zip',
                path: tracePath,
              });
              traceIndex += 1;
            } catch {
              continue;
            }
          }
          continue;
        }

        if (!record.tracingActive || record.closed) {
          continue;
        }

        record.tracingActive = false;
        try {
          if (shouldSaveTrace) {
            const tracePath = testInfo.outputPath(traceName);
            await record.app.context().tracing.stop({ path: tracePath });
            await testInfo.attach(attachmentName, {
              contentType: 'application/zip',
              path: tracePath,
            });
            traceIndex += 1;
          } else {
            await record.app.context().tracing.stop();
          }
        } catch {
          continue;
        }
      }

      for (const record of launched) {
        if (!record.closed) {
          await record.originalClose().catch(() => undefined);
        }
      }

      if (preCloseTraceState.dirPromise) {
        const traceDir = await preCloseTraceState.dirPromise.catch(() => null);
        if (traceDir) {
          await fs
            .rm(traceDir, { force: true, recursive: true })
            .catch(() => undefined);
        }
      }
    }

    expect(
      runtimeErrors,
      'Unexpected renderer pageerror or console.error',
    ).toEqual([]);
  },
  page: async ({ electronApp }, use) => {
    const window = await electronApp.firstWindow();
    await window.waitForLoadState('domcontentloaded');
    await use(window);
  },
  userDataDir: async ({}, use) => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'upright-e2e-'));
    try {
      await use(dir);
    } finally {
      await fs.rm(dir, { force: true, recursive: true });
    }
  },
});

const waitForLayoutStability = async (page: Page): Promise<void> => {
  await page.evaluate(async () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    await document.fonts.ready;
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          resolve();
        });
      });
    });
  });
};

export const setVisualProofWindowSize = async (
  electronApp: ElectronApplication,
  page: Page,
): Promise<void> => {
  await electronApp.evaluate(({ BrowserWindow }, size) => {
    const [mainWindow] = BrowserWindow.getAllWindows();
    if (!mainWindow) {
      throw new Error('Expected an active Electron BrowserWindow');
    }
    mainWindow.setContentSize(size.width, size.height);
  }, VISUAL_PROOF_VIEWPORT);

  await page.setViewportSize(VISUAL_PROOF_VIEWPORT);
};

const assertNoHorizontalOverflow = async (
  page: Page,
  contextLabel = 'current viewport',
): Promise<void> => {
  const metrics = await page.evaluate(() => {
    const main = document.querySelector('main');
    return {
      clientWidth: document.documentElement.clientWidth,
      mainClientWidth: main ? main.clientWidth : null,
      mainScrollWidth: main ? main.scrollWidth : null,
      scrollWidth: document.documentElement.scrollWidth,
    };
  });

  expect(
    metrics.clientWidth,
    `Expected a non-zero viewport width for ${contextLabel}`,
  ).toBeGreaterThan(0);
  expect(
    metrics.scrollWidth,
    `Expected zero horizontal overflow for ${contextLabel} (scrollWidth=${String(metrics.scrollWidth)}, clientWidth=${String(metrics.clientWidth)})`,
  ).toBeLessThanOrEqual(metrics.clientWidth);
  if (metrics.mainClientWidth !== null && metrics.mainScrollWidth !== null) {
    expect(
      metrics.mainScrollWidth,
      `Expected zero main content horizontal overflow for ${contextLabel} (mainScrollWidth=${String(metrics.mainScrollWidth)}, mainClientWidth=${String(metrics.mainClientWidth)})`,
    ).toBeLessThanOrEqual(metrics.mainClientWidth);
  }
};

export const assertDefaultLaunchWindowLayout = async (
  electronApp: ElectronApplication,
  page: Page,
  contextLabel: string,
): Promise<void> => {
  const windowBounds = await electronApp.evaluate(({ BrowserWindow }) => {
    const [mainWindow] = BrowserWindow.getAllWindows();
    if (!mainWindow) {
      throw new Error('Expected an active Electron BrowserWindow');
    }
    const [width, height] = mainWindow.getSize();
    const [minWidth, minHeight] = mainWindow.getMinimumSize();
    return {
      minimumSize: { height: minHeight, width: minWidth },
      size: { height, width },
    };
  });

  expect(
    windowBounds.size,
    `Expected default Electron launch window size (${String(DEFAULT_LAUNCH_WINDOW_SIZE.width)}x${String(DEFAULT_LAUNCH_WINDOW_SIZE.height)}) for ${contextLabel}`,
  ).toEqual(DEFAULT_LAUNCH_WINDOW_SIZE);
  expect(
    windowBounds.minimumSize,
    `Expected minimum Electron window size (${String(MINIMUM_LAUNCH_WINDOW_SIZE.width)}x${String(MINIMUM_LAUNCH_WINDOW_SIZE.height)}) for ${contextLabel}`,
  ).toEqual(MINIMUM_LAUNCH_WINDOW_SIZE);

  await waitForLayoutStability(page);
  await assertNoHorizontalOverflow(
    page,
    `${contextLabel} (${String(windowBounds.size.width)}x${String(windowBounds.size.height)})`,
  );
};

export const assertNoCriticalOrSeriousA11yViolations = async (
  page: Page,
  contextLabel: string,
): Promise<void> => {
  await waitForLayoutStability(page);

  // WHY: Electron's Playwright context does not support Target.createTarget (context.newPage), which axe's partial finishRun uses.
  const results = await new AxeBuilder({ page })
    .setLegacyMode(true)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();

  const blockingViolations = results.violations
    .filter(
      (violation) =>
        violation.impact !== null &&
        violation.impact !== undefined &&
        BLOCKING_A11Y_IMPACTS.has(violation.impact),
    )
    .map((violation) => ({
      help: violation.help,
      helpUrl: violation.helpUrl,
      id: violation.id,
      impact: violation.impact,
      targets: violation.nodes.map((node) => node.target.join(' ')),
    }));

  expect(
    blockingViolations,
    `Expected zero critical or serious WCAG violations on ${contextLabel}`,
  ).toEqual([]);
};

export const captureVisualProof = async (
  page: Page,
  testInfo: TestInfo,
  name: string,
): Promise<string> => {
  await waitForLayoutStability(page);
  await assertNoHorizontalOverflow(
    page,
    `${name} (${String(VISUAL_PROOF_VIEWPORT.width)}x${String(VISUAL_PROOF_VIEWPORT.height)})`,
  );

  await fs.mkdir(visualProofDir, { recursive: true });
  const proofPath = path.join(visualProofDir, `${name}.png`);
  await page.screenshot({
    animations: 'disabled',
    fullPage: true,
    path: proofPath,
  });

  const stats = await fs.stat(proofPath);
  expect(
    stats.size,
    `Expected visual proof screenshot ${name}.png to be non-empty`,
  ).toBeGreaterThan(0);

  await testInfo.attach(name, {
    contentType: 'image/png',
    path: proofPath,
  });

  return proofPath;
};

export { expect };
