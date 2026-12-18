import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

type CliOptions = {
  allow: boolean;
  base: null | string;
  files: null | string[];
  head: null | string;
  help: boolean;
  json: boolean;
  readStdin: boolean;
};

type EvaluateProtectedPathsOptions = {
  allowProtected?: boolean;
  files?: Iterable<string>;
};

type GitDiffRefs = {
  base: string;
  head: string;
};

type ProtectedPathsEvaluation = {
  allowed: boolean;
  allowProtected: boolean;
  checkedCount: number;
  label: string;
  matchedPaths: string[];
  status: ProtectedPathsStatus;
};

type ProtectedPathsStatus = 'approved' | 'blocked' | 'clean';

export const PROTECTED_PATHS_LABEL = 'allow-protected-paths';

export const PROTECTED_PATH_PATTERNS = [
  '.github/**',
  'AGENTS.md',
  'CLAUDE.md',
  '.agents/**',
  '.mcp.json',
  'package.json',
  'package-lock.json',
  '.nvmrc',
  'release-please-config.json',
  '.release-please-manifest.json',
  'convex.json',
  'components.json',
  'tsconfig.json',
  'convex/tsconfig.json',
  'eslint.config.mts',
  'prettier.config.mts',
  '.prettierignore',
  '.dependency-cruiser.mts',
  'knip.config.ts',
  'vitest.config.mts',
  'playwright.config.mts',
  'commitlint.config.mts',
  'lint-staged.config.mts',
  '.husky/**',
  'forge.config.mts',
  'vite.main.config.mts',
  'vite.preload.config.mts',
  'vite.renderer.config.mts',
  'scripts/**',
  'e2e/fixtures.ts',
  'e2e/global-setup.mts',
  'e2e/smoke-packaged.mts',
  'src/main/security.ts',
  'src/components/ui/**',
  'convex/_generated/**',
];

const exactProtectedPaths = new Set(
  PROTECTED_PATH_PATTERNS.filter((pattern) => !pattern.endsWith('/**')),
);

const prefixProtectedDirs = PROTECTED_PATH_PATTERNS.filter((pattern) =>
  pattern.endsWith('/**'),
).map((pattern) => pattern.slice(0, -'/**'.length));

export const normalizeRepoPath = (filePath: string): string => {
  const trimmed = String(filePath).trim();
  if (trimmed.length === 0) {
    return '';
  }
  const posixPath = path.posix.normalize(trimmed.replace(/\\/gu, '/'));
  const stripped = posixPath.replace(/^(?:\.\/|\/)+/u, '');
  return stripped === '.' ? '' : stripped;
};

export const isProtectedPath = (filePath: string): boolean => {
  const normalized = normalizeRepoPath(filePath);
  if (normalized.length === 0) {
    return false;
  }
  if (exactProtectedPaths.has(normalized)) {
    return true;
  }
  return prefixProtectedDirs.some(
    (dir) => normalized === dir || normalized.startsWith(`${dir}/`),
  );
};

export const findProtectedPaths = (files: Iterable<string>): string[] => {
  const matched: string[] = [];
  const seen = new Set<string>();
  for (const file of files) {
    const normalized = normalizeRepoPath(file);
    if (
      normalized.length > 0 &&
      isProtectedPath(normalized) &&
      !seen.has(normalized)
    ) {
      seen.add(normalized);
      matched.push(normalized);
    }
  }
  return matched.sort();
};

const EMPTY_STRING_LIST: readonly string[] = [];

export const evaluateProtectedPaths = ({
  allowProtected = false,
  files = EMPTY_STRING_LIST,
}: EvaluateProtectedPathsOptions = {}): ProtectedPathsEvaluation => {
  const normalizedFiles = [
    ...new Set(
      Array.from(files, (file) => normalizeRepoPath(file)).filter(Boolean),
    ),
  ].sort();
  const matchedPaths = findProtectedPaths(normalizedFiles);
  const approved = Boolean(allowProtected);
  const allowed = matchedPaths.length === 0 || approved;
  const status: ProtectedPathsStatus =
    matchedPaths.length === 0 ? 'clean' : approved ? 'approved' : 'blocked';

  return {
    allowed,
    allowProtected: approved,
    checkedCount: normalizedFiles.length,
    label: PROTECTED_PATHS_LABEL,
    matchedPaths,
    status,
  };
};

const splitLines = (rawText: string): string[] =>
  rawText
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

const splitFilesFlagValue = (rawValue: string): string[] =>
  rawValue
    .split(/[,\r\n]+/u)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

const assertValidGitRef = (flagName: string, value: string): string => {
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.startsWith('-')) {
    throw new Error(`Invalid git ref for ${flagName}: "${value}".`);
  }
  return trimmed;
};

export const parseCliArgs = (argv: readonly string[]): CliOptions => {
  let allow = false;
  let base: null | string = null;
  let files: null | string[] = null;
  let head: null | string = null;
  let help = false;
  let json = false;
  let readStdin = false;

  const appendFiles = (rawValue: string): void => {
    if (rawValue === '-') {
      readStdin = true;
      return;
    }
    const parsed = splitFilesFlagValue(rawValue);
    files = files === null ? parsed : [...files, ...parsed];
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === undefined) {
      continue;
    }
    if (arg === '--allow') {
      allow = true;
      continue;
    }
    if (arg === '--json') {
      json = true;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      help = true;
      continue;
    }
    if (arg === '--base') {
      const nextArg = argv[index + 1];
      if (nextArg === undefined) {
        throw new Error('Missing value after --base.');
      }
      base = assertValidGitRef('--base', nextArg);
      index += 1;
      continue;
    }
    if (arg.startsWith('--base=')) {
      base = assertValidGitRef('--base', arg.slice('--base='.length));
      continue;
    }
    if (arg === '--head') {
      const nextArg = argv[index + 1];
      if (nextArg === undefined) {
        throw new Error('Missing value after --head.');
      }
      head = assertValidGitRef('--head', nextArg);
      index += 1;
      continue;
    }
    if (arg.startsWith('--head=')) {
      head = assertValidGitRef('--head', arg.slice('--head='.length));
      continue;
    }
    if (arg === '--files') {
      const nextArg = argv[index + 1];
      if (nextArg === undefined) {
        throw new Error('Missing value after --files.');
      }
      appendFiles(nextArg);
      index += 1;
      continue;
    }
    if (arg.startsWith('--files=')) {
      appendFiles(arg.slice('--files='.length));
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  if (head !== null && base === null) {
    throw new Error('--head requires --base.');
  }
  if (base !== null && (files !== null || readStdin)) {
    throw new Error('Cannot combine --base/--head with --files.');
  }
  if (base !== null && head === null) {
    head = 'HEAD';
  }

  return {
    allow,
    base,
    files,
    head,
    help,
    json,
    readStdin,
  };
};

const getChangedFilesFromGit = ({ base, head }: GitDiffRefs): string[] => {
  const mergeBaseResult = spawnSync('git', ['merge-base', base, head], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const diffRange =
    mergeBaseResult.status === 0 ? [`${base}...${head}`] : [base, head];
  const result = spawnSync(
    'git',
    [
      '-c',
      'core.quotepath=false',
      'diff',
      '--no-renames',
      '--name-only',
      ...diffRange,
      '--',
    ],
    {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  if (result.error) {
    throw new Error(`Failed to execute git diff: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const stderr = (result.stderr ?? '').trim();
    throw new Error(
      `git diff failed (exit ${String(result.status)})${stderr ? `: ${stderr}` : ''}`,
    );
  }
  return splitLines(result.stdout ?? '');
};

const printUsage = (): void => {
  console.log(
    [
      'Usage: node scripts/check-protected-paths.mts [options]',
      '',
      'Options:',
      '  --base <ref>     Git base ref for diffing changed files',
      '  --head <ref>     Git head ref (defaults to HEAD when --base is set)',
      '  --files <a,b>    Comma/newline-separated file paths (or "-" for stdin)',
      '  --allow          Approve protected-path changes and exit 0',
      '  --json           Emit machine-readable JSON output',
      '  -h, --help       Show this help message',
      '',
      'When neither --base nor --files is provided, newline-separated paths are read from stdin.',
    ].join('\n'),
  );
};

const resolveFilesForCli = (options: CliOptions): string[] => {
  if (options.base !== null) {
    return getChangedFilesFromGit({
      base: options.base,
      head: options.head ?? 'HEAD',
    });
  }

  const collected = options.files === null ? [] : [...options.files];
  if (options.readStdin || options.files === null) {
    if (options.files === null && !options.readStdin && process.stdin.isTTY) {
      throw new Error(
        'No input provided. Pass --base <ref> --head <ref>, --files <a,b>, or pipe file paths via stdin.',
      );
    }
    const stdinContent = fs.readFileSync(0, 'utf8');
    collected.push(...splitLines(stdinContent));
  }

  return collected;
};

const runCli = (argv: readonly string[] = process.argv.slice(2)): number => {
  let options: CliOptions;
  try {
    options = parseCliArgs(argv);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (argv.includes('--json')) {
      console.log(
        JSON.stringify(
          {
            allowed: false,
            error: message,
            label: PROTECTED_PATHS_LABEL,
            matchedPaths: [],
            status: 'error',
          },
          null,
          2,
        ),
      );
    } else {
      console.error(`check:protected-paths error: ${message}`);
      printUsage();
    }
    return 1;
  }

  if (options.help) {
    printUsage();
    return 0;
  }

  let files: string[];
  try {
    files = resolveFilesForCli(options);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (options.json) {
      console.log(
        JSON.stringify(
          {
            allowed: false,
            error: message,
            label: PROTECTED_PATHS_LABEL,
            matchedPaths: [],
            status: 'error',
          },
          null,
          2,
        ),
      );
    } else {
      console.error(`check:protected-paths error: ${message}`);
    }
    return 1;
  }

  const result = evaluateProtectedPaths({
    allowProtected: options.allow,
    files,
  });

  if (options.json) {
    console.log(JSON.stringify(result, null, 2));
    return result.allowed ? 0 : 1;
  }

  if (result.status === 'clean') {
    console.log(
      `Protected-paths check passed (${String(result.checkedCount)} file(s) checked, no protected paths modified).`,
    );
    return 0;
  }

  const bulletList = result.matchedPaths
    .map((filePath) => `  - ${filePath}`)
    .join('\n');

  if (result.status === 'approved') {
    console.log(
      `Protected-paths check approved via --allow (${String(result.matchedPaths.length)} protected path(s) in ${String(result.checkedCount)} file(s)):\n${bulletList}`,
    );
    return 0;
  }

  console.error(
    [
      `Protected-paths check failed: ${String(result.matchedPaths.length)} protected path(s) modified without approval:`,
      bulletList,
      '',
      'Review these governance, configuration, dependency, or generated-file changes carefully.',
      `If intentional, apply the "${PROTECTED_PATHS_LABEL}" PR label (or pass --allow locally) and re-run the check.`,
    ].join('\n'),
  );
  return 1;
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
  process.exitCode = runCli();
}
