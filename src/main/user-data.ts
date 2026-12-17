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

const stripQuotesAndInlineComment = (rawValue: string): string => {
  const trimmed = rawValue.trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed.at(-1);
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      return trimmed.slice(1, -1).trim();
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
