import type { IConfiguration } from 'dependency-cruiser';

const TEST_FILES = '[.](?:spec|test)[.](?:js|mjs|cjs|jsx|ts|mts|cts|tsx)$';

const config: IConfiguration = {
  forbidden: [
    {
      comment:
        'Circular dependencies make code harder to reason about and can cause subtle initialization bugs.',
      from: {},
      name: 'no-circular',
      severity: 'error',
      to: {
        circular: true,
      },
    },
    {
      comment:
        'Orphan modules are likely dead code. Use them, remove them, or explicitly exclude entry points.',
      from: {
        orphan: true,
        pathNot: [
          '(^|/)[.][^/]+[.](?:js|cjs|mjs|ts|cts|mts|json)$',
          '[.]d[.]ts$',
          '(^|/)tsconfig[.]json$',
          TEST_FILES,
          '^src/main[.]ts$',
          '^src/preload[.]ts$',
          '^src/renderer[.]tsx$',
          '^src/test/setup[.]ts$',
          '^src/paraglide/',
          '^convex/',
        ],
      },
      name: 'no-orphans',
      severity: 'error',
      to: {},
    },
    {
      comment:
        'Do not depend on deprecated Node.js core modules. Use a supported alternative.',
      from: {},
      name: 'no-deprecated-core',
      severity: 'error',
      to: {
        dependencyTypes: ['core'],
        path: [
          '^v8/tools/codemap$',
          '^v8/tools/consarray$',
          '^v8/tools/csvparser$',
          '^v8/tools/logreader$',
          '^v8/tools/profile_view$',
          '^v8/tools/profile$',
          '^v8/tools/SourceMap$',
          '^v8/tools/splaytree$',
          '^v8/tools/tickprocessor-driver$',
          '^v8/tools/tickprocessor$',
          '^node-inspect/lib/_inspect$',
          '^node-inspect/lib/internal/inspect_client$',
          '^node-inspect/lib/internal/inspect_repl$',
          '^async_hooks$',
          '^punycode$',
          '^domain$',
          '^constants$',
          '^sys$',
          '^_linklist$',
          '^_stream_wrap$',
        ],
      },
    },
    {
      comment:
        'Do not depend on deprecated npm packages. Upgrade or switch to a maintained alternative.',
      from: {},
      name: 'not-to-deprecated',
      severity: 'warn',
      to: {
        dependencyTypes: ['deprecated'],
      },
    },
    {
      comment:
        'Every imported npm package must be explicitly declared in package.json.',
      from: {},
      name: 'no-non-package-json',
      severity: 'error',
      to: {
        dependencyTypes: ['npm-no-pkg', 'npm-unknown'],
      },
    },
    {
      comment: 'Do not depend on modules that cannot be resolved on disk.',
      from: {},
      name: 'not-to-unresolvable',
      severity: 'error',
      to: {
        couldNotResolve: true,
        pathNot: '^virtual:paraglide/',
      },
    },
    {
      comment:
        'Do not declare the same package in multiple dependency sections of package.json.',
      from: {},
      name: 'no-duplicate-dep-types',
      severity: 'error',
      to: {
        dependencyTypesNot: ['type-only'],
        moreThanOneDependencyType: true,
      },
    },
    {
      comment: 'Production code must not depend on test files or test helpers.',
      from: {
        pathNot: [
          TEST_FILES,
          '^src/test/',
          '^convex/test[.]setup[.]ts$',
          '^e2e/',
        ],
      },
      name: 'not-to-spec',
      severity: 'error',
      to: {
        path: [TEST_FILES, '^src/test/', '^convex/test[.]setup[.]ts$', '^e2e/'],
      },
    },
    {
      comment:
        'Runtime modules must not import devDependencies (except Electron in main/preload and type-only imports).',
      from: {
        path: '^(?:src|convex)/',
        pathNot: [
          TEST_FILES,
          '[.]d[.]ts$',
          '^src/test/',
          '^convex/test[.]setup[.]ts$',
        ],
      },
      name: 'not-to-dev-dep',
      severity: 'error',
      to: {
        dependencyTypes: ['npm-dev'],
        dependencyTypesNot: ['type-only'],
        pathNot: ['^node_modules/@types/', '^node_modules/electron/'],
      },
    },
    {
      comment: 'Flag optional dependencies if used directly.',
      from: {},
      name: 'optional-deps-used',
      severity: 'info',
      to: {
        dependencyTypes: ['npm-optional'],
      },
    },
    {
      comment: 'Flag peer dependencies if used directly.',
      from: {},
      name: 'peer-deps-used',
      severity: 'warn',
      to: {
        dependencyTypes: ['npm-peer'],
      },
    },
    {
      comment:
        'Renderer modules must not import Electron main/preload code or Electron main-process packages; communicate through window.electronAPI via contextBridge.',
      from: {
        path: '^src/',
        pathNot: [
          '^src/main[.]ts$',
          '^src/main/',
          '^src/preload[.]ts$',
          '^src/shared/',
          '^src/test/',
          TEST_FILES,
        ],
      },
      name: 'renderer-not-to-main-or-electron',
      severity: 'error',
      to: {
        path: [
          '^src/main[.]ts$',
          '^src/main/',
          '^src/preload[.]ts$',
          '^node_modules/electron/',
          '^node_modules/electron-store/',
          '^node_modules/electron-squirrel-startup/',
        ],
      },
    },
    {
      comment:
        'Renderer modules run in Chromium and must not import Node.js core modules.',
      from: {
        path: '^src/',
        pathNot: [
          '^src/main[.]ts$',
          '^src/main/',
          '^src/preload[.]ts$',
          '^src/shared/',
          '^src/paraglide/',
          '^src/test/',
          TEST_FILES,
        ],
      },
      name: 'renderer-not-to-node-core',
      severity: 'error',
      to: {
        dependencyTypes: ['core'],
      },
    },
    {
      comment:
        'Electron main process modules must not import renderer, preload, or Convex backend modules.',
      from: {
        path: '^src/main(?:[.]ts|/)',
        pathNot: TEST_FILES,
      },
      name: 'main-not-to-renderer',
      severity: 'error',
      to: {
        path: [
          '^src/preload[.]ts$',
          '^src/renderer[.]tsx$',
          '^src/routeTree[.]gen[.]ts$',
          '^src/(?:components|hooks|lib|paraglide|routes|stores)/',
          '^convex/',
          '^node_modules/(?:react|react-dom|zustand|@tanstack|@base-ui|lucide-react|convex|@convex-dev)/',
        ],
      },
    },
    {
      comment:
        'Electron preload must stay minimal and only import electron and src/shared/ IPC contracts.',
      from: {
        path: '^src/preload[.]ts$',
      },
      name: 'preload-only-shared-contracts',
      severity: 'error',
      to: {
        path: [
          '^src/',
          '^convex/',
          '^node_modules/(?:electron-store|electron-squirrel-startup|react|react-dom|zustand|@tanstack|@base-ui|lucide-react|convex|@convex-dev)/',
        ],
        pathNot: '^src/shared/',
      },
    },
    {
      comment:
        'src/shared/ modules are shared across Electron main, preload, and renderer and must remain runtime-neutral.',
      from: {
        path: '^src/shared/',
        pathNot: TEST_FILES,
      },
      name: 'shared-is-runtime-neutral',
      severity: 'error',
      to: {
        path: [
          '^src/',
          '^node_modules/(?:electron|electron-store|electron-squirrel-startup|react|react-dom|zustand|@tanstack|@base-ui|lucide-react)/',
        ],
        pathNot: '^src/shared/',
      },
    },
    {
      comment: 'src/shared/ modules must not depend on Node.js core modules.',
      from: {
        path: '^src/shared/',
        pathNot: TEST_FILES,
      },
      name: 'shared-not-to-node-core',
      severity: 'error',
      to: {
        dependencyTypes: ['core'],
      },
    },
    {
      comment:
        'Convex backend functions run in the Convex runtime and must not depend on Electron app code or UI libraries.',
      from: {
        path: '^convex/',
        pathNot: [
          '^convex/_generated/',
          TEST_FILES,
          '^convex/test[.]setup[.]ts$',
        ],
      },
      name: 'convex-not-to-src-or-ui',
      severity: 'error',
      to: {
        path: [
          '^src/',
          '^e2e/',
          '^node_modules/(?:electron|electron-store|electron-squirrel-startup|react|react-dom|zustand|@tanstack|@base-ui|lucide-react)/',
        ],
      },
    },
    {
      comment:
        'App source code must not import Convex server runtime modules directly (use @convex/_generated/api and pure shared constants).',
      from: {
        path: '^src/',
        pathNot: [TEST_FILES, '^src/test/'],
      },
      name: 'src-not-to-convex-server',
      severity: 'error',
      to: {
        dependencyTypesNot: ['type-only'],
        path: [
          '^convex/_generated/server',
          '^convex/(?:auth|auth[.]config|convex[.]config|schema)[.]ts$',
          '^node_modules/convex/dist/.*/server/',
          '^node_modules/@convex-dev/auth/.*/server(?:[./]|$)',
        ],
      },
    },
    {
      comment:
        'App source code must not import Convex server function modules (use @convex/_generated/api instead).',
      from: {
        path: '^src/',
        pathNot: [TEST_FILES, '^src/test/'],
      },
      name: 'src-not-to-convex-functions',
      severity: 'error',
      to: {
        path: '^convex/_generated/server',
        reachable: true,
      },
    },
    {
      comment:
        'shadcn/ui primitives in src/components/ui/ must remain reusable and independent of app routes, feature components, hooks, stores, shared schemas, Convex, or Paraglide.',
      from: {
        path: '^src/components/ui/',
      },
      name: 'ui-primitives-stay-pure',
      severity: 'error',
      to: {
        path: [
          '^src/(?:components|hooks|lib|paraglide|routes|shared|stores)/',
          '^src/(?:renderer[.]tsx|routeTree[.]gen[.]ts)$',
          '^convex/',
        ],
        pathNot: [
          '^src/components/ui/',
          '^src/hooks/use-mobile[.]ts$',
          '^src/lib/utils[.]ts$',
        ],
      },
    },
    {
      comment:
        'src/lib/ utilities must not depend on routes, components, hooks, or stores.',
      from: {
        path: '^src/lib/',
        pathNot: TEST_FILES,
      },
      name: 'lib-not-to-higher-layers',
      severity: 'error',
      to: {
        path: [
          '^src/(?:components|hooks|routes|stores)/',
          '^src/(?:renderer[.]tsx|routeTree[.]gen[.]ts)$',
        ],
      },
    },
    {
      comment:
        'src/stores/ state modules must not depend on routes, components, or hooks.',
      from: {
        path: '^src/stores/',
        pathNot: TEST_FILES,
      },
      name: 'stores-not-to-ui-or-hooks',
      severity: 'error',
      to: {
        path: [
          '^src/(?:components|hooks|routes)/',
          '^src/(?:renderer[.]tsx|routeTree[.]gen[.]ts)$',
        ],
      },
    },
    {
      comment: 'src/hooks/ must not depend on routes or components.',
      from: {
        path: '^src/hooks/',
        pathNot: TEST_FILES,
      },
      name: 'hooks-not-to-ui-or-routes',
      severity: 'error',
      to: {
        path: [
          '^src/(?:components|routes)/',
          '^src/(?:renderer[.]tsx|routeTree[.]gen[.]ts)$',
        ],
      },
    },
    {
      comment:
        'src/components/ must not depend on route modules or renderer bootstrap.',
      from: {
        path: '^src/components/',
        pathNot: TEST_FILES,
      },
      name: 'components-not-to-routes',
      severity: 'error',
      to: {
        path: ['^src/routes/', '^src/(?:renderer[.]tsx|routeTree[.]gen[.]ts)$'],
      },
    },
  ],
  options: {
    doNotFollow: {
      path: ['node_modules', '^src/paraglide/'],
    },
    enhancedResolveOptions: {
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      exportsFields: ['exports'],
      mainFields: ['main', 'types', 'typings'],
    },
    exclude: {
      path: ['^src/paraglide/messages/'],
    },
    reporterOptions: {
      archi: {
        collapsePattern:
          '^(?:src|convex)/[^/]+|node_modules/(?:@[^/]+/[^/]+|[^/]+)',
      },
      dot: {
        collapsePattern: 'node_modules/(?:@[^/]+/[^/]+|[^/]+)',
      },
      text: {
        highlightFocused: true,
      },
    },
    skipAnalysisNotInRules: true,
    tsConfig: {
      fileName: 'tsconfig.json',
    },
    tsPreCompilationDeps: 'specify',
  },
};

export default config;
