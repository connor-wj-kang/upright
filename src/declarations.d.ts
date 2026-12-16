/// <reference types="@electron-forge/plugin-vite/forge-vite-env" />
/// <reference types="vite/client" />

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface ImportMetaEnv {
  readonly VITE_CONVEX_SITE_URL?: string;
  readonly VITE_CONVEX_URL?: string;
}

declare module '*.css';

declare module 'eslint-plugin-no-comments' {
  const plugin: import('eslint').ESLint.Plugin;
  export default plugin;
}
