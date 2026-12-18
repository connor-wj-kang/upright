import convexPlugin from '@convex-dev/eslint-plugin';
import js from '@eslint/js';
import paraglidePlugin from '@inlang/paraglide-js/eslint';
import pluginRouter from '@tanstack/eslint-plugin-router';
import eslintConfigPrettier from 'eslint-config-prettier/flat';
import { importX } from 'eslint-plugin-import-x';
import jsxA11y from 'eslint-plugin-jsx-a11y-x';
import noComments from 'eslint-plugin-no-comments';
import perfectionist from 'eslint-plugin-perfectionist';
import preferArrowFunctions from 'eslint-plugin-prefer-arrow-functions';
import reactHooks from 'eslint-plugin-react-hooks';
import { reactRefresh } from 'eslint-plugin-react-refresh';
import tailwindcss from 'eslint-plugin-tailwindcss';
import { type Config, defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const arbitraryTailwindColorPattern = String.raw`(?:^|[\s:!])(?:bg|text|border(?:-[trblxyse])?|fill|stroke|ring(?:-offset)?|outline|decoration|accent|caret|divide(?:-[xy])?|from|via|to|shadow|placeholder)-\[(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^)]*\)|color:[^\]]+)\]`;

const arbitraryTailwindColorSyntaxRule = {
  message:
    'Use semantic base-luma Tailwind design tokens instead of arbitrary color values (hex/rgb/hsl/oklch) in className, cn(), or cva().',
  selector: `:matches(JSXAttribute[name.name="className"], CallExpression[callee.name=/^(?:cn|cva)$/]) :matches(Literal[value=/${arbitraryTailwindColorPattern}/i], TemplateElement[value.raw=/${arbitraryTailwindColorPattern}/i])`,
};

const exportDefaultFunctionSyntaxRule = {
  message:
    'Use a const arrow function and default export it separately (e.g. const fn = () => ...; export default fn;).',
  selector: 'ExportDefaultDeclaration > FunctionDeclaration',
};

const insecureWebPreferencesSyntaxRules = [
  {
    message:
      'Electron BrowserWindow webPreferences must not enable nodeIntegration.',
    selector:
      ':matches(Property[key.name="nodeIntegration"][value.value=true], Property[key.value="nodeIntegration"][value.value=true])',
  },
  {
    message:
      'Electron BrowserWindow webPreferences must not disable contextIsolation.',
    selector:
      ':matches(Property[key.name="contextIsolation"][value.value=false], Property[key.value="contextIsolation"][value.value=false])',
  },
  {
    message: 'Electron BrowserWindow webPreferences must not disable sandbox.',
    selector:
      ':matches(Property[key.name="sandbox"][value.value=false], Property[key.value="sandbox"][value.value=false])',
  },
  {
    message:
      'Electron BrowserWindow webPreferences must not disable webSecurity.',
    selector:
      ':matches(Property[key.name="webSecurity"][value.value=false], Property[key.value="webSecurity"][value.value=false])',
  },
];

const rawHtmlUiControlSyntaxRule = {
  message:
    'Use the corresponding shadcn/ui component (Input, Button, Select, Textarea, Label/FieldLabel, Separator, Table, Dialog) instead of raw HTML UI controls.',
  selector:
    'JSXOpeningElement[name.type="JSXIdentifier"][name.name=/^(input|button|select|textarea|label|hr|table|dialog)$/]',
};

const typeScriptFiles = ['**/*.{ts,tsx,mts,cts}'];
const reactSourceFiles = ['src/**/*.{ts,tsx}'];
const reactSourceIgnores = ['src/main.ts', 'src/main/**', 'src/preload.ts'];
const reactJsxFiles = ['src/**/*.{jsx,tsx}'];
const convexRecommendedConfigs = convexPlugin.configs.recommended as Config[];
const jsxA11yRecommendedConfig = jsxA11y.configs
  .recommended as unknown as Config;
const tailwindcssRecommendedConfigs = (Array.isArray(
  tailwindcss.configs.recommended,
)
  ? tailwindcss.configs.recommended
  : [tailwindcss.configs.recommended]) as unknown as Config[];

export default defineConfig(
  globalIgnores([
    '.vite/',
    '.convex/',
    '.husky/',
    '.tanstack/',
    'out/',
    '.agents/',
    'coverage/',
    'playwright-report/',
    'project.inlang/cache/',
    'public/mediapipe/',
    'test-results/',
    'convex/_generated/',
    'src/paraglide/',
    'src/routeTree.gen.ts',
    'src/components/ui/',
  ]),
  js.configs.recommended,
  {
    extends: [tseslint.configs.recommendedTypeChecked],
    files: typeScriptFiles,
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
    },
  },
  {
    extends: [
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite(),
      ...pluginRouter.configs['flat/react-recommended'],
    ],
    files: reactSourceFiles,
    ignores: reactSourceIgnores,
  },
  ...convexRecommendedConfigs,
  perfectionist.configs['recommended-natural'],
  {
    extends: [...tailwindcssRecommendedConfigs, jsxA11yRecommendedConfig],
    files: reactJsxFiles,
    rules: {
      'tailwindcss/classnames-order': 'off',
    },
    settings: {
      tailwindcss: {
        cssConfigPath: './src/index.css',
      },
    },
  },
  {
    plugins: {
      'import-x': importX,
      'no-comments': noComments,
      paraglide: paraglidePlugin,
      'prefer-arrow-functions': preferArrowFunctions,
    },
    rules: {
      'func-style': ['error', 'expression'],
      'no-comments/disallowComments': [
        'error',
        {
          allow: [
            'WHY\\b',
            '/\\s*<reference\\b',
            'eslint\\b',
            'globals?\\b',
            '@ts-(expect-error|ignore|nocheck|check)\\b',
            'prettier-ignore\\b',
            '@vite-ignore\\b',
            '@vitest-environment\\b',
            'v8 ignore\\b',
          ],
        },
      ],
      'no-restricted-syntax': ['error', exportDefaultFunctionSyntaxRule],
      'paraglide/no-dynamic-message-access': [
        'error',
        { messageModuleDirectories: ['paraglide'] },
      ],
      'perfectionist/sort-objects': [
        'error',
        {
          type: 'unsorted',
          useConfigurationIf: {
            matchesAstSelector:
              ':matches(CallExpression[callee.name=/^create.*Route/], CallExpression[callee.callee.name=/^create.*Route/]) > ObjectExpression',
          },
        },
        {
          type: 'natural',
        },
      ],
      'prefer-arrow-functions/prefer-arrow-functions': [
        'error',
        {
          allowObjectProperties: true,
        },
      ],
      'prefer-const': 'error',
    },
  },
  {
    files: ['**/*.{jsx,tsx}'],
    rules: {
      'import-x/no-anonymous-default-export': 'error',
      'import-x/prefer-default-export': 'error',
    },
  },
  {
    files: ['src/**/*.{jsx,tsx}'],
    ignores: ['src/components/ui/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        exportDefaultFunctionSyntaxRule,
        rawHtmlUiControlSyntaxRule,
      ],
    },
  },
  {
    files: ['src/**/*.{jsx,tsx}'],
    ignores: ['src/components/ui/**', '**/*.{test,spec}.{jsx,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        exportDefaultFunctionSyntaxRule,
        rawHtmlUiControlSyntaxRule,
        arbitraryTailwindColorSyntaxRule,
      ],
    },
  },
  {
    files: ['src/main.ts', 'src/main/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        exportDefaultFunctionSyntaxRule,
        ...insecureWebPreferencesSyntaxRules,
      ],
    },
  },
  {
    files: ['src/routes/**/*.{ts,tsx}'],
    rules: {
      'import-x/prefer-default-export': 'off',
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    files: ['**/*.d.ts'],
    rules: {
      '@typescript-eslint/consistent-type-definitions': 'off',
    },
  },
  {
    files: ['**/*.{test,spec}.{ts,tsx}'],
    rules: {
      '@typescript-eslint/require-await': 'off',
    },
  },
  {
    files: ['e2e/**/*.{ts,mts}'],
    rules: {
      'no-empty-pattern': 'off',
    },
  },
  {
    files: ['convex/**/*.ts'],
    rules: {
      '@convex-dev/import-wrong-runtime': 'error',
      '@convex-dev/no-collect-in-query': 'error',
      '@convex-dev/require-access-control': [
        'error',
        {
          pattern:
            '^(require|assert|check|ensure|can)([A-Z_]|$)|^has[A-Z_]|^getAuthUserId$',
        },
      ],
      'no-restricted-globals': [
        'error',
        {
          message:
            'Convex functions run in a DOM-less runtime; do not access window.',
          name: 'window',
        },
        {
          message:
            'Convex functions run in a DOM-less runtime; do not access document.',
          name: 'document',
        },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/main.ts', 'src/main/**/*.ts'],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    files: [
      '*.{ts,mts}',
      'e2e/**/*.{ts,mts}',
      'project.inlang/**/*.ts',
      'scripts/**/*.{ts,mts}',
      'src/main.ts',
      'src/main/**/*.ts',
      'src/preload.ts',
    ],
    languageOptions: {
      globals: globals.node,
    },
  },
  eslintConfigPrettier,
);
