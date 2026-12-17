import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

type BootstrapStep = {
  args: string[];
  command: string;
  name: string;
  requireScriptPath: null | string;
};

type BootstrapStepResult = {
  durationMs: number;
  exitCode: number;
  name: string;
  ok: boolean;
  summary: string;
};

type CliOptions = {
  convexPort: null | number;
  force: boolean;
  help: boolean;
  json: boolean;
};

type EnsureEnvLocalOptions = {
  convexPort: null | number;
  force: boolean;
  worktreeRoot: string;
};

type EnsureEnvLocalResult = {
  convexUrl: null | string;
  envLocalStatus: 'created' | 'overwritten' | 'preserved';
  hasConfiguredUserDataDir: boolean;
  userDataDir: null | string;
};

type SeededEnvLocalOptions = {
  convexPort: null | number;
  exampleContent: string;
  userDataDir: string;
};

type SeededEnvLocalResult = {
  content: string;
  convexUrl: string;
};

const rootDir = path.resolve(import.meta.dirname, '..');
const DEFAULT_CONVEX_URL = 'http://127.0.0.1:3210';
const ENV_EXAMPLE_FILE = '.env.example';
const ENV_LOCAL_FILE = '.env.local';
const paraglideBinPath = path.join(
  rootDir,
  'node_modules',
  '@inlang',
  'paraglide-js',
  'bin',
  'run.js',
);

const ansiEscapePattern = new RegExp(
  `${String.fromCharCode(0x1b)}\\[[0-9;]*m`,
  'g',
);

const stripAnsi = (text: string): string => text.replace(ansiEscapePattern, '');

const parsePort = (rawPort: string): number => {
  if (!/^\d+$/u.test(rawPort.trim())) {
    throw new Error(
      `Invalid --convex-port value "${rawPort}". Expected an integer between 1 and 65535.`,
    );
  }
  const port = Number.parseInt(rawPort.trim(), 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      `Invalid --convex-port value "${rawPort}". Expected an integer between 1 and 65535.`,
    );
  }
  return port;
};

const parseArgs = (argv: readonly string[]): CliOptions => {
  let convexPort: null | number = null;
  let force = false;
  let help = false;
  let json = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === undefined) {
      continue;
    }
    if (arg === '--json') {
      json = true;
      continue;
    }
    if (arg === '--force') {
      force = true;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      help = true;
      continue;
    }
    if (arg === '--convex-port') {
      const nextArg = argv[index + 1];
      if (nextArg === undefined || nextArg.startsWith('-')) {
        throw new Error('Missing port value after --convex-port.');
      }
      convexPort = parsePort(nextArg);
      index += 1;
      continue;
    }
    if (arg.startsWith('--convex-port=')) {
      convexPort = parsePort(arg.slice('--convex-port='.length));
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  return {
    convexPort,
    force,
    help,
    json,
  };
};

const deriveWorktreeUserDataDir = (worktreeRoot: string): string => {
  let canonicalRoot = path.resolve(worktreeRoot);
  try {
    canonicalRoot = fs.realpathSync(canonicalRoot);
  } catch {
    canonicalRoot = path.resolve(worktreeRoot);
  }

  const slug =
    path
      .basename(canonicalRoot)
      .toLowerCase()
      .replace(/[^a-z0-9]+/gu, '-')
      .replace(/^-+|-+$/gu, '')
      .slice(0, 32) || 'worktree';

  const hash = crypto
    .createHash('sha256')
    .update(canonicalRoot)
    .digest('hex')
    .slice(0, 12);

  return path.join(os.tmpdir(), 'upright-worktrees', `${slug}-${hash}`);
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
    const parsed: unknown = JSON.parse(literal);
    return typeof parsed === 'string'
      ? parsed.trim()
      : trimmed.slice(1, closingIndex).trim();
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

const parseEnvEntries = (content: string): Map<string, string> => {
  const entries = new Map<string, string>();
  for (const rawLine of content.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (line.length === 0 || line.startsWith('#')) {
      continue;
    }
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/u.exec(
      line,
    );
    if (match?.[1] && match[2] !== undefined) {
      entries.set(match[1], stripQuotesAndInlineComment(match[2]));
    }
  }
  return entries;
};

const formatEnvValue = (value: string): string =>
  /[\s#"']/u.test(value) ? JSON.stringify(value) : value;

const buildSeededEnvLocal = ({
  convexPort,
  exampleContent,
  userDataDir,
}: SeededEnvLocalOptions): SeededEnvLocalResult => {
  const lines = exampleContent.replace(/\r\n/gu, '\n').split('\n');
  while (lines.length > 0 && lines.at(-1) === '') {
    lines.pop();
  }

  let convexUrl =
    convexPort === null
      ? DEFAULT_CONVEX_URL
      : `http://127.0.0.1:${String(convexPort)}`;
  let wroteConvexUrl = false;
  let wroteUserDataDir = false;

  const updatedLines = lines.map((line) => {
    const convexMatch = /^\s*(?:export\s+)?VITE_CONVEX_URL\s*=(.*)$/u.exec(
      line,
    );
    if (convexMatch) {
      wroteConvexUrl = true;
      if (convexPort !== null) {
        return `VITE_CONVEX_URL=${convexUrl}`;
      }
      const parsedExampleUrl = stripQuotesAndInlineComment(
        convexMatch[1] ?? '',
      );
      if (parsedExampleUrl.length > 0) {
        convexUrl = parsedExampleUrl;
      }
      return line;
    }

    if (/^\s*#?\s*(?:export\s+)?UPRIGHT_USER_DATA_DIR\s*=/u.test(line)) {
      wroteUserDataDir = true;
      return `UPRIGHT_USER_DATA_DIR=${formatEnvValue(userDataDir)}`;
    }

    return line;
  });

  if (!wroteConvexUrl) {
    updatedLines.push(`VITE_CONVEX_URL=${convexUrl}`);
  }
  if (!wroteUserDataDir) {
    updatedLines.push(`UPRIGHT_USER_DATA_DIR=${formatEnvValue(userDataDir)}`);
  }

  return {
    content: `${updatedLines.join('\n')}\n`,
    convexUrl,
  };
};

const ensureEnvLocal = ({
  convexPort,
  force,
  worktreeRoot,
}: EnsureEnvLocalOptions): EnsureEnvLocalResult => {
  const envExamplePath = path.join(worktreeRoot, ENV_EXAMPLE_FILE);
  const envLocalPath = path.join(worktreeRoot, ENV_LOCAL_FILE);
  const derivedUserDataDir = deriveWorktreeUserDataDir(worktreeRoot);
  const existed = fs.existsSync(envLocalPath);

  if (existed && !force) {
    const existingEntries = parseEnvEntries(
      fs.readFileSync(envLocalPath, 'utf8'),
    );
    const existingUserDataDir = existingEntries.get('UPRIGHT_USER_DATA_DIR');
    const resolvedUserDataDir =
      existingUserDataDir && existingUserDataDir.length > 0
        ? path.resolve(worktreeRoot, existingUserDataDir)
        : null;
    const hasConfiguredUserDataDir = resolvedUserDataDir !== null;
    if (resolvedUserDataDir !== null) {
      fs.mkdirSync(resolvedUserDataDir, { recursive: true });
    }

    const existingConvexUrl = existingEntries.get('VITE_CONVEX_URL');
    return {
      convexUrl:
        existingConvexUrl && existingConvexUrl.length > 0
          ? existingConvexUrl
          : null,
      envLocalStatus: 'preserved',
      hasConfiguredUserDataDir,
      userDataDir: resolvedUserDataDir,
    };
  }

  const exampleContent = fs.existsSync(envExamplePath)
    ? fs.readFileSync(envExamplePath, 'utf8')
    : `VITE_CONVEX_URL=${DEFAULT_CONVEX_URL}\n# UPRIGHT_USER_DATA_DIR=\n`;

  const { content, convexUrl } = buildSeededEnvLocal({
    convexPort,
    exampleContent,
    userDataDir: derivedUserDataDir,
  });

  fs.mkdirSync(derivedUserDataDir, { recursive: true });
  fs.writeFileSync(envLocalPath, content, 'utf8');

  return {
    convexUrl,
    envLocalStatus: existed ? 'overwritten' : 'created',
    hasConfiguredUserDataDir: true,
    userDataDir: derivedUserDataDir,
  };
};

const buildSummary = (ok: boolean, stdout: string, stderr: string): string => {
  const combined = stripAnsi(`${stdout}\n${stderr}`)
    .split(/\r?\n/u)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0);

  if (combined.length === 0) {
    return ok ? 'passed' : 'failed with no output';
  }

  if (ok) {
    return (combined.at(-1) ?? 'passed').trim();
  }

  return combined.slice(0, 12).join('\n');
};

const runStep = (step: BootstrapStep): BootstrapStepResult => {
  const start = performance.now();
  if (step.requireScriptPath && !fs.existsSync(step.requireScriptPath)) {
    return {
      durationMs: Math.round(performance.now() - start),
      exitCode: 1,
      name: step.name,
      ok: false,
      summary: `Missing executable "${step.requireScriptPath}". Run "npm ci" first.`,
    };
  }

  const result = spawnSync(step.command, step.args, {
    cwd: rootDir,
    encoding: 'utf8',
    env: process.env,
    shell: false,
  });

  const durationMs = Math.round(performance.now() - start);
  const exitCode = result.status ?? 1;
  const ok = exitCode === 0 && !result.error;
  const stderr = result.error
    ? `${result.stderr ?? ''}\n${result.error.message}`
    : (result.stderr ?? '');

  return {
    durationMs,
    exitCode,
    name: step.name,
    ok,
    summary: buildSummary(ok, result.stdout ?? '', stderr),
  };
};

const printUsage = (): void => {
  console.log(
    [
      'Usage: node scripts/worktree-init.mts [options]',
      '',
      'Options:',
      '  --convex-port <port>  Set VITE_CONVEX_URL=http://127.0.0.1:<port> when seeding .env.local',
      '  --force               Overwrite an existing .env.local from .env.example',
      '  --json                Emit machine-readable JSON output',
      '  -h, --help            Show this help message',
    ].join('\n'),
  );
};

const main = (): void => {
  let options: CliOptions;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (process.argv.includes('--json')) {
      console.log(
        JSON.stringify(
          {
            convexUrl: null,
            envLocalStatus: 'error',
            error: message,
            ok: false,
            steps: [],
            userDataDir: null,
            worktreeRoot: rootDir,
          },
          null,
          2,
        ),
      );
    } else {
      console.error(`worktree:init error: ${message}`);
      printUsage();
    }
    process.exitCode = 1;
    return;
  }

  if (options.help) {
    printUsage();
    return;
  }

  const envResult = ensureEnvLocal({
    convexPort: options.convexPort,
    force: options.force,
    worktreeRoot: rootDir,
  });

  const bootstrapSteps: BootstrapStep[] = [
    {
      args: [
        paraglideBinPath,
        'compile',
        '--project',
        './project.inlang',
        '--silent',
      ],
      command: process.execPath,
      name: 'i18n:compile',
      requireScriptPath: paraglideBinPath,
    },
    {
      args: [path.join(rootDir, 'scripts', 'routes-generate.mts')],
      command: process.execPath,
      name: 'routes:generate',
      requireScriptPath: null,
    },
  ];

  const steps = bootstrapSteps.map((step) => runStep(step));
  const ok = steps.every((step) => step.ok);

  if (options.json) {
    console.log(
      JSON.stringify(
        {
          convexUrl: envResult.convexUrl,
          envLocalStatus: envResult.envLocalStatus,
          ok,
          steps,
          userDataDir: envResult.userDataDir,
          worktreeRoot: rootDir,
        },
        null,
        2,
      ),
    );
  } else {
    console.log(`Worktree root:         ${rootDir}`);
    console.log(`.env.local:            ${envResult.envLocalStatus}`);
    console.log(`VITE_CONVEX_URL:       ${envResult.convexUrl ?? '(unset)'}`);
    console.log(`UPRIGHT_USER_DATA_DIR: ${envResult.userDataDir ?? '(unset)'}`);
    if (
      envResult.envLocalStatus === 'preserved' &&
      (!envResult.hasConfiguredUserDataDir || options.convexPort !== null)
    ) {
      console.log(
        'Note: existing .env.local was preserved; pass --force to regenerate it from .env.example.',
      );
    }
    for (const step of steps) {
      const status = step.ok ? 'PASS' : 'FAIL';
      console.log(`[${status}] ${step.name} (${String(step.durationMs)}ms)`);
      if (!step.ok) {
        console.error(step.summary);
      }
    }
  }

  process.exitCode = ok ? 0 : 1;
};

main();
