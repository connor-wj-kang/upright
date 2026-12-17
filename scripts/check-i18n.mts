import fs from 'node:fs/promises';
import path from 'node:path';

type MessageCatalog = Record<string, unknown>;

const rootDir = path.resolve(import.meta.dirname, '..');
const settingsPath = path.join(rootDir, 'project.inlang', 'settings.json');
const placeholderPattern = /\{([#/]?[A-Za-z_][A-Za-z0-9_]*)\}/g;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const extractTokens = (value: string): string =>
  [...new Set([...value.matchAll(placeholderPattern)].map((match) => match[1]))]
    .sort()
    .join(', ');

const readJsonRecord = async (
  filePath: string,
): Promise<Record<string, unknown>> => {
  const raw = await fs.readFile(filePath, 'utf8');
  const parsed: unknown = JSON.parse(raw);
  if (!isRecord(parsed)) {
    throw new Error(`Expected JSON object in ${filePath}.`);
  }
  return parsed;
};

const extractMessages = (catalog: Record<string, unknown>): MessageCatalog =>
  Object.fromEntries(
    Object.entries(catalog).filter(([key]) => key !== '$schema'),
  );

const run = async (): Promise<void> => {
  const settings = await readJsonRecord(settingsPath);
  const { baseLocale, locales } = settings;
  const messageFormatPlugin = settings['plugin.inlang.messageFormat'];
  const rawPathPattern = isRecord(messageFormatPlugin)
    ? messageFormatPlugin.pathPattern
    : undefined;
  const pathPattern =
    typeof rawPathPattern === 'string'
      ? rawPathPattern
      : './messages/{locale}.json';

  if (
    typeof baseLocale !== 'string' ||
    !Array.isArray(locales) ||
    !locales.every((locale): locale is string => typeof locale === 'string')
  ) {
    throw new Error('Invalid project.inlang/settings.json locale config.');
  }

  const catalogs = new Map<string, MessageCatalog>();
  for (const locale of locales) {
    const relativePath = pathPattern.replace('{locale}', locale);
    const catalogPath = path.resolve(rootDir, relativePath);
    const catalog = await readJsonRecord(catalogPath);
    catalogs.set(locale, extractMessages(catalog));
  }

  const baseMessages = catalogs.get(baseLocale);
  if (!baseMessages) {
    throw new Error(`Base locale "${baseLocale}" is missing from locales.`);
  }

  const baseKeys = Object.keys(baseMessages).sort();
  const errors: string[] = [];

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
    if (!localeMessages) {
      errors.push(`Locale "${locale}" catalog failed to load.`);
      continue;
    }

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
    console.error(`i18n:check failed with ${String(errors.length)} error(s):`);
    for (const error of errors) {
      console.error(`  - ${error}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(
    `i18n:check passed (${String(locales.length)} locales, ${String(baseKeys.length)} keys)`,
  );
};

await run();
