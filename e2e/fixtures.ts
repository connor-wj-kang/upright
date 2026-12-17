import {
  test as base,
  _electron as electron,
  type ElectronApplication,
  expect,
  type Page,
} from '@playwright/test';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const projectRoot = path.resolve(__dirname, '..');
const e2eAppDir = path.join(projectRoot, '.vite/e2e');
const require = createRequire(path.join(projectRoot, 'package.json'));

const BLOCKED_ENV_KEYS = new Set(['ELECTRON_RUN_AS_NODE', 'NODE_OPTIONS']);
const BLOCKED_ENV_PREFIXES = ['CONVEX_', 'VITE_'];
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
  launchElectron: (userDataDir: string) => Promise<ElectronApplication>;
  page: Page;
  userDataDir: string;
};

type LaunchedAppRecord = {
  app: ElectronApplication;
  closed: boolean;
  tracingActive: boolean;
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

const getElectronArgs = (userDataDir: string): string[] => {
  const args = [e2eAppDir, `--user-data-dir=${userDataDir}`];
  const isLinuxRoot =
    process.platform === 'linux' &&
    typeof process.getuid === 'function' &&
    process.getuid() === 0;

  if (process.platform === 'linux' && (process.env.CI || isLinuxRoot)) {
    args.push('--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage');
  }

  return args;
};

const launchApp = async (userDataDir: string): Promise<ElectronApplication> => {
  const executablePath = resolveElectronBinary();
  const env = await buildSanitizedEnv();

  return await electron.launch({
    args: getElectronArgs(userDataDir),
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

    const attachWindowDiagnostics = (window: Page): void => {
      if (monitoredPages.has(window)) {
        return;
      }
      monitoredPages.add(window);
      window.on('pageerror', (error) => {
        runtimeErrors.push(`pageerror: ${error.stack ?? error.message}`);
      });
      window.on('console', (message) => {
        if (message.type() === 'error') {
          runtimeErrors.push(`console.error: ${message.text()}`);
        }
      });
    };

    try {
      await use(async (dir) => {
        const app = await launchApp(dir);
        const record: LaunchedAppRecord = {
          app,
          closed: false,
          tracingActive: false,
        };
        launched.push(record);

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
        if (!record.tracingActive || record.closed) {
          continue;
        }
        try {
          if (shouldSaveTrace) {
            const traceName =
              traceIndex === 0
                ? 'trace.zip'
                : `trace-${String(traceIndex + 1)}.zip`;
            const attachmentName =
              traceIndex === 0 ? 'trace' : `trace-${String(traceIndex + 1)}`;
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
          await record.app.close().catch(() => undefined);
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

export { expect };
