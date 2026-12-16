import fs from 'node:fs/promises';
import { builtinModules, createRequire } from 'node:module';
import path from 'node:path';
import { build, defaultClientConditions, defaultClientMainFields } from 'vite';

const projectRoot = path.resolve(import.meta.dirname, '..');
const require = createRequire(path.join(projectRoot, 'package.json'));

const nodeExternals = [
  'electron',
  'electron/common',
  ...builtinModules.flatMap((mod) => [mod, `node:${mod}`]),
];

const globalSetup = async (): Promise<void> => {
  require('electron');

  await fs.rm(path.join(projectRoot, '.vite'), {
    force: true,
    recursive: true,
  });

  await Promise.all([
    build({
      build: {
        copyPublicDir: false,
        emptyOutDir: false,
        modulePreload: false,
        outDir: path.join(projectRoot, '.vite/build'),
        rolldownOptions: {
          external: [...nodeExternals, 'electron/main'],
          input: path.join(projectRoot, 'src/main.ts'),
          output: {
            entryFileNames: 'main.cjs',
            format: 'cjs',
          },
        },
        ssr: true,
        ssrEmitAssets: true,
      },
      clearScreen: false,
      configFile: path.join(projectRoot, 'vite.main.config.mts'),
      define: {
        MAIN_WINDOW_VITE_DEV_SERVER_URL: 'undefined',
        MAIN_WINDOW_VITE_NAME: JSON.stringify('main_window'),
      },
      logLevel: 'warn',
      mode: 'production',
      root: projectRoot,
      ssr: {
        noExternal: true,
      },
    }),
    build({
      build: {
        copyPublicDir: false,
        emptyOutDir: false,
        modulePreload: false,
        outDir: path.join(projectRoot, '.vite/build'),
        rolldownOptions: {
          external: [...nodeExternals, 'electron/renderer'],
          input: path.join(projectRoot, 'src/preload.ts'),
          output: {
            codeSplitting: false,
            entryFileNames: 'preload.cjs',
            format: 'cjs',
          },
        },
        ssr: true,
        ssrEmitAssets: true,
      },
      clearScreen: false,
      configFile: path.join(projectRoot, 'vite.preload.config.mts'),
      logLevel: 'warn',
      mode: 'production',
      root: projectRoot,
      ssr: {
        noExternal: true,
        resolve: {
          conditions: [...defaultClientConditions],
          mainFields: [...defaultClientMainFields],
        },
      },
    }),
    build({
      base: './',
      build: {
        copyPublicDir: true,
        outDir: path.join(projectRoot, '.vite/renderer/main_window'),
      },
      clearScreen: false,
      configFile: path.join(projectRoot, 'vite.renderer.config.mts'),
      logLevel: 'warn',
      mode: 'production',
      root: projectRoot,
    }),
  ]);
};

export default globalSetup;
