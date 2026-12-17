import fs from 'node:fs/promises';
import { builtinModules, createRequire } from 'node:module';
import path from 'node:path';
import { build, defaultClientConditions, defaultClientMainFields } from 'vite';

const projectRoot = path.resolve(import.meta.dirname, '..');
const e2eOutDir = path.join(projectRoot, '.vite/e2e');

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

type RootPackageMetadata = {
  name?: string;
  productName?: string;
  version?: string;
};

const resolveElectronBinary = (): string => {
  const require = createRequire(path.join(projectRoot, 'package.json'));
  const electronPath: unknown = require('electron');
  if (typeof electronPath !== 'string' || electronPath.length === 0) {
    throw new Error('Failed to resolve Electron binary path');
  }
  return electronPath;
};

const writeE2ePackageManifest = async (): Promise<void> => {
  const rawPkg = await fs.readFile(
    path.join(projectRoot, 'package.json'),
    'utf8',
  );
  const pkg = JSON.parse(rawPkg) as RootPackageMetadata;
  const manifest = {
    main: 'build/main.cjs',
    name: pkg.name ?? 'upright',
    private: true,
    productName: pkg.productName ?? pkg.name ?? 'upright',
    version: pkg.version ?? '0.0.0',
  };
  await fs.mkdir(e2eOutDir, { recursive: true });
  await fs.writeFile(
    path.join(e2eOutDir, 'package.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
    'utf8',
  );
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
      minify: true,
      modulePreload: false,
      outDir: path.join(e2eOutDir, 'build'),
      rolldownOptions: {
        external: [...nodeExternals, extraExternal],
        input: path.join(projectRoot, entry),
        output: {
          ...(codeSplitting === false
            ? {
                assetFileNames: '[name].[ext]',
                chunkFileNames: '[name].cjs',
                codeSplitting: false,
              }
            : {}),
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
    envDir: false,
    logLevel: 'warn',
    mode: 'production',
    resolve: {
      preserveSymlinks: true,
    },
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
  // WHY: Warm the lazy Electron binary download before tests start so cold caches never consume test 1's timeout budget.
  resolveElectronBinary();

  await fs.rm(e2eOutDir, {
    force: true,
    recursive: true,
  });

  const e2eConvexUrl = process.env.E2E_CONVEX_URL?.trim() ?? '';
  const previousViteConvexUrl = process.env.VITE_CONVEX_URL;
  process.env.VITE_CONVEX_URL = e2eConvexUrl;

  try {
    await Promise.all([
      writeE2ePackageManifest(),
      buildElectronBundle({
        configFile: 'vite.main.config.mts',
        define: {
          'global.process.env': 'global.process.env',
          'globalThis.process.env': 'globalThis.process.env',
          MAIN_WINDOW_VITE_DEV_SERVER_URL: 'undefined',
          MAIN_WINDOW_VITE_NAME: JSON.stringify('main_window'),
          'process.env': 'process.env',
        },
        entry: 'src/main.ts',
        entryFileNames: 'main.cjs',
        extraExternal: 'electron/main',
      }),
      buildElectronBundle({
        clientResolve: true,
        codeSplitting: false,
        configFile: 'vite.preload.config.mts',
        define: {
          'global.process.env': 'global.process.env',
          'global.process.env.NODE_ENV': JSON.stringify('production'),
          'globalThis.process.env': 'globalThis.process.env',
          'globalThis.process.env.NODE_ENV': JSON.stringify('production'),
          'import.meta.dirname':
            '(typeof __dirname === "string" ? __dirname : undefined)',
          'import.meta.filename':
            '(typeof __filename === "string" ? __filename : undefined)',
          'import.meta.url':
            '(typeof __filename === "string" ? require("url").pathToFileURL(__filename).href : undefined)',
          'process.env': 'process.env',
          'process.env.NODE_ENV': JSON.stringify('production'),
        },
        entry: 'src/preload.ts',
        entryFileNames: 'preload.cjs',
        extraExternal: 'electron/renderer',
      }),
      build({
        base: './',
        build: {
          copyPublicDir: true,
          outDir: path.join(e2eOutDir, 'renderer/main_window'),
        },
        clearScreen: false,
        configFile: path.join(projectRoot, 'vite.renderer.config.mts'),
        define: {
          'import.meta.env.VITE_CONVEX_URL': JSON.stringify(e2eConvexUrl),
        },
        envDir: false,
        logLevel: 'warn',
        mode: 'production',
        resolve: {
          preserveSymlinks: true,
        },
        root: projectRoot,
      }),
    ]);
  } finally {
    if (previousViteConvexUrl === undefined) {
      delete process.env.VITE_CONVEX_URL;
    } else {
      process.env.VITE_CONVEX_URL = previousViteConvexUrl;
    }
  }
};

export default globalSetup;
