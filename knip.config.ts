import { defineConfig } from 'knip/config';

export default defineConfig({
  'dependency-cruiser': {
    entry: ['.dependency-cruiser.mts'],
  },
  entry: ['project.inlang/paraglide.config.ts'],
  ignoreFiles: ['.agents/**'],
  ignoreIssues: {
    'src/components/ui/**': ['exports', 'types'],
  },
  treatConfigHintsAsErrors: true,
});
