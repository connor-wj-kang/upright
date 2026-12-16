import type { Config } from 'prettier';
import type { PluginOptions } from 'prettier-plugin-tailwindcss';

const config: Config & PluginOptions = {
  plugins: ['prettier-plugin-tailwindcss'],
  printWidth: 80,
  singleQuote: true,
  tailwindFunctions: ['cn', 'cva'],
  tailwindStylesheet: './src/index.css',
};

export default config;
