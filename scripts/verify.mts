import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

export type VerifyCliOptions = {
  concurrency: number;
  fast: boolean;
  help: boolean;
  json: boolean;
  staticOnly: boolean;
};

export type VerifyLastPassRecord = {
  fast: boolean;
  finishedAt: number;
  startedAt: number;
};

export type VerifyStep = {
  args: string[];
  command: string;
  fatal?: boolean;
  name: string;
  priority?: number;
};

export type VerifyStepResult = {
  durationMs: number;
  exitCode: number;
  logPath?: string;
  name: string;
  ok: boolean;
  summary: string;
};

type VerifyPlan = {
  prerequisiteSteps: VerifyStep[];
  staticSteps: VerifyStep[];
  testSteps: VerifyStep[];
};

type VerifyPlanOptions = {
  fast: boolean;
  hasGitHead: boolean;
  rootDir: string;
  staticOnly: boolean;
};

const defaultRootDir = path.resolve(import.meta.dirname, '..');
const isWindows = process.platform === 'win32';
const VERIFY_LOGS_REL_DIR = '.vite/verify-logs';
// WHY: Store persistent verify caches and pass stamps outside .vite/ because @electron-forge/plugin-vite wipes .vite/ on start/package.
const VERIFY_CACHE_REL_DIR = 'node_modules/.cache/upright/verify-cache';
export const VERIFY_LAST_PASS_REL_PATH =
  'node_modules/.cache/upright/verify-last-pass.json';

const ansiEscapePattern = new RegExp(
  `${String.fromCharCode(0x1b)}\\[[0-9;]*m`,
  'g',
);

const vitestFailureStartPattern =
  /^(?:FAIL\s|⎯+.*Failed|Errors\s+\d+|AssertionError|TypeError|ReferenceError|Error:)/u;

export const getDefaultConcurrency = (): number =>
  Math.max(1, Math.min(3, os.availableParallelism()));

const binPath = (rootDir: string, name: string): string =>
  path.join(rootDir, 'node_modules', '.bin', isWindows ? `${name}.cmd` : name);

const stripAnsi = (text: string): string => text.replace(ansiEscapePattern, '');

const parsePositiveInteger = (flagName: string, rawValue: string): number => {
  const trimmed = rawValue.trim();
  if (!/^\d+$/u.test(trimmed)) {
    throw new Error(
      `Invalid ${flagName} value "${rawValue}". Expected a positive integer.`,
    );
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(
      `Invalid ${flagName} value "${rawValue}". Expected a positive integer.`,
    );
  }
  return parsed;
};

export const parseVerifyArgs = (
  argv: readonly string[],
  defaultConcurrency: number = getDefaultConcurrency(),
): VerifyCliOptions => {
  let concurrency = defaultConcurrency;
  let fast = false;
  let help = false;
  let json = false;
  let staticOnly = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === undefined) {
      continue;
    }
    if (arg === '--json') {
      json = true;
      continue;
    }
    if (arg === '--static-only') {
      staticOnly = true;
      continue;
    }
    if (arg === '--fast') {
      fast = true;
      continue;
    }
    if (arg === '--sequential') {
      concurrency = 1;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      help = true;
      continue;
    }
    if (arg === '--concurrency') {
      const nextArg = argv[index + 1];
      if (nextArg === undefined) {
        throw new Error('Missing value after --concurrency.');
      }
      concurrency = parsePositiveInteger('--concurrency', nextArg);
      index += 1;
      continue;
    }
    if (arg.startsWith('--concurrency=')) {
      concurrency = parsePositiveInteger(
        '--concurrency',
        arg.slice('--concurrency='.length),
      );
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  return {
    concurrency,
    fast,
    help,
    json,
    staticOnly,
  };
};

export const sanitizeStepLogName = (stepName: string): string =>
  `${stepName.replace(/[^A-Za-z0-9_-]+/gu, '-').replace(/^-+|-+$/gu, '') || 'step'}.log`;

const formatFailureExcerpt = (
  lines: readonly string[],
  totalCount: number,
  omittedCount: number,
  logPath?: string,
): string => {
  const maxChars = 1800;
  const joined = lines.join('\n');
  const logHint = logPath ? `; full log: ${logPath}` : '';

  if (joined.length <= maxChars && omittedCount === 0) {
    return joined;
  }

  const truncated =
    joined.length > maxChars ? `${joined.slice(0, maxChars)}...` : joined;

  if (omittedCount > 0) {
    return `${truncated}\n... (+${String(omittedCount)} more line(s) of ${String(totalCount)}${logHint})`;
  }

  return logPath ? `${truncated}\n... (full log: ${logPath})` : truncated;
};

export const buildSummary = (
  stepName: string,
  ok: boolean,
  stdout: string,
  stderr: string,
  logPath?: string,
): string => {
  const combined = stripAnsi(`${stdout}\n${stderr}`)
    .split(/\r?\n/u)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0);

  if (combined.length === 0) {
    return ok ? 'passed' : 'failed with no output';
  }

  if (ok) {
    const testFilesLine = combined
      .find((line) => /^\s*Test Files\s+/u.test(line))
      ?.trim()
      .replace(/\s+/gu, ' ');
    const testsLine = combined
      .find((line) => /^\s*Tests\s+/u.test(line))
      ?.trim()
      .replace(/\s+/gu, ' ');
    if (testFilesLine && testsLine) {
      return `${testFilesLine} · ${testsLine}`;
    }

    return (combined.at(-1) ?? 'passed').trim();
  }

  const maxLines = 20;
  if (stepName === 'test:run') {
    const failureIndex = combined.findIndex((line) =>
      vitestFailureStartPattern.test(line.trim()),
    );
    if (failureIndex >= 0) {
      const slice = combined.slice(failureIndex, failureIndex + maxLines);
      const omitted = combined.length - slice.length;
      return formatFailureExcerpt(slice, combined.length, omitted, logPath);
    }

    const tailSlice = combined.slice(-maxLines);
    const omitted = Math.max(0, combined.length - tailSlice.length);
    return formatFailureExcerpt(tailSlice, combined.length, omitted, logPath);
  }

  const headSlice = combined.slice(0, maxLines);
  const omitted = Math.max(0, combined.length - headSlice.length);
  return formatFailureExcerpt(headSlice, combined.length, omitted, logPath);
};

export const buildVerifyPlan = ({
  fast,
  hasGitHead,
  rootDir,
  staticOnly,
}: VerifyPlanOptions): VerifyPlan => {
  const cacheDir = path.join(rootDir, VERIFY_CACHE_REL_DIR);
  const prerequisiteSteps: VerifyStep[] = [
    {
      args: ['compile', '--project', './project.inlang', '--silent'],
      command: binPath(rootDir, 'paraglide-js'),
      fatal: true,
      name: 'i18n:compile',
    },
  ];

  // WHY: ESLint --concurrency auto multiplies typescript-eslint projectService startup cost, so fast mode relies on ESLint --cache instead.
  const eslintArgs = fast
    ? [
        '--max-warnings=0',
        '--cache',
        '--cache-location',
        path.join(cacheDir, 'eslint'),
        '.',
      ]
    : ['--max-warnings=0', '.'];

  const prettierArgs = fast
    ? [
        '--check',
        '--cache',
        '--cache-location',
        path.join(cacheDir, 'prettier'),
        '.',
      ]
    : ['--check', '.'];

  const typecheckAppArgs = fast
    ? [
        '--noEmit',
        '--incremental',
        '--tsBuildInfoFile',
        path.join(cacheDir, 'app.tsbuildinfo'),
      ]
    : ['--noEmit'];

  const typecheckConvexArgs = fast
    ? [
        '-p',
        'convex/tsconfig.json',
        '--noEmit',
        '--incremental',
        '--tsBuildInfoFile',
        path.join(cacheDir, 'convex.tsbuildinfo'),
      ]
    : ['-p', 'convex/tsconfig.json', '--noEmit'];

  const staticSteps: VerifyStep[] = [
    {
      args: [path.join(rootDir, 'scripts', 'check-i18n.mts')],
      command: process.execPath,
      name: 'i18n:check',
      priority: 1,
    },
    {
      args: [path.join(rootDir, 'scripts', 'check-routes.mts')],
      command: process.execPath,
      name: 'routes:check',
      priority: 1,
    },
    {
      args: eslintArgs,
      command: binPath(rootDir, 'eslint'),
      name: 'eslint',
      priority: 10,
    },
    {
      args: prettierArgs,
      command: binPath(rootDir, 'prettier'),
      name: 'prettier',
      priority: 3,
    },
    {
      args: typecheckAppArgs,
      command: binPath(rootDir, 'tsc'),
      name: 'typecheck:app',
      priority: 9,
    },
    {
      args: typecheckConvexArgs,
      command: binPath(rootDir, 'tsc'),
      name: 'typecheck:convex',
      priority: 2,
    },
    {
      args: [],
      command: binPath(rootDir, 'knip'),
      name: 'knip',
      priority: 5,
    },
    {
      args: ['src', 'convex', 'e2e'],
      command: binPath(rootDir, 'depcruise'),
      name: 'depcruise',
      priority: 4,
    },
  ];

  // WHY: Vitest loads paraglideVitePlugin which rewrites src/paraglide/, so tests run after static checks to avoid racing tsc/eslint/knip/depcruise.
  const testSteps: VerifyStep[] = staticOnly
    ? []
    : [
        {
          args:
            fast && hasGitHead
              ? ['run', '--changed', '--passWithNoTests']
              : ['run'],
          command: binPath(rootDir, 'vitest'),
          name: 'test:run',
        },
      ];

  return {
    prerequisiteSteps,
    staticSteps,
    testSteps,
  };
};

export const runWithConcurrency = async <T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> => {
  const results = new Array<R>(items.length);
  const workerCount = Math.max(1, Math.min(concurrency, items.length));
  let nextIndex = 0;

  const runWorker = async (): Promise<void> => {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      const item = items[currentIndex];
      if (item !== undefined) {
        results[currentIndex] = await worker(item, currentIndex);
      }
    }
  };

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  return results;
};

const hasGitHeadCommit = (rootDir: string): boolean => {
  const result = spawnSync('git', ['rev-parse', '--verify', 'HEAD'], {
    cwd: rootDir,
    stdio: 'ignore',
  });
  return result.status === 0;
};

export const readVerifyLastPass = (
  rootDir: string,
): null | VerifyLastPassRecord => {
  const stampPath = path.join(rootDir, VERIFY_LAST_PASS_REL_PATH);
  try {
    const raw = fs.readFileSync(stampPath, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    const candidate = parsed as Record<string, unknown>;
    if (
      typeof candidate.fast !== 'boolean' ||
      typeof candidate.finishedAt !== 'number' ||
      !Number.isFinite(candidate.finishedAt) ||
      typeof candidate.startedAt !== 'number' ||
      !Number.isFinite(candidate.startedAt)
    ) {
      return null;
    }
    return {
      fast: candidate.fast,
      finishedAt: candidate.finishedAt,
      startedAt: candidate.startedAt,
    };
  } catch {
    return null;
  }
};

export const writeVerifyLastPass = (
  rootDir: string,
  record: VerifyLastPassRecord,
): void => {
  const stampPath = path.join(rootDir, VERIFY_LAST_PASS_REL_PATH);
  fs.mkdirSync(path.dirname(stampPath), { recursive: true });
  fs.writeFileSync(stampPath, `${JSON.stringify(record, null, 2)}\n`, 'utf8');
};

const writeFailureLog = (
  rootDir: string,
  stepName: string,
  stdout: string,
  stderr: string,
): string => {
  const logDir = path.join(rootDir, VERIFY_LOGS_REL_DIR);
  fs.mkdirSync(logDir, { recursive: true });
  const fileName = sanitizeStepLogName(stepName);
  const fullPath = path.join(logDir, fileName);
  const content = stripAnsi(
    [stdout.trimEnd(), stderr.trimEnd()].filter(Boolean).join('\n\n'),
  );
  fs.writeFileSync(
    fullPath,
    content.length > 0 ? `${content}\n` : 'failed with no output\n',
    'utf8',
  );
  return `${VERIFY_LOGS_REL_DIR}/${fileName}`;
};

const runStep = (
  step: VerifyStep,
  rootDir: string,
): Promise<VerifyStepResult> =>
  new Promise((resolve) => {
    const start = performance.now();
    const child = spawn(step.command, step.args, {
      cwd: rootDir,
      env: process.env,
      shell: isWindows && step.command !== process.execPath,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const stdoutChunks: string[] = [];
    const stderrChunks: string[] = [];

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdoutChunks.push(chunk);
    });
    child.stderr.on('data', (chunk: string) => {
      stderrChunks.push(chunk);
    });

    const finalize = (exitCode: number, spawnError?: Error): void => {
      const durationMs = Math.round(performance.now() - start);
      const ok = exitCode === 0 && !spawnError;
      const stdout = stdoutChunks.join('');
      const rawStderr = stderrChunks.join('');
      const stderr = spawnError
        ? `${rawStderr}\n${spawnError.message}`
        : rawStderr;
      const logPath = ok
        ? undefined
        : writeFailureLog(rootDir, step.name, stdout, stderr);

      resolve({
        durationMs,
        exitCode,
        ...(logPath ? { logPath } : {}),
        name: step.name,
        ok,
        summary: buildSummary(step.name, ok, stdout, stderr, logPath),
      });
    };

    let settled = false;
    child.once('error', (error) => {
      if (settled) {
        return;
      }
      settled = true;
      finalize(1, error);
    });

    child.once('close', (code) => {
      if (settled) {
        return;
      }
      settled = true;
      finalize(code ?? 1);
    });
  });

const printUsage = (): void => {
  console.log(
    [
      'Usage: node scripts/verify.mts [options]',
      '',
      'Options:',
      '  --fast                Use ESLint/Prettier/TypeScript caches and Vitest --changed for rapid inner-loop checks',
      '  --static-only         Run static checks without executing Vitest',
      '  --concurrency <n>     Max parallel read-only checks after i18n:compile (default: min(3, CPUs))',
      '  --sequential          Run all steps sequentially (equivalent to --concurrency 1)',
      '  --json                Emit machine-readable JSON output',
      '  -h, --help            Show this help message',
    ].join('\n'),
  );
};

const runCli = async (
  argv: readonly string[] = process.argv.slice(2),
  rootDir: string = defaultRootDir,
): Promise<number> => {
  let options: VerifyCliOptions;
  try {
    options = parseVerifyArgs(argv);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (argv.includes('--json')) {
      console.log(
        JSON.stringify(
          {
            durationMs: 0,
            error: message,
            fast: argv.includes('--fast'),
            ok: false,
            steps: [],
          },
          null,
          2,
        ),
      );
    } else {
      console.error(`verify error: ${message}`);
      printUsage();
    }
    return 1;
  }

  if (options.help) {
    printUsage();
    return 0;
  }

  fs.rmSync(path.join(rootDir, VERIFY_LOGS_REL_DIR), {
    force: true,
    recursive: true,
  });
  if (options.fast) {
    fs.mkdirSync(path.join(rootDir, VERIFY_CACHE_REL_DIR), { recursive: true });
  }

  const plan = buildVerifyPlan({
    fast: options.fast,
    hasGitHead: options.fast ? hasGitHeadCommit(rootDir) : false,
    rootDir,
    staticOnly: options.staticOnly,
  });

  const startedAt = Date.now();
  const totalStart = performance.now();
  const results: VerifyStepResult[] = [];
  let aborted = false;

  for (const step of plan.prerequisiteSteps) {
    const stepResult = await runStep(step, rootDir);
    results.push(stepResult);
    if (!stepResult.ok && step.fatal) {
      aborted = true;
      break;
    }
  }

  if (!aborted) {
    const dispatchOrder = plan.staticSteps
      .map((step, index) => ({ index, step }))
      .sort((a, b) => (b.step.priority ?? 0) - (a.step.priority ?? 0));
    const orderedStaticResults = new Array<VerifyStepResult>(
      plan.staticSteps.length,
    );
    await runWithConcurrency(
      dispatchOrder,
      options.concurrency,
      async ({ index, step }) => {
        orderedStaticResults[index] = await runStep(step, rootDir);
      },
    );
    results.push(...orderedStaticResults);

    for (const step of plan.testSteps) {
      results.push(await runStep(step, rootDir));
    }
  }

  const durationMs = Math.round(performance.now() - totalStart);
  const ok = results.every((step) => step.ok);
  if (ok && !options.staticOnly) {
    writeVerifyLastPass(rootDir, {
      fast: options.fast,
      finishedAt: Date.now(),
      startedAt,
    });
  }

  if (options.json) {
    console.log(
      JSON.stringify(
        {
          durationMs,
          fast: options.fast,
          ok,
          steps: results,
        },
        null,
        2,
      ),
    );
  } else {
    for (const step of results) {
      const status = step.ok ? 'PASS' : 'FAIL';
      console.log(`[${status}] ${step.name} (${String(step.durationMs)}ms)`);
      if (!step.ok) {
        console.error(step.summary);
        if (step.logPath) {
          console.error(`Full log: ${step.logPath}`);
        }
      }
    }
    const modeLabel = options.fast ? 'Fast verification' : 'Verification';
    console.log(
      `\n${modeLabel} ${ok ? 'passed' : 'failed'} in ${String(durationMs)}ms (${String(results.filter((step) => step.ok).length)}/${String(results.length)} steps passed).`,
    );
  }

  return ok ? 0 : 1;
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
