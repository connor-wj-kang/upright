import type { Configuration } from 'lint-staged';

const config: Configuration = {
  '*.{cjs,js,jsx,mjs,mts,ts,tsx}': [
    'eslint --fix --max-warnings=0 --no-warn-ignored',
    'prettier --write',
  ],
  '*.{css,html,json,md,yaml,yml}': ['prettier --write'],
  'messages/*.json': () => [
    'npm run i18n:compile',
    'node scripts/check-i18n.mts',
  ],
  'src/routes/**/*.{ts,tsx}': () => 'node scripts/check-routes.mts',
};

export default config;
