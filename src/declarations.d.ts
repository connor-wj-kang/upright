/// <reference types="@electron-forge/plugin-vite/forge-vite-env" />
/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CONVEX_URL?: string;
}

declare module 'eslint-plugin-no-comments' {
  const plugin: import('eslint').ESLint.Plugin;
  export default plugin;
}
