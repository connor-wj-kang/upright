import fs from 'node:fs';
import path from 'node:path';

export const UPRIGHT_USER_DATA_DIR_ENV = 'UPRIGHT_USER_DATA_DIR';

const LOCAL_ENV_FILE_NAME = '.env.local';
const USER_DATA_DIR_FLAG = '--user-data-dir';
const USER_DATA_DIR_FLAG_PREFIX = `${USER_DATA_DIR_FLAG}=`;

type ConfigureUserDataDirOptions = {
  argv?: readonly string[];
  cwd?: string;
  env?: NodeJS.ProcessEnv;
};

type UserDataApp = {
  isPackaged: boolean;
  setPath: (name: 'userData', value: string) => void;
};

const parseDoubleQuotedValue = (trimmed: string): string | undefined => {
  let escaped = false;
  let closingIndex = -1;

  for (let index = 1; index < trimmed.length; index += 1) {
    const char = trimmed[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === '\\') {
      escaped = true;
      continue;
    }
    if (char === '"') {
      closingIndex = index;
      break;
    }
  }

  if (closingIndex === -1) {
    return undefined;
  }

  const trailing = trimmed.slice(closingIndex + 1).trim();
  if (trailing.length > 0 && !trailing.startsWith('#')) {
    return undefined;
  }

  const literal = trimmed.slice(0, closingIndex + 1);
  try {
    return (JSON.parse(literal) as string).trim();
  } catch {
    return trimmed.slice(1, closingIndex).trim();
  }
};

const parseSingleQuotedValue = (trimmed: string): string | undefined => {
  const closingIndex = trimmed.indexOf("'", 1);
  if (closingIndex === -1) {
    return undefined;
  }

  const trailing = trimmed.slice(closingIndex + 1).trim();
  if (trailing.length > 0 && !trailing.startsWith('#')) {
    return undefined;
  }

  return trimmed.slice(1, closingIndex).trim();
};

const stripQuotesAndInlineComment = (rawValue: string): string => {
  const trimmed = rawValue.trim();
  if (trimmed.startsWith('"')) {
    const parsed = parseDoubleQuotedValue(trimmed);
    if (parsed !== undefined) {
      return parsed;
    }
  } else if (trimmed.startsWith("'")) {
    const parsed = parseSingleQuotedValue(trimmed);
    if (parsed !== undefined) {
      return parsed;
    }
  }
  return trimmed.replace(/\s+#.*$/u, '').trim();
};

const readEnvValueFromFile = (
  filePath: string,
  key: string,
): string | undefined => {
  let content: string;
  try {
    content = fs.readFileSync(filePath, 'utf8');
  } catch {
    return undefined;
  }

  let matchedValue: string | undefined;
  for (const rawLine of content.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (line.length === 0 || line.startsWith('#')) {
      continue;
    }
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/u.exec(
      line,
    );
    if (match?.[1] === key && match[2] !== undefined) {
      matchedValue = stripQuotesAndInlineComment(match[2]);
    }
  }

  return matchedValue;
};

export const hasExplicitUserDataDirArg = (argv: readonly string[]): boolean => {
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === undefined) {
      continue;
    }
    if (arg === '--') {
      break;
    }
    if (arg.startsWith(USER_DATA_DIR_FLAG_PREFIX)) {
      if (arg.slice(USER_DATA_DIR_FLAG_PREFIX.length).trim().length > 0) {
        return true;
      }
      continue;
    }
    if (arg === USER_DATA_DIR_FLAG) {
      const nextArg = argv[index + 1];
      if (
        nextArg !== undefined &&
        nextArg.trim().length > 0 &&
        !nextArg.startsWith('-')
      ) {
        return true;
      }
    }
  }

  return false;
};

export const resolveUserDataDir = (
  isPackaged: boolean,
  options: ConfigureUserDataDirOptions = {},
): string | undefined => {
  const argv = options.argv ?? process.argv;
  if (hasExplicitUserDataDirArg(argv)) {
    return undefined;
  }

  const env = options.env ?? process.env;
  const cwd = options.cwd ?? process.cwd();
  const envValue = env[UPRIGHT_USER_DATA_DIR_ENV];

  let rawDir: string | undefined;
  if (envValue !== undefined) {
    rawDir = envValue.trim();
  } else if (!isPackaged && env.NODE_ENV !== 'test') {
    // WHY: electron-forge start does not inject .env.local into the main process, so dev worktrees load UPRIGHT_USER_DATA_DIR here.
    rawDir = readEnvValueFromFile(
      path.join(cwd, LOCAL_ENV_FILE_NAME),
      UPRIGHT_USER_DATA_DIR_ENV,
    );
  }

  if (!rawDir) {
    return undefined;
  }

  return path.resolve(cwd, rawDir);
};

export const configureUserDataDir = (
  electronApp: UserDataApp,
  options: ConfigureUserDataDirOptions = {},
): string | undefined => {
  const resolvedPath = resolveUserDataDir(electronApp.isPackaged, options);
  if (!resolvedPath) {
    return undefined;
  }

  fs.mkdirSync(resolvedPath, { recursive: true });
  electronApp.setPath('userData', resolvedPath);
  return resolvedPath;
};
