import type { Configuration } from 'lint-staged';

// WHY: Compile Paraglide before ESLint/Prettier so staged message edits never race type-checked linting.
/* eslint-disable perfectionist/sort-objects */
const config: Configuration = {
  'messages/*.json': () => [
    'npm run i18n:compile',
    'node scripts/check-i18n.mts',
  ],
  '*.{cjs,js,jsx,mjs,mts,ts,tsx}': [
    'eslint --fix --max-warnings=0 --no-warn-ignored',
    'prettier --write',
  ],
  '*.{css,html,json,md,yaml,yml}': ['prettier --write'],
  'src/routes/**/*.{ts,tsx}': () => 'node scripts/check-routes.mts',
};
/* eslint-enable perfectionist/sort-objects */

export default config;
