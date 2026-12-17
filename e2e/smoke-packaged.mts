import { type Browser, chromium, type Page } from '@playwright/test';
import { type ChildProcessByStdio, spawn } from 'node:child_process';
import console from 'node:console';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import readline from 'node:readline';
import { type Readable } from 'node:stream';
import { clearTimeout, setTimeout } from 'node:timers';

type PackagedBinaryPaths = {
  asarPath: string;
  executablePath: string;
};

type PackagedElectronProcess = ChildProcessByStdio<null, Readable, Readable>;

const projectRoot = path.resolve(import.meta.dirname, '..');
const outDir = path.join(projectRoot, 'out');
const LAUNCH_TIMEOUT_MS = 30_000;
const SHUTDOWN_TIMEOUT_MS = 5_000;
const UI_TIMEOUT_MS = 15_000;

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

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const readProductName = async (): Promise<string> => {
  const rawPkg = await fs.readFile(
    path.join(projectRoot, 'package.json'),
    'utf8',
  );
  const pkg: unknown = JSON.parse(rawPkg);
  if (!isRecord(pkg)) {
    return 'upright';
  }
  return typeof pkg.productName === 'string' && pkg.productName.length > 0
    ? pkg.productName
    : typeof pkg.name === 'string' && pkg.name.length > 0
      ? pkg.name
      : 'upright';
};

const pathExists = async (targetPath: string): Promise<boolean> => {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
};

const locatePackagedBinary = async (): Promise<PackagedBinaryPaths> => {
  const productName = await readProductName();
  const entries = await fs.readdir(outDir, { withFileTypes: true });
  const prefix = `${productName}-${process.platform}-`;
  const matchingDirs = entries
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(prefix))
    .map((entry) => entry.name)
    .sort();

  const preferredDir =
    matchingDirs.find((name) => name === `${prefix}${process.arch}`) ??
    matchingDirs[0];

  if (!preferredDir) {
    throw new Error(
      `No packaged Electron build found in ${outDir} matching "${prefix}*". Run "npm run package" first.`,
    );
  }

  const packageRoot = path.join(outDir, preferredDir);
  if (process.platform === 'darwin') {
    const appBundle = path.join(packageRoot, `${productName}.app`);
    return {
      asarPath: path.join(appBundle, 'Contents/Resources/app.asar'),
      executablePath: path.join(appBundle, 'Contents/MacOS', productName),
    };
  }

  if (process.platform === 'win32') {
    return {
      asarPath: path.join(packageRoot, 'resources/app.asar'),
      executablePath: path.join(packageRoot, `${productName}.exe`),
    };
  }

  return {
    asarPath: path.join(packageRoot, 'resources/app.asar'),
    executablePath: path.join(packageRoot, productName),
  };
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
  return env;
};

const getPackagedArgs = (userDataDir: string): string[] => {
  // WHY: FusesPlugin disables --inspect=0 so _electron.launch() cannot attach; connect over CDP and keep --inspect=0 to verify the fuse suppresses the Node debugger.
  const args = [
    '--inspect=0',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
  ];
  const isLinuxRoot =
    process.platform === 'linux' &&
    typeof process.getuid === 'function' &&
    process.getuid() === 0;

  if (process.platform === 'linux' && (process.env.CI || isLinuxRoot)) {
    args.push('--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage');
  }

  return args;
};

const waitForDevToolsEndpoint = (
  child: PackagedElectronProcess,
): Promise<string> =>
  new Promise((resolve, reject) => {
    const stderrLines: string[] = [];
    let settled = false;
    let nodeInspectorDetected = false;

    const finish = (callback: () => void): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timeoutId);
      rl.close();
      callback();
    };

    const rl = readline.createInterface({ input: child.stderr });

    const timeoutId = setTimeout(() => {
      finish(() => {
        reject(
          new Error(
            `Timed out after ${String(LAUNCH_TIMEOUT_MS)}ms waiting for packaged Electron DevTools endpoint.\nStderr:\n${stderrLines.join('\n')}`,
          ),
        );
      });
    }, LAUNCH_TIMEOUT_MS);

    rl.on('line', (line) => {
      stderrLines.push(line);
      if (/^Debugger listening on /u.test(line)) {
        nodeInspectorDetected = true;
      }
      const match = /^DevTools listening on (ws:\/\/\S+)/u.exec(line);
      if (match?.[1]) {
        const wsEndpoint = match[1];
        finish(() => {
          if (nodeInspectorDetected) {
            reject(
              new Error(
                'Electron Node inspector opened despite EnableNodeCliInspectArguments=false fuse',
              ),
            );
            return;
          }
          resolve(wsEndpoint);
        });
      }
    });

    child.once('error', (error) => {
      finish(() => {
        reject(error);
      });
    });

    child.once('exit', (code, signal) => {
      finish(() => {
        reject(
          new Error(
            `Packaged Electron exited before DevTools became ready (code=${String(code)}, signal=${String(signal)}).\nStderr:\n${stderrLines.join('\n')}`,
          ),
        );
      });
    });
  });

const waitForInitialPage = async (browser: Browser): Promise<Page> => {
  const existingContexts = browser.contexts();
  for (const context of existingContexts) {
    const existingPage = context.pages()[0];
    if (existingPage) {
      return existingPage;
    }
  }

  const context = existingContexts[0];
  if (!context) {
    throw new Error('Packaged Electron CDP session exposed no browser context');
  }

  return await context.waitForEvent('page', { timeout: UI_TIMEOUT_MS });
};

const stopProcess = async (child: PackagedElectronProcess): Promise<void> => {
  if (child.exitCode !== null || child.signalCode !== null) {
    return;
  }

  await new Promise<void>((resolve) => {
    const finish = (): void => {
      clearTimeout(forceKillTimer);
      resolve();
    };

    child.once('exit', finish);
    child.kill('SIGTERM');

    const forceKillTimer = setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL');
      }
      resolve();
    }, SHUTDOWN_TIMEOUT_MS);
  });
};

const runSmokeTest = async (): Promise<void> => {
  const { asarPath, executablePath } = await locatePackagedBinary();

  if (!(await pathExists(executablePath))) {
    throw new Error(`Packaged executable not found: ${executablePath}`);
  }
  if (!(await pathExists(asarPath))) {
    throw new Error(`Packaged ASAR archive not found: ${asarPath}`);
  }

  const userDataDir = await fs.mkdtemp(
    path.join(os.tmpdir(), 'upright-packaged-smoke-'),
  );
  const env = await buildSanitizedEnv();
  const args = getPackagedArgs(userDataDir);

  let browser: Browser | undefined;
  const child = spawn(executablePath, args, {
    cwd: projectRoot,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const runtimeErrors: string[] = [];

  try {
    const wsEndpoint = await waitForDevToolsEndpoint(child);
    browser = await chromium.connectOverCDP(wsEndpoint);

    const page = await waitForInitialPage(browser);
    page.on('pageerror', (error) => {
      runtimeErrors.push(`pageerror: ${error.stack ?? error.message}`);
    });
    page.on('console', (message) => {
      if (message.type() === 'error') {
        runtimeErrors.push(`console.error: ${message.text()}`);
      }
    });

    await page.waitForLoadState('domcontentloaded', { timeout: UI_TIMEOUT_MS });

    await page
      .getByText('Welcome, User')
      .waitFor({ state: 'visible', timeout: UI_TIMEOUT_MS });

    const title = await page.title();
    if (title !== 'Upright') {
      throw new Error(`Expected window title "Upright", received "${title}"`);
    }

    const preloadReady = await page.evaluate(
      () =>
        typeof window.electronAPI?.getSettings === 'function' &&
        typeof window.electronAPI?.saveSettings === 'function',
    );
    if (!preloadReady) {
      throw new Error(
        'Expected window.electronAPI preload bridge to be exposed in packaged app',
      );
    }

    const loadedSettings = await page.evaluate(async () =>
      window.electronAPI ? await window.electronAPI.getSettings() : null,
    );
    if (
      !loadedSettings ||
      loadedSettings.displayName !== 'User' ||
      loadedSettings.theme !== 'system'
    ) {
      throw new Error(
        `Unexpected default settings from packaged IPC: ${JSON.stringify(loadedSettings)}`,
      );
    }

    await page.getByRole('button', { name: 'Increment' }).click();
    await page
      .getByText('1', { exact: true })
      .waitFor({ state: 'visible', timeout: UI_TIMEOUT_MS });

    if (runtimeErrors.length > 0) {
      throw new Error(
        `Unexpected runtime errors in packaged app:\n${runtimeErrors.join('\n')}`,
      );
    }

    console.log(
      `Packaged Electron smoke test passed: ${executablePath} (ASAR: ${asarPath})`,
    );
  } finally {
    if (browser) {
      await browser.close().catch(() => undefined);
    }
    await stopProcess(child);
    await fs.rm(userDataDir, { force: true, recursive: true });
  }
};

try {
  await runSmokeTest();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
