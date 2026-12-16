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
const require = createRequire(path.join(projectRoot, 'package.json'));

type ElectronFixtures = {
  electronApp: ElectronApplication;
  launchElectron: (userDataDir: string) => Promise<ElectronApplication>;
  page: Page;
  userDataDir: string;
};

const getElectronArgs = (userDataDir: string): string[] => {
  const args = [projectRoot, `--user-data-dir=${userDataDir}`];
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
  const executablePath = require('electron') as string;
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      env[key] = value;
    }
  }
  env.NODE_ENV = 'test';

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
    await app.close();
  },
  launchElectron: async ({}, use) => {
    const launched: ElectronApplication[] = [];
    await use(async (dir) => {
      const app = await launchApp(dir);
      launched.push(app);
      return app;
    });
    for (const app of launched) {
      await app.close().catch(() => undefined);
    }
  },
  page: async ({ electronApp }, use) => {
    const window = await electronApp.firstWindow();
    await window.waitForLoadState('domcontentloaded');
    await use(window);
  },
  userDataDir: async ({}, use) => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'upright-e2e-'));
    await use(dir);
    await fs.rm(dir, { force: true, recursive: true });
  },
});

export { expect };
