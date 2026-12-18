import { defineConfig } from 'knip/config';

export default defineConfig({
  'dependency-cruiser': {
    entry: ['.dependency-cruiser.mts'],
  },
  entry: ['project.inlang/paraglide.config.ts'],
  ignoreDependencies: [
    '@inlang/plugin-m-function-matcher',
    '@inlang/plugin-message-format',
  ],
  ignoreFiles: ['.agents/**', 'public/mediapipe/**'],
  ignoreIssues: {
    'src/components/ui/**': ['exports', 'types'],
  },
  treatConfigHintsAsErrors: true,
});
