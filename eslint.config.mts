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

const exportDefaultFunctionSyntaxRule = {
  message:
    'Use a const arrow function and default export it separately (e.g. const fn = () => ...; export default fn;).',
  selector: 'ExportDefaultDeclaration > FunctionDeclaration',
};

const rawHtmlUiControlSyntaxRule = {
  message:
    'Use the corresponding shadcn/ui component (Input, Button, Select, Textarea, Label/FieldLabel, Separator, Table, Dialog) instead of raw HTML UI controls.',
  selector:
    'JSXOpeningElement[name.type="JSXIdentifier"][name.name=/^(input|button|select|textarea|label|hr|table|dialog)$/]',
};

const typeScriptFiles = ['**/*.{ts,tsx,mts,cts}'];
const convexRecommendedConfigs = convexPlugin.configs.recommended as Config[];
const jsxA11yRecommendedConfig = jsxA11y.configs
  .recommended as unknown as Config;
const tailwindcssRecommendedConfig = tailwindcss.configs
  .recommended as unknown as Config | Config[];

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
  reactHooks.configs.flat.recommended,
  reactRefresh.configs.vite(),
  ...pluginRouter.configs['flat/react-recommended'],
  ...convexRecommendedConfigs,
  perfectionist.configs['recommended-natural'],
  tailwindcssRecommendedConfig,
  {
    ...jsxA11yRecommendedConfig,
    files: ['src/**/*.{jsx,tsx}'],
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
      'tailwindcss/classnames-order': 'off',
    },
    settings: {
      tailwindcss: {
        cssConfigPath: './src/index.css',
      },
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
    files: ['e2e/**/*.{ts,mts}', 'convex/**/*.ts'],
    rules: {
      'no-empty-pattern': 'off',
      'react-hooks/rules-of-hooks': 'off',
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
