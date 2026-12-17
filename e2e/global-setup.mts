import fs from 'node:fs/promises';
import { builtinModules } from 'node:module';
import path from 'node:path';
import { build, defaultClientConditions, defaultClientMainFields } from 'vite';

const projectRoot = path.resolve(import.meta.dirname, '..');

const nodeExternals = [
  'electron',
  'electron/common',
  ...builtinModules.flatMap((mod) => [mod, `node:${mod}`]),
];

type ElectronBundleOptions = {
  clientResolve?: boolean;
  codeSplitting?: boolean;
  configFile: string;
  define?: Record<string, string>;
  entry: string;
  entryFileNames: string;
  extraExternal: string;
};

const buildElectronBundle = ({
  clientResolve = false,
  codeSplitting,
  configFile,
  define,
  entry,
  entryFileNames,
  extraExternal,
}: ElectronBundleOptions) =>
  build({
    build: {
      copyPublicDir: false,
      emptyOutDir: false,
      modulePreload: false,
      outDir: path.join(projectRoot, '.vite/build'),
      rolldownOptions: {
        external: [...nodeExternals, extraExternal],
        input: path.join(projectRoot, entry),
        output: {
          ...(codeSplitting === false ? { codeSplitting: false } : {}),
          entryFileNames,
          format: 'cjs',
        },
      },
      ssr: true,
      ssrEmitAssets: true,
    },
    clearScreen: false,
    configFile: path.join(projectRoot, configFile),
    define,
    logLevel: 'warn',
    mode: 'production',
    root: projectRoot,
    ssr: {
      noExternal: true,
      ...(clientResolve
        ? {
            resolve: {
              conditions: [...defaultClientConditions],
              mainFields: [...defaultClientMainFields],
            },
          }
        : {}),
    },
  });

const globalSetup = async (): Promise<void> => {
  await fs.rm(path.join(projectRoot, '.vite'), {
    force: true,
    recursive: true,
  });

  await Promise.all([
    buildElectronBundle({
      configFile: 'vite.main.config.mts',
      define: {
        MAIN_WINDOW_VITE_DEV_SERVER_URL: 'undefined',
        MAIN_WINDOW_VITE_NAME: JSON.stringify('main_window'),
      },
      entry: 'src/main.ts',
      entryFileNames: 'main.cjs',
      extraExternal: 'electron/main',
    }),
    buildElectronBundle({
      clientResolve: true,
      codeSplitting: false,
      configFile: 'vite.preload.config.mts',
      entry: 'src/preload.ts',
      entryFileNames: 'preload.cjs',
      extraExternal: 'electron/renderer',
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
