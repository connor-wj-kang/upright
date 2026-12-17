import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

type VerifyStep = {
  args: string[];
  command: string;
  fatal?: boolean;
  name: string;
};

type VerifyStepResult = {
  durationMs: number;
  exitCode: number;
  name: string;
  ok: boolean;
  summary: string;
};

const rootDir = path.resolve(import.meta.dirname, '..');
const jsonMode = process.argv.includes('--json');
const staticOnly = process.argv.includes('--static-only');
const isWindows = process.platform === 'win32';

const ansiEscapePattern = new RegExp(
  `${String.fromCharCode(0x1b)}\\[[0-9;]*m`,
  'g',
);

const binPath = (name: string): string =>
  path.join(rootDir, 'node_modules', '.bin', isWindows ? `${name}.cmd` : name);

const stripAnsi = (text: string): string => text.replace(ansiEscapePattern, '');

const buildSummary = (ok: boolean, stdout: string, stderr: string): string => {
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

  const maxLines = 15;
  const maxChars = 1200;
  const excerpt = combined.slice(0, maxLines).join('\n');
  if (excerpt.length <= maxChars && combined.length <= maxLines) {
    return excerpt;
  }

  const truncated = excerpt.slice(0, maxChars);
  const remaining = combined.length - maxLines;
  return remaining > 0
    ? `${truncated}\n... (+${String(remaining)} more line(s))`
    : `${truncated}...`;
};

const runStep = (step: VerifyStep): VerifyStepResult => {
  const start = performance.now();
  const result = spawnSync(step.command, step.args, {
    cwd: rootDir,
    encoding: 'utf8',
    env: process.env,
    shell: isWindows && step.command !== process.execPath,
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

const staticSteps: VerifyStep[] = [
  {
    args: ['compile', '--project', './project.inlang', '--silent'],
    command: binPath('paraglide-js'),
    fatal: true,
    name: 'i18n:compile',
  },
  {
    args: [path.join(rootDir, 'scripts', 'check-i18n.mts')],
    command: process.execPath,
    name: 'i18n:check',
  },
  {
    args: ['--max-warnings=0', '.'],
    command: binPath('eslint'),
    name: 'eslint',
  },
  {
    args: ['--check', '.'],
    command: binPath('prettier'),
    name: 'prettier',
  },
  {
    args: ['--noEmit'],
    command: binPath('tsc'),
    name: 'typecheck:app',
  },
  {
    args: ['-p', 'convex/tsconfig.json', '--noEmit'],
    command: binPath('tsc'),
    name: 'typecheck:convex',
  },
  {
    args: [],
    command: binPath('knip'),
    name: 'knip',
  },
  {
    args: ['src', 'convex', 'e2e'],
    command: binPath('depcruise'),
    name: 'depcruise',
  },
];

const testSteps: VerifyStep[] = [
  {
    args: ['run'],
    command: binPath('vitest'),
    name: 'test:run',
  },
];

const stepsToRun = staticOnly ? staticSteps : [...staticSteps, ...testSteps];
const totalStart = performance.now();
const results: VerifyStepResult[] = [];

for (const step of stepsToRun) {
  const stepResult = runStep(step);
  results.push(stepResult);
  if (!stepResult.ok && step.fatal) {
    break;
  }
}

const durationMs = Math.round(performance.now() - totalStart);
const ok = results.every((step) => step.ok);

if (jsonMode) {
  console.log(
    JSON.stringify(
      {
        durationMs,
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
    }
  }
  console.log(
    `\nVerification ${ok ? 'passed' : 'failed'} in ${String(durationMs)}ms (${String(results.filter((step) => step.ok).length)}/${String(results.length)} steps passed).`,
  );
}

process.exitCode = ok ? 0 : 1;
