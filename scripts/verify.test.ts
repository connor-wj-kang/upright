import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { describe, expect, it } from 'vitest';

import {
  buildSummary,
  buildVerifyPlan,
  getDefaultConcurrency,
  parseVerifyArgs,
  readVerifyLastPass,
  runWithConcurrency,
  sanitizeStepLogName,
  VERIFY_LAST_PASS_REL_PATH,
  writeVerifyLastPass,
} from './verify.mts';

const scriptPath = path.resolve(import.meta.dirname, 'verify.mts');

describe('verify helpers', () => {
  it('parses CLI flags and validates concurrency values', () => {
    expect(parseVerifyArgs([], 4)).toEqual({
      concurrency: 4,
      fast: false,
      help: false,
      json: false,
      staticOnly: false,
    });

    expect(
      parseVerifyArgs(['--fast', '--json', '--static-only', '--concurrency=2']),
    ).toEqual({
      concurrency: 2,
      fast: true,
      help: false,
      json: true,
      staticOnly: true,
    });

    expect(parseVerifyArgs(['--concurrency', '3', '--sequential'])).toEqual({
      concurrency: 1,
      fast: false,
      help: false,
      json: false,
      staticOnly: false,
    });

    expect(parseVerifyArgs(['--help'], 2).help).toBe(true);
    expect(getDefaultConcurrency()).toBeGreaterThanOrEqual(1);
    expect(getDefaultConcurrency()).toBeLessThanOrEqual(3);

    expect(() => parseVerifyArgs(['--concurrency'])).toThrow(
      'Missing value after --concurrency.',
    );
    expect(() => parseVerifyArgs(['--concurrency', '0'])).toThrow(
      'Expected a positive integer',
    );
    expect(() => parseVerifyArgs(['--concurrency=abc'])).toThrow(
      'Expected a positive integer',
    );
    expect(() => parseVerifyArgs(['--bogus'])).toThrow(
      'Unknown argument: --bogus',
    );
  });

  it('sanitizes step names into safe log filenames', () => {
    expect(sanitizeStepLogName('typecheck:app')).toBe('typecheck-app.log');
    expect(sanitizeStepLogName('test:run')).toBe('test-run.log');
    expect(sanitizeStepLogName('i18n:compile')).toBe('i18n-compile.log');
    expect(sanitizeStepLogName(':::')).toBe('step.log');
  });

  it('builds full and fast verification plans cleanly', () => {
    const fullPlan = buildVerifyPlan({
      fast: false,
      hasGitHead: true,
      rootDir: '/repo',
      staticOnly: false,
    });

    expect(fullPlan.prerequisiteSteps.map((step) => step.name)).toEqual([
      'i18n:compile',
    ]);
    expect(fullPlan.staticSteps.map((step) => step.name)).toEqual([
      'i18n:check',
      'routes:check',
      'eslint',
      'prettier',
      'typecheck:app',
      'typecheck:convex',
      'knip',
      'depcruise',
    ]);
    expect(
      fullPlan.staticSteps.find((step) => step.name === 'routes:check')?.args,
    ).toEqual([path.join('/repo', 'scripts', 'check-routes.mts')]);
    expect(fullPlan.testSteps.map((step) => step.name)).toEqual(['test:run']);
    expect(
      fullPlan.staticSteps.find((step) => step.name === 'eslint')?.args,
    ).toEqual(['--max-warnings=0', '.']);
    expect(
      fullPlan.testSteps.find((step) => step.name === 'test:run')?.args,
    ).toEqual(['run']);

    const fastPlan = buildVerifyPlan({
      fast: true,
      hasGitHead: true,
      rootDir: '/repo',
      staticOnly: false,
    });
    expect(
      fastPlan.staticSteps.find((step) => step.name === 'eslint')?.args,
    ).toContain('--cache');
    expect(
      fastPlan.staticSteps.find((step) => step.name === 'prettier')?.args,
    ).toContain('--cache');
    expect(
      fastPlan.staticSteps.find((step) => step.name === 'typecheck:app')?.args,
    ).toContain('--incremental');
    expect(
      fastPlan.staticSteps.find((step) => step.name === 'typecheck:convex')
        ?.args,
    ).toContain('--incremental');
    expect(
      fastPlan.testSteps.find((step) => step.name === 'test:run')?.args,
    ).toEqual(['run', '--changed', '--passWithNoTests']);

    const fastNoHeadPlan = buildVerifyPlan({
      fast: true,
      hasGitHead: false,
      rootDir: '/repo',
      staticOnly: false,
    });
    expect(
      fastNoHeadPlan.testSteps.find((step) => step.name === 'test:run')?.args,
    ).toEqual(['run']);

    const staticOnlyPlan = buildVerifyPlan({
      fast: false,
      hasGitHead: true,
      rootDir: '/repo',
      staticOnly: true,
    });
    expect(staticOnlyPlan.testSteps).toEqual([]);
  });

  it('extracts Vitest failure blocks instead of truncating after passing banners', () => {
    const passingLines = Array.from(
      { length: 25 },
      (_, idx) => ` ✓ src/file-${String(idx)}.test.ts (2 tests) 5ms`,
    );
    const vitestOutput = [
      ' RUN v5.1.2 /repo',
      ...passingLines,
      ' FAIL src/broken.test.ts > fails properly',
      ' AssertionError: expected 1 to be 2',
      '   at src/broken.test.ts:10:15',
    ].join('\n');

    const summary = buildSummary(
      'test:run',
      false,
      vitestOutput,
      '',
      '.vite/verify-logs/test-run.log',
    );
    expect(summary).toContain('FAIL src/broken.test.ts > fails properly');
    expect(summary).toContain('AssertionError: expected 1 to be 2');
    expect(summary).toContain('.vite/verify-logs/test-run.log');
  });

  it('falls back to tail lines for Vitest failures without standard FAIL markers', () => {
    const lines = Array.from(
      { length: 30 },
      (_, idx) => `line ${String(idx + 1)}`,
    ).join('\n');
    const summary = buildSummary(
      'test:run',
      false,
      lines,
      '',
      '.vite/verify-logs/test-run.log',
    );
    expect(summary).toContain('line 30');
    expect(summary).not.toContain('line 1\n');
    expect(summary).toContain('.vite/verify-logs/test-run.log');
  });

  it('summarizes passing Vitest runs and empty outputs cleanly', () => {
    expect(buildSummary('eslint', true, '', '')).toBe('passed');
    expect(buildSummary('eslint', false, '', '')).toBe('failed with no output');
    expect(
      buildSummary(
        'test:run',
        true,
        ' Test Files  19 passed (19)\n      Tests  90 passed (90)\n',
        '',
      ),
    ).toBe('Test Files 19 passed (19) · Tests 90 passed (90)');
  });

  it('runs async tasks with bounded concurrency while preserving result order', async () => {
    let active = 0;
    let peak = 0;
    const delays = [40, 10, 30, 5, 20];

    const results = await runWithConcurrency(delays, 2, async (delay, idx) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, delay));
      active -= 1;
      return `item-${String(idx)}-${String(delay)}`;
    });

    expect(peak).toBeLessThanOrEqual(2);
    expect(results).toEqual([
      'item-0-40',
      'item-1-10',
      'item-2-30',
      'item-3-5',
      'item-4-20',
    ]);
  });

  it('prints help and JSON CLI errors cleanly', () => {
    const helpResult = spawnSync(process.execPath, [scriptPath, '--help'], {
      encoding: 'utf8',
    });
    expect(helpResult.status).toBe(0);
    expect(helpResult.stdout).toContain('Usage: node scripts/verify.mts');

    const badArgResult = spawnSync(
      process.execPath,
      [scriptPath, '--invalid-flag', '--json'],
      {
        encoding: 'utf8',
      },
    );
    expect(badArgResult.status).toBe(1);
    const parsed = JSON.parse(badArgResult.stdout) as {
      error: string;
      ok: boolean;
    };
    expect(parsed.ok).toBe(false);
    expect(parsed.error).toContain('--invalid-flag');
  });

  it('persists and reads valid verify last-pass stamps while ignoring missing or corrupt files', () => {
    const tempRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), 'upright-verify-stamp-'),
    );

    try {
      expect(VERIFY_LAST_PASS_REL_PATH).toMatch(/^node_modules\/\.cache\//u);
      expect(readVerifyLastPass(tempRoot)).toBeNull();

      writeVerifyLastPass(tempRoot, {
        fast: true,
        finishedAt: 2500,
        startedAt: 2000,
      });
      expect(readVerifyLastPass(tempRoot)).toEqual({
        fast: true,
        finishedAt: 2500,
        startedAt: 2000,
      });

      const stampPath = path.join(tempRoot, VERIFY_LAST_PASS_REL_PATH);
      fs.writeFileSync(stampPath, '{"fast":true,"startedAt":"bad"}\n', 'utf8');
      expect(readVerifyLastPass(tempRoot)).toBeNull();

      fs.writeFileSync(stampPath, 'not-json', 'utf8');
      expect(readVerifyLastPass(tempRoot)).toBeNull();
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true });
    }
  });
});
