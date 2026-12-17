import fs from 'node:fs/promises';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '..');
const settingsPath = path.join(rootDir, 'project.inlang', 'settings.json');
const placeholderPattern = /\{([#/]?[A-Za-z_][A-Za-z0-9_]*)\}/g;

const extractTokens = (value) =>
  [...new Set([...value.matchAll(placeholderPattern)].map((match) => match[1]))]
    .sort()
    .join(', ');

const readJson = async (filePath) => {
  const raw = await fs.readFile(filePath, 'utf8');
  return JSON.parse(raw);
};

const extractMessages = (catalog) =>
  Object.fromEntries(
    Object.entries(catalog).filter(([key]) => key !== '$schema'),
  );

const run = async () => {
  const settings = await readJson(settingsPath);
  const { baseLocale, locales } = settings;
  const pathPattern =
    settings['plugin.inlang.messageFormat']?.pathPattern ??
    './messages/{locale}.json';

  if (typeof baseLocale !== 'string' || !Array.isArray(locales)) {
    throw new Error('Invalid project.inlang/settings.json locale config.');
  }

  const catalogs = new Map();
  for (const locale of locales) {
    const relativePath = pathPattern.replace('{locale}', locale);
    const catalogPath = path.resolve(rootDir, relativePath);
    const catalog = await readJson(catalogPath);
    catalogs.set(locale, extractMessages(catalog));
  }

  const baseMessages = catalogs.get(baseLocale);
  if (!baseMessages) {
    throw new Error(`Base locale "${baseLocale}" is missing from locales.`);
  }

  const baseKeys = Object.keys(baseMessages).sort();
  const errors = [];

  for (const [key, value] of Object.entries(baseMessages)) {
    if (typeof value !== 'string') {
      errors.push(`${baseLocale}:${key} must be a string message.`);
    }
  }

  for (const locale of locales) {
    if (locale === baseLocale) {
      continue;
    }

    const localeMessages = catalogs.get(locale);
    const localeKeys = Object.keys(localeMessages).sort();
    const baseKeySet = new Set(baseKeys);
    const localeKeySet = new Set(localeKeys);

    const missingKeys = baseKeys.filter((key) => !localeKeySet.has(key));
    const extraKeys = localeKeys.filter((key) => !baseKeySet.has(key));

    for (const key of missingKeys) {
      errors.push(`${locale}: missing key "${key}" (present in ${baseLocale})`);
    }
    for (const key of extraKeys) {
      errors.push(
        `${locale}: unexpected extra key "${key}" (absent from ${baseLocale})`,
      );
    }

    for (const key of baseKeys) {
      if (!localeKeySet.has(key)) {
        continue;
      }

      const baseValue = baseMessages[key];
      const localeValue = localeMessages[key];

      if (typeof localeValue !== 'string') {
        errors.push(`${locale}:${key} must be a string message.`);
        continue;
      }

      if (typeof baseValue !== 'string') {
        continue;
      }

      const expectedTokens = extractTokens(baseValue);
      const actualTokens = extractTokens(localeValue);
      if (expectedTokens !== actualTokens) {
        errors.push(
          `${locale}:${key} placeholder mismatch — expected [${expectedTokens}], got [${actualTokens}]`,
        );
      }
    }
  }

  if (errors.length > 0) {
    console.error(`i18n:check failed with ${errors.length} error(s):`);
    for (const error of errors) {
      console.error(`  - ${error}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(
    `i18n:check passed (${locales.length} locales, ${baseKeys.length} keys)`,
  );
};

await run();
