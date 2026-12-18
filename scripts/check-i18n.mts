import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

type I18nCheckResult = {
  errors: string[];
  keyCount: number;
  localeCount: number;
  ok: boolean;
};

type MessageCatalog = Record<string, unknown>;

type ValidateCatalogsOptions = {
  baseLocale: string;
  catalogs: ReadonlyMap<string, MessageCatalog>;
  locales: readonly string[];
  referencedKeys?: ReadonlySet<string>;
};

const defaultRootDir = path.resolve(import.meta.dirname, '..');
const placeholderPattern = /\{([#/]?[A-Za-z_][A-Za-z0-9_]*)\}/gu;
const sourceFileExtensionPattern = /\.(?:[cm]?[jt]s|[jt]sx)$/u;
const testFilePattern = /\.(?:spec|test)\.(?:[cm]?[jt]s|[jt]sx)$/u;

const paraglideNamespaceImportPattern =
  /import\s+\*\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*)\s+from\s+['"][^'"]*paraglide\/messages(?:\.js)?['"]/gu;
const paraglideNamedImportPattern =
  /import\s*\{([^}]+)\}\s*from\s+['"][^'"]*paraglide\/messages(?:\/[A-Za-z0-9_$-]+)?(?:\.js)?['"]/gu;
const paraglideMessagePropPattern =
  /<ParaglideMessage\b(?:(?!\/>)[\s\S])*?\bmessage=\{\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*\}/gu;

const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const extractTokens = (value: string): string =>
  [
    ...new Set(
      [...value.matchAll(placeholderPattern)]
        .map((match) => match[1])
        .filter((token): token is string => token !== undefined),
    ),
  ]
    .sort()
    .join(', ');

const readJsonRecord = async (
  filePath: string,
): Promise<Record<string, unknown>> => {
  const raw = await fsp.readFile(filePath, 'utf8');
  const parsed: unknown = JSON.parse(raw);
  if (!isRecord(parsed)) {
    throw new Error(`Expected JSON object in ${filePath}.`);
  }
  return parsed;
};

export const extractMessages = (
  catalog: Record<string, unknown>,
): MessageCatalog =>
  Object.fromEntries(
    Object.entries(catalog).filter(([key]) => key !== '$schema'),
  );

export const extractReferencedMessageKeys = (source: string): Set<string> => {
  const referenced = new Set<string>();
  const namespaceIdentifiers = new Set<string>(['m']);

  for (const match of source.matchAll(paraglideNamespaceImportPattern)) {
    const alias = match[1];
    if (alias) {
      namespaceIdentifiers.add(alias);
    }
  }

  for (const match of source.matchAll(paraglideNamedImportPattern)) {
    const specifierList = match[1];
    if (!specifierList) {
      continue;
    }

    for (const rawSpecifier of specifierList.split(',')) {
      const trimmed = rawSpecifier.trim();
      if (trimmed.length === 0 || /^type\s+/u.test(trimmed)) {
        continue;
      }

      const aliasMatch =
        /^([A-Za-z_$][A-Za-z0-9_$]*)(?:\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*))?$/u.exec(
          trimmed,
        );
      if (!aliasMatch) {
        continue;
      }

      const importedName = aliasMatch[1];
      const localName = aliasMatch[2] ?? importedName;
      if (!importedName || !localName) {
        continue;
      }

      if (importedName === 'm') {
        namespaceIdentifiers.add(localName);
      } else {
        referenced.add(importedName);
      }
    }
  }

  for (const namespaceId of namespaceIdentifiers) {
    const escapedId = escapeRegExp(namespaceId);
    const dotPattern = new RegExp(
      `\\b${escapedId}\\.([A-Za-z_$][A-Za-z0-9_$]*)`,
      'gu',
    );
    const bracketPattern = new RegExp(
      `\\b${escapedId}\\[\\s*(['"])([A-Za-z_$][A-Za-z0-9_$]*)\\1\\s*\\]`,
      'gu',
    );

    for (const match of source.matchAll(dotPattern)) {
      const key = match[1];
      if (key) {
        referenced.add(key);
      }
    }
    for (const match of source.matchAll(bracketPattern)) {
      const key = match[2];
      if (key) {
        referenced.add(key);
      }
    }
  }

  for (const match of source.matchAll(paraglideMessagePropPattern)) {
    const key = match[1];
    if (key && !namespaceIdentifiers.has(key)) {
      referenced.add(key);
    }
  }

  return referenced;
};

export const collectReferencedMessageKeys = async (
  srcDir: string,
): Promise<Set<string>> => {
  const referenced = new Set<string>();
  if (!fs.existsSync(srcDir)) {
    return referenced;
  }

  const walk = async (currentDir: string): Promise<void> => {
    const entries = await fsp.readdir(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      const relativeFromSrc = path
        .relative(srcDir, fullPath)
        .replace(/\\/gu, '/');

      if (entry.isDirectory()) {
        if (
          relativeFromSrc === 'paraglide' ||
          relativeFromSrc === 'test' ||
          relativeFromSrc === 'components/ui'
        ) {
          continue;
        }
        await walk(fullPath);
        continue;
      }

      if (
        relativeFromSrc === 'routeTree.gen.ts' ||
        !sourceFileExtensionPattern.test(entry.name) ||
        testFilePattern.test(entry.name)
      ) {
        continue;
      }

      const content = await fsp.readFile(fullPath, 'utf8');
      for (const key of extractReferencedMessageKeys(content)) {
        referenced.add(key);
      }
    }
  };

  await walk(srcDir);
  return referenced;
};

export const validateCatalogs = ({
  baseLocale,
  catalogs,
  locales,
  referencedKeys,
}: ValidateCatalogsOptions): string[] => {
  const baseMessages = catalogs.get(baseLocale);
  if (!baseMessages) {
    throw new Error(`Base locale "${baseLocale}" is missing from locales.`);
  }

  const baseKeys = Object.keys(baseMessages).sort();
  const baseKeySet = new Set(baseKeys);
  const errors: string[] = [];

  for (const key of baseKeys) {
    const value = baseMessages[key];
    if (typeof value !== 'string') {
      errors.push(`${baseLocale}:${key} must be a string message.`);
    } else if (value.trim().length === 0) {
      errors.push(`${baseLocale}:${key} must not be empty or whitespace-only.`);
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

      if (localeValue.trim().length === 0) {
        errors.push(`${locale}:${key} must not be empty or whitespace-only.`);
        continue;
      }

      if (typeof baseValue !== 'string' || baseValue.trim().length === 0) {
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

  if (referencedKeys !== undefined) {
    for (const key of baseKeys) {
      if (!referencedKeys.has(key)) {
        errors.push(`Unused message key "${key}" (not referenced in src/).`);
      }
    }
  }

  return errors;
};

export const checkI18n = async (
  rootDir: string = defaultRootDir,
): Promise<I18nCheckResult> => {
  const settingsPath = path.join(rootDir, 'project.inlang', 'settings.json');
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

  const referencedKeys = await collectReferencedMessageKeys(
    path.join(rootDir, 'src'),
  );
  const errors = validateCatalogs({
    baseLocale,
    catalogs,
    locales,
    referencedKeys,
  });

  return {
    errors,
    keyCount: Object.keys(baseMessages).length,
    localeCount: locales.length,
    ok: errors.length === 0,
  };
};

const runCli = async (rootDir: string = defaultRootDir): Promise<number> => {
  const result = await checkI18n(rootDir);
  if (!result.ok) {
    console.error(
      `i18n:check failed with ${String(result.errors.length)} error(s):`,
    );
    for (const error of result.errors) {
      console.error(`  - ${error}`);
    }
    return 1;
  }

  console.log(
    `i18n:check passed (${String(result.localeCount)} locales, ${String(result.keyCount)} keys)`,
  );
  return 0;
};

const isDirectExecution = (): boolean => {
  if (!process.argv[1]) {
    return false;
  }
  try {
    return (
      fs.realpathSync(path.resolve(process.argv[1])) ===
      fs.realpathSync(fileURLToPath(import.meta.url))
    );
  } catch {
    return (
      path.resolve(process.argv[1]) ===
      path.resolve(fileURLToPath(import.meta.url))
    );
  }
};

if (isDirectExecution()) {
  process.exitCode = await runCli();
}
