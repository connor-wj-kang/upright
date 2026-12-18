import { Generator, getConfig } from '@tanstack/router-generator';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

type RouteTreeCheckResult = {
  actualLine?: string;
  expectedLine?: string;
  firstDiffLine?: number;
  ok: boolean;
  reason?: 'drift' | 'missing-generated' | 'missing-routes-dir';
  routeTreePath: string;
};

type RouteTreeComparison = {
  actualLine?: string;
  expectedLine?: string;
  firstDiffLine?: number;
  matches: boolean;
};

const defaultRootDir = path.resolve(import.meta.dirname, '..');

export const normalizeLineEndings = (content: string): string =>
  content.replace(/\r\n/gu, '\n');

export const compareRouteTreeContent = (
  actual: string,
  expected: string,
): RouteTreeComparison => {
  const normalizedActual = normalizeLineEndings(actual);
  const normalizedExpected = normalizeLineEndings(expected);
  if (normalizedActual === normalizedExpected) {
    return { matches: true };
  }

  const actualLines = normalizedActual.split('\n');
  const expectedLines = normalizedExpected.split('\n');
  const maxLines = Math.max(actualLines.length, expectedLines.length);

  for (let index = 0; index < maxLines; index += 1) {
    const actualLine = actualLines[index];
    const expectedLine = expectedLines[index];
    if (actualLine !== expectedLine) {
      return {
        ...(actualLine === undefined ? {} : { actualLine }),
        ...(expectedLine === undefined ? {} : { expectedLine }),
        firstDiffLine: index + 1,
        matches: false,
      };
    }
  }

  return { matches: false };
};

export const checkRouteTree = async (
  rootDir: string = defaultRootDir,
): Promise<RouteTreeCheckResult> => {
  const routesDir = path.join(rootDir, 'src', 'routes');
  const routeTreePath = path.join(rootDir, 'src', 'routeTree.gen.ts');

  if (!fs.existsSync(routesDir)) {
    return {
      ok: false,
      reason: 'missing-routes-dir',
      routeTreePath,
    };
  }

  if (!fs.existsSync(routeTreePath)) {
    return {
      ok: false,
      reason: 'missing-generated',
      routeTreePath,
    };
  }

  const actualContent = await fsp.readFile(routeTreePath, 'utf8');
  const tempRoot = await fsp.mkdtemp(
    path.join(os.tmpdir(), 'upright-routes-check-'),
  );

  try {
    // WHY: Generate into an isolated temporary directory so route-tree checks stay strictly read-only and never race parallel static checks.
    const tempRoutesDir = path.join(tempRoot, 'src', 'routes');
    const tempRouteTreePath = path.join(tempRoot, 'src', 'routeTree.gen.ts');
    await fsp.mkdir(path.dirname(tempRoutesDir), { recursive: true });
    await fsp.cp(routesDir, tempRoutesDir, { recursive: true });

    const config = getConfig(
      {
        autoCodeSplitting: true,
        disableLogging: true,
        generatedRouteTree: tempRouteTreePath,
        routesDirectory: tempRoutesDir,
        target: 'react',
        tmpDir: path.join(tempRoot, '.tanstack-tmp'),
      },
      tempRoot,
    );
    const generator = new Generator({
      config,
      root: tempRoot,
      writeRouteFiles: false,
    });

    await generator.run();

    const expectedContent = await fsp.readFile(tempRouteTreePath, 'utf8');
    const comparison = compareRouteTreeContent(actualContent, expectedContent);
    if (comparison.matches) {
      return {
        ok: true,
        routeTreePath,
      };
    }

    return {
      ...(comparison.actualLine === undefined
        ? {}
        : { actualLine: comparison.actualLine }),
      ...(comparison.expectedLine === undefined
        ? {}
        : { expectedLine: comparison.expectedLine }),
      ...(comparison.firstDiffLine === undefined
        ? {}
        : { firstDiffLine: comparison.firstDiffLine }),
      ok: false,
      reason: 'drift',
      routeTreePath,
    };
  } finally {
    await fsp.rm(tempRoot, { force: true, recursive: true });
  }
};

export const formatRouteTreeCheckMessage = (
  result: RouteTreeCheckResult,
): string => {
  if (result.ok) {
    return 'routes:check passed (src/routeTree.gen.ts is up to date)';
  }

  if (result.reason === 'missing-routes-dir') {
    return 'routes:check failed: src/routes directory is missing.';
  }

  if (result.reason === 'missing-generated') {
    return 'routes:check failed: src/routeTree.gen.ts is missing. Run "npm run routes:generate".';
  }

  const lines = [
    `routes:check failed: src/routeTree.gen.ts is out of date${result.firstDiffLine ? ` (first difference at line ${String(result.firstDiffLine)})` : ''}.`,
  ];
  if (result.expectedLine !== undefined) {
    lines.push(`  expected: ${result.expectedLine}`);
  }
  if (result.actualLine !== undefined) {
    lines.push(`  actual:   ${result.actualLine}`);
  }
  lines.push(
    'Run "npm run routes:generate" to regenerate src/routeTree.gen.ts.',
  );
  return lines.join('\n');
};

const runCli = async (rootDir: string = defaultRootDir): Promise<number> => {
  const result = await checkRouteTree(rootDir);
  const message = formatRouteTreeCheckMessage(result);
  if (result.ok) {
    console.log(message);
    return 0;
  }

  console.error(message);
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
  process.exitCode = await runCli();
}
