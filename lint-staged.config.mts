import type { Configuration } from 'lint-staged';

const config: Configuration = {
  '*.{cjs,js,jsx,mjs,mts,ts,tsx}': [
    'eslint --fix --no-warn-ignored',
    'prettier --write',
  ],
  '*.{css,html,json,md,yaml,yml}': ['prettier --write'],
};

export default config;
