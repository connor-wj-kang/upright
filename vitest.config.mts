import type { Plugin } from 'vite';

import { paraglideVitePlugin } from '@inlang/paraglide-js';
import babel from '@rolldown/plugin-babel';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { configDefaults, defineConfig } from 'vitest/config';

const wasmModulePlugin = (): Plugin => ({
  enforce: 'pre',
  load: (id) => {
    if (!id.endsWith('.wasm')) {
      return null;
    }
    const base64 = fs.readFileSync(id).toString('base64');
    return [
      `const binary = atob(${JSON.stringify(base64)});`,
      'const bytes = new Uint8Array(binary.length);',
      'for (let i = 0; i < binary.length; i += 1) {',
      '  bytes[i] = binary.charCodeAt(i);',
      '}',
      'export default new WebAssembly.Module(bytes);',
    ].join('\n');
  },
  name: 'convex-wasm-module',
});

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
      '@convex': path.resolve(import.meta.dirname, './convex'),
    },
  },
  test: {
    coverage: {
      exclude: [
        '**/*.test.{ts,tsx}',
        '**/test.setup.ts',
        'convex/_generated/**',
        'e2e/**',
        'src/components/ui/**',
        'src/paraglide/**',
        'src/routeTree.gen.ts',
        'src/test/**',
      ],
      provider: 'v8',
    },
    exclude: [
      ...configDefaults.exclude,
      '.convex/**',
      '.vite/**',
      'e2e/**',
      'out/**',
    ],
    projects: [
      {
        extends: true,
        plugins: [wasmModulePlugin()],
        test: {
          env: {
            CONVEX_CLOUD_URL: 'https://test.convex.cloud',
          },
          environment: 'edge-runtime',
          include: ['convex/**/*.test.{ts,mts}'],
          name: 'convex',
          server: {
            deps: {
              inline: ['convex-test', /password-hash-wasm/, /\.wasm$/],
            },
          },
        },
      },
      {
        extends: true,
        plugins: [
          paraglideVitePlugin({
            project: './project.inlang',
          }),
          react(),
          babel({
            presets: [reactCompilerPreset()],
          }),
        ],
        test: {
          environment: 'jsdom',
          include: ['src/**/*.test.{ts,tsx}'],
          name: 'renderer',
          setupFiles: ['./src/test/setup.ts'],
        },
      },
    ],
  },
});
