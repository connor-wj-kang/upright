import convexPlugin from '@convex-dev/eslint-plugin';
import js from '@eslint/js';
import pluginRouter from '@tanstack/eslint-plugin-router';
import eslintConfigPrettier from 'eslint-config-prettier/flat';
import { importX } from 'eslint-plugin-import-x';
import perfectionist from 'eslint-plugin-perfectionist';
import preferArrowFunctions from 'eslint-plugin-prefer-arrow-functions';
import reactHooks from 'eslint-plugin-react-hooks';
import { reactRefresh } from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores([
    '.vite/',
    '.convex/',
    'out/',
    '.agents/',
    'convex/_generated/',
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
  {
    plugins: {
      'import-x': importX,
      'prefer-arrow-functions': preferArrowFunctions,
    },
    rules: {
      'func-style': ['error', 'expression'],
      'no-restricted-syntax': [
        'error',
        {
          message:
            'Use a const arrow function and default export it separately (e.g. const fn = () => ...; export default fn;).',
          selector: 'ExportDefaultDeclaration > FunctionDeclaration',
        },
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
    files: ['src/routes/**/*.{ts,tsx}'],
    rules: {
      'import-x/prefer-default-export': 'off',
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
  },
  eslintConfigPrettier,
]);
