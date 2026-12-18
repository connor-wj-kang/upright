import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { describe, expect, it } from 'vitest';

import {
  checkRouteTree,
  compareRouteTreeContent,
  formatRouteTreeCheckMessage,
  normalizeLineEndings,
} from './check-routes.mts';

const repoRoot = path.resolve(import.meta.dirname, '..');
const scriptPath = path.resolve(import.meta.dirname, 'check-routes.mts');

describe('check-routes', () => {
  it('normalizes CRLF line endings and compares route tree content accurately', () => {
    expect(normalizeLineEndings('a\r\nb\r\nc')).toBe('a\nb\nc');

    expect(
      compareRouteTreeContent('line1\r\nline2\r\n', 'line1\nline2\n'),
    ).toEqual({
      matches: true,
    });

    expect(
      compareRouteTreeContent('line1\nwrong\nline3', 'line1\nexpected\nline3'),
    ).toEqual({
      actualLine: 'wrong',
      expectedLine: 'expected',
      firstDiffLine: 2,
      matches: false,
    });

    expect(compareRouteTreeContent('line1', 'line1\nline2')).toEqual({
      expectedLine: 'line2',
      firstDiffLine: 2,
      matches: false,
    });
  });

  it('formats clear human-readable pass and failure messages', () => {
    expect(
      formatRouteTreeCheckMessage({
        ok: true,
        routeTreePath: '/repo/src/routeTree.gen.ts',
      }),
    ).toContain('routes:check passed');

    expect(
      formatRouteTreeCheckMessage({
        ok: false,
        reason: 'missing-routes-dir',
        routeTreePath: '/repo/src/routeTree.gen.ts',
      }),
    ).toContain('src/routes directory is missing');

    expect(
      formatRouteTreeCheckMessage({
        ok: false,
        reason: 'missing-generated',
        routeTreePath: '/repo/src/routeTree.gen.ts',
      }),
    ).toContain('npm run routes:generate');

    const driftMessage = formatRouteTreeCheckMessage({
      actualLine: "import { Route as Old } from './routes/old'",
      expectedLine: "import { Route as New } from './routes/new'",
      firstDiffLine: 12,
      ok: false,
      reason: 'drift',
      routeTreePath: '/repo/src/routeTree.gen.ts',
    });
    expect(driftMessage).toContain('first difference at line 12');
    expect(driftMessage).toContain('expected:');
    expect(driftMessage).toContain('actual:');
    expect(driftMessage).toContain('npm run routes:generate');
  });

  it('passes against the current repository route tree without mutating tracked files', async () => {
    const routeTreePath = path.join(repoRoot, 'src', 'routeTree.gen.ts');
    const before = await fs.readFile(routeTreePath, 'utf8');

    const result = await checkRouteTree(repoRoot);
    const after = await fs.readFile(routeTreePath, 'utf8');

    expect(result.ok).toBe(true);
    expect(after).toBe(before);
  });

  it('detects missing directories, missing generated file, and route tree drift without mutating files', async () => {
    const tempRoot = await fs.mkdtemp(
      path.join(os.tmpdir(), 'upright-check-routes-test-'),
    );

    try {
      const missingRoutesResult = await checkRouteTree(tempRoot);
      expect(missingRoutesResult.ok).toBe(false);
      expect(missingRoutesResult.reason).toBe('missing-routes-dir');

      const tempRoutesDir = path.join(tempRoot, 'src', 'routes');
      await fs.mkdir(path.dirname(tempRoutesDir), { recursive: true });
      await fs.cp(path.join(repoRoot, 'src', 'routes'), tempRoutesDir, {
        recursive: true,
      });

      const missingGeneratedResult = await checkRouteTree(tempRoot);
      expect(missingGeneratedResult.ok).toBe(false);
      expect(missingGeneratedResult.reason).toBe('missing-generated');

      const tempRouteTreePath = path.join(tempRoot, 'src', 'routeTree.gen.ts');
      const staleContent =
        '// stale route tree\nexport const routeTree = null;\n';
      await fs.writeFile(tempRouteTreePath, staleContent, 'utf8');

      const driftResult = await checkRouteTree(tempRoot);
      expect(driftResult.ok).toBe(false);
      expect(driftResult.reason).toBe('drift');
      expect(driftResult.firstDiffLine).toBe(1);
      expect(await fs.readFile(tempRouteTreePath, 'utf8')).toBe(staleContent);

      await fs.copyFile(
        path.join(repoRoot, 'src', 'routeTree.gen.ts'),
        tempRouteTreePath,
      );
      const syncedResult = await checkRouteTree(tempRoot);
      expect(syncedResult.ok).toBe(true);

      await fs.writeFile(
        path.join(tempRoutesDir, 'about.tsx'),
        [
          "import { createFileRoute } from '@tanstack/react-router';",
          "export const Route = createFileRoute('/about')({",
          '  component: () => null,',
          '});',
          '',
        ].join('\n'),
        'utf8',
      );
      const addedRouteDrift = await checkRouteTree(tempRoot);
      expect(addedRouteDrift.ok).toBe(false);
      expect(addedRouteDrift.reason).toBe('drift');
    } finally {
      await fs.rm(tempRoot, { force: true, recursive: true });
    }
  });

  it('exits 0 when executed directly via CLI on an up-to-date repository', () => {
    const cliResult = spawnSync(process.execPath, [scriptPath], {
      cwd: repoRoot,
      encoding: 'utf8',
    });

    expect(cliResult.status).toBe(0);
    expect(cliResult.stdout).toContain('routes:check passed');
  });
});
