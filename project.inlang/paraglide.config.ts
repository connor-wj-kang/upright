import { defineConfig } from '@inlang/paraglide-js';

export default defineConfig({
  emitTsDeclarations: true,
  localStorageKey: 'upright-locale',
  outdir: './src/paraglide',
  strategy: ['localStorage', 'globalVariable', 'baseLocale'],
});
