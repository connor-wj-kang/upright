import convexPlugin from '@convex-dev/eslint-plugin';
import js from '@eslint/js';
import paraglidePlugin from '@inlang/paraglide-js/eslint';
import pluginRouter from '@tanstack/eslint-plugin-router';
import eslintConfigPrettier from 'eslint-config-prettier/flat';
import { importX } from 'eslint-plugin-import-x';
import noComments from 'eslint-plugin-no-comments';
import perfectionist from 'eslint-plugin-perfectionist';
import preferArrowFunctions from 'eslint-plugin-prefer-arrow-functions';
import reactHooks from 'eslint-plugin-react-hooks';
import { reactRefresh } from 'eslint-plugin-react-refresh';
import tailwindcss from 'eslint-plugin-tailwindcss';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores([
    '.vite/',
    '.convex/',
    '.husky/',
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
  tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  reactRefresh.configs.vite(),
  ...pluginRouter.configs['flat/react-recommended'],
  ...convexPlugin.configs.recommended,
  perfectionist.configs['recommended-natural'],
  tailwindcss.configs.recommended,
  {
    plugins: {
      'import-x': importX,
      'no-comments': noComments,
      paraglide: paraglidePlugin,
      'prefer-arrow-functions': preferArrowFunctions,
    },
    rules: {
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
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
      'no-restricted-syntax': [
        'error',
        {
          message:
            'Use a const arrow function and default export it separately (e.g. const fn = () => ...; export default fn;).',
          selector: 'ExportDefaultDeclaration > FunctionDeclaration',
        },
      ],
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
    files: ['e2e/**/*.{ts,mts}', 'convex/**/*.ts'],
    rules: {
      'no-empty-pattern': 'off',
      'react-hooks/rules-of-hooks': 'off',
    },
  },
  {
    files: ['src/**/*.{ts,tsx}', 'convex/**/*.ts'],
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
      'src/main.ts',
      'src/main/**/*.ts',
      'src/preload.ts',
    ],
    languageOptions: {
      globals: globals.node,
    },
  },
  eslintConfigPrettier,
]);
