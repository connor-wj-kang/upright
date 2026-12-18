import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { describe, expect, it } from 'vitest';

import {
  evaluateProtectedPaths,
  findProtectedPaths,
  isProtectedPath,
  normalizeRepoPath,
  parseCliArgs,
  PROTECTED_PATH_PATTERNS,
  PROTECTED_PATHS_LABEL,
} from './check-protected-paths.mts';

const scriptPath = path.resolve(
  import.meta.dirname,
  'check-protected-paths.mts',
);

type CliRunOptions = {
  args: string[];
  cwd?: string;
  input?: string;
};

type JsonOutput = {
  allowed: boolean;
  allowProtected?: boolean;
  checkedCount?: number;
  error?: string;
  label: string;
  matchedPaths: string[];
  status: string;
};

const runCli = ({ args, cwd, input }: CliRunOptions) =>
  spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: cwd ?? path.resolve(import.meta.dirname, '..'),
    encoding: 'utf8',
    input,
  });

const runGit = (cwd: string, args: string[]) => {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_AUTHOR_NAME: 'Test Author',
      GIT_COMMITTER_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'Test Committer',
    },
  });
  if (result.status !== 0) {
    throw new Error(
      `git ${args.join(' ')} failed: ${result.stderr || result.stdout}`,
    );
  }
  return result.stdout.trim();
};

describe('check-protected-paths helpers', () => {
  it('exports the expected protected path patterns and approval label', () => {
    expect(PROTECTED_PATHS_LABEL).toBe('allow-protected-paths');
    expect(PROTECTED_PATH_PATTERNS).toEqual([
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
    ]);
  });

  it('normalizes Windows separators, leading prefixes, and relative segments', () => {
    expect(normalizeRepoPath('src\\components\\ui\\button.tsx')).toBe(
      'src/components/ui/button.tsx',
    );
    expect(normalizeRepoPath('./AGENTS.md')).toBe('AGENTS.md');
    expect(normalizeRepoPath('/package.json')).toBe('package.json');
    expect(normalizeRepoPath('src/routes/../components/ui/card.tsx')).toBe(
      'src/components/ui/card.tsx',
    );
    expect(normalizeRepoPath('   ')).toBe('');
    expect(normalizeRepoPath('./')).toBe('');
  });

  it('matches all exact protected files and nested glob directories', () => {
    const protectedSamples = [
      '.github/CODEOWNERS',
      '.github/workflows/ci.yml',
      '.github/workflows/nested/check.yml',
      'AGENTS.md',
      'CLAUDE.md',
      '.agents/hooks.json',
      '.agents/mcp_config.json',
      '.agents/skills/convex/SKILL.md',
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
      '.husky/pre-commit',
      'forge.config.mts',
      'vite.main.config.mts',
      'vite.preload.config.mts',
      'vite.renderer.config.mts',
      'scripts/check-protected-paths.mts',
      'scripts/verify.mts',
      'e2e/fixtures.ts',
      'e2e/global-setup.mts',
      'e2e/smoke-packaged.mts',
      'src/main/security.ts',
      'src/components/ui/button.tsx',
      'src/components/ui/nested/item.tsx',
      'convex/_generated/api.d.ts',
      'convex/_generated/server.js',
    ];

    for (const sample of protectedSamples) {
      expect(isProtectedPath(sample)).toBe(true);
    }
  });

  it('does not match non-protected files or prefix near-misses', () => {
    const allowedSamples = [
      '',
      '.',
      'src/routes/index.tsx',
      'src/components/app-shell.tsx',
      'src/components/ui-extra/button.tsx',
      'src/AGENTS.md',
      'packages/sub/package.json',
      'convex/users.ts',
      'convex/_generated_backup/api.ts',
      '.github-extra/workflows/ci.yml',
      '.agents-notes/readme.md',
      'scripts-extra/verify.mts',
      'src/routeTree.gen.ts',
      'src/main/settings-store.ts',
      'e2e/app.spec.ts',
      'messages/en.json',
    ];

    for (const sample of allowedSamples) {
      expect(isProtectedPath(sample)).toBe(false);
    }
  });

  it('normalizes, deduplicates, and sorts matched protected paths', () => {
    const matched = findProtectedPaths([
      'src/routes/index.tsx',
      'src\\components\\ui\\button.tsx',
      './package.json',
      'package.json',
      '.github\\workflows\\ci.yml',
      'src/routes/../components/ui/button.tsx',
    ]);

    expect(matched).toEqual([
      '.github/workflows/ci.yml',
      'package.json',
      'src/components/ui/button.tsx',
    ]);
  });

  it('evaluates clean, blocked, and approved states deterministically', () => {
    const clean = evaluateProtectedPaths({
      allowProtected: false,
      files: ['src/routes/index.tsx', 'messages/en.json'],
    });
    expect(clean).toEqual({
      allowed: true,
      allowProtected: false,
      checkedCount: 2,
      label: 'allow-protected-paths',
      matchedPaths: [],
      status: 'clean',
    });

    const blocked = evaluateProtectedPaths({
      allowProtected: false,
      files: ['src/routes/index.tsx', 'package.json', '.github/dependabot.yml'],
    });
    expect(blocked).toEqual({
      allowed: false,
      allowProtected: false,
      checkedCount: 3,
      label: 'allow-protected-paths',
      matchedPaths: ['.github/dependabot.yml', 'package.json'],
      status: 'blocked',
    });

    const approved = evaluateProtectedPaths({
      allowProtected: true,
      files: ['src/routes/index.tsx', 'package.json'],
    });
    expect(approved).toEqual({
      allowed: true,
      allowProtected: true,
      checkedCount: 2,
      label: 'allow-protected-paths',
      matchedPaths: ['package.json'],
      status: 'approved',
    });
  });

  it('parses CLI flags and validates invalid combinations', () => {
    expect(parseCliArgs(['--files', 'a.ts,b.ts', '--allow', '--json'])).toEqual(
      {
        allow: true,
        base: null,
        files: ['a.ts', 'b.ts'],
        head: null,
        help: false,
        json: true,
        readStdin: false,
      },
    );

    expect(parseCliArgs(['--base=origin/main'])).toEqual({
      allow: false,
      base: 'origin/main',
      files: null,
      head: 'HEAD',
      help: false,
      json: false,
      readStdin: false,
    });

    expect(() => parseCliArgs(['--head', 'HEAD'])).toThrow(
      '--head requires --base.',
    );
    expect(() =>
      parseCliArgs(['--base', 'main', '--files', 'src/index.ts']),
    ).toThrow('Cannot combine --base/--head with --files.');
    expect(() => parseCliArgs(['--base', '--evil'])).toThrow(
      'Invalid git ref for --base',
    );
    expect(() => parseCliArgs(['--base'])).toThrow(
      'Missing value after --base.',
    );
    expect(() => parseCliArgs(['--head'])).toThrow(
      'Missing value after --head.',
    );
    expect(() => parseCliArgs(['--files'])).toThrow(
      'Missing value after --files.',
    );
    expect(() => parseCliArgs(['--unknown'])).toThrow(
      'Unknown argument: --unknown',
    );
  });
});

describe('check-protected-paths CLI', () => {
  it('exits 0 when only non-protected files changed via --files', () => {
    const result = runCli({
      args: ['--files', 'src/routes/index.tsx,messages/en.json'],
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('Protected-paths check passed');
    expect(result.stderr).toBe('');
  });

  it('exits 1 and prints matched paths and label instructions without --allow', () => {
    const result = runCli({
      args: ['--files', 'src/index.ts,AGENTS.md,src\\components\\ui\\card.tsx'],
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('AGENTS.md');
    expect(result.stderr).toContain('src/components/ui/card.tsx');
    expect(result.stderr).toContain('allow-protected-paths');
  });

  it('exits 0 and logs approved paths when --allow is passed', () => {
    const result = runCli({
      args: ['--files', 'package.json,.github/workflows/ci.yml', '--allow'],
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('approved via --allow');
    expect(result.stdout).toContain('.github/workflows/ci.yml');
    expect(result.stdout).toContain('package.json');
  });

  it('reads newline-separated file lists from stdin and handles empty stdin', () => {
    const blocked = runCli({
      args: [],
      input: 'src/app.tsx\nconvex/_generated/api.d.ts\n',
    });
    expect(blocked.status).toBe(1);
    expect(blocked.stderr).toContain('convex/_generated/api.d.ts');

    const empty = runCli({
      args: [],
      input: '',
    });
    expect(empty.status).toBe(0);
    expect(empty.stdout).toContain('0 file(s) checked');

    const dashStdin = runCli({
      args: ['--files', '-', '--allow'],
      input: 'forge.config.mts\n',
    });
    expect(dashStdin.status).toBe(0);
    expect(dashStdin.stdout).toContain('forge.config.mts');

    const help = runCli({
      args: ['--help'],
    });
    expect(help.status).toBe(0);
    expect(help.stdout).toContain(
      'Usage: node scripts/check-protected-paths.mts',
    );
  });

  it('emits structured JSON output with --json for clean, blocked, approved, and error cases', () => {
    const blocked = runCli({
      args: ['--files', 'knip.config.ts', '--json'],
    });
    expect(blocked.status).toBe(1);
    const blockedJson = JSON.parse(blocked.stdout) as JsonOutput;
    expect(blockedJson).toEqual({
      allowed: false,
      allowProtected: false,
      checkedCount: 1,
      label: 'allow-protected-paths',
      matchedPaths: ['knip.config.ts'],
      status: 'blocked',
    });

    const approved = runCli({
      args: ['--files', 'knip.config.ts', '--allow', '--json'],
    });
    expect(approved.status).toBe(0);
    const approvedJson = JSON.parse(approved.stdout) as JsonOutput;
    expect(approvedJson).toEqual({
      allowed: true,
      allowProtected: true,
      checkedCount: 1,
      label: 'allow-protected-paths',
      matchedPaths: ['knip.config.ts'],
      status: 'approved',
    });

    const invalid = runCli({
      args: ['--unknown-flag', '--json'],
    });
    expect(invalid.status).toBe(1);
    const invalidJson = JSON.parse(invalid.stdout) as JsonOutput;
    expect(invalidJson.status).toBe('error');
    expect(invalidJson.allowed).toBe(false);
    expect(invalidJson.error).toContain('Unknown argument');
  });

  it('diffs changed files via --base and --head in a git repository', () => {
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'upright-protected-paths-'),
    );

    try {
      runGit(tempDir, ['init', '-b', 'main']);
      fs.writeFileSync(path.join(tempDir, 'README.md'), 'initial\n', 'utf8');
      runGit(tempDir, ['add', 'README.md']);
      runGit(tempDir, ['commit', '-m', 'chore: initial commit']);
      const baseSha = runGit(tempDir, ['rev-parse', 'HEAD']);

      fs.mkdirSync(path.join(tempDir, 'src'), { recursive: true });
      fs.writeFileSync(
        path.join(tempDir, 'src', 'feature.ts'),
        'export const feature = 1;\n',
        'utf8',
      );
      runGit(tempDir, ['add', 'src/feature.ts']);
      runGit(tempDir, ['commit', '-m', 'feat: add feature']);
      const cleanSha = runGit(tempDir, ['rev-parse', 'HEAD']);

      const cleanResult = runCli({
        args: ['--base', baseSha, '--head', cleanSha, '--json'],
        cwd: tempDir,
      });
      expect(cleanResult.status).toBe(0);
      expect((JSON.parse(cleanResult.stdout) as JsonOutput).status).toBe(
        'clean',
      );

      fs.mkdirSync(path.join(tempDir, '.github', 'workflows'), {
        recursive: true,
      });
      fs.writeFileSync(
        path.join(tempDir, '.github', 'workflows', 'ci.yml'),
        'name: CI\n',
        'utf8',
      );
      runGit(tempDir, ['add', '.github/workflows/ci.yml']);
      runGit(tempDir, ['commit', '-m', 'chore(ci): update workflow']);
      const protectedSha = runGit(tempDir, ['rev-parse', 'HEAD']);

      const blockedResult = runCli({
        args: ['--base', baseSha, '--head', protectedSha, '--json'],
        cwd: tempDir,
      });
      expect(blockedResult.status).toBe(1);
      const blockedPayload = JSON.parse(blockedResult.stdout) as JsonOutput;
      expect(blockedPayload.matchedPaths).toEqual(['.github/workflows/ci.yml']);
      expect(blockedPayload.status).toBe('blocked');

      const approvedResult = runCli({
        args: ['--base', baseSha, '--head', protectedSha, '--allow', '--json'],
        cwd: tempDir,
      });
      expect(approvedResult.status).toBe(0);
      expect((JSON.parse(approvedResult.stdout) as JsonOutput).status).toBe(
        'approved',
      );

      runGit(tempDir, ['checkout', '-b', 'feature/clean-pr', baseSha]);
      fs.mkdirSync(path.join(tempDir, 'src'), { recursive: true });
      fs.writeFileSync(
        path.join(tempDir, 'src', 'only-app.ts'),
        'export const app = true;\n',
        'utf8',
      );
      runGit(tempDir, ['add', 'src/only-app.ts']);
      runGit(tempDir, ['commit', '-m', 'feat: add app file']);
      const featureSha = runGit(tempDir, ['rev-parse', 'HEAD']);

      const divergedResult = runCli({
        args: ['--base', protectedSha, '--head', featureSha, '--json'],
        cwd: tempDir,
      });
      expect(divergedResult.status).toBe(0);
      const divergedPayload = JSON.parse(divergedResult.stdout) as JsonOutput;
      expect(divergedPayload.status).toBe('clean');
      expect(divergedPayload.matchedPaths).toEqual([]);

      runGit(tempDir, ['checkout', 'main']);
      fs.writeFileSync(path.join(tempDir, 'AGENTS.md'), '# Agents\n', 'utf8');
      runGit(tempDir, ['add', 'AGENTS.md']);
      runGit(tempDir, ['commit', '-m', 'docs: add AGENTS.md']);
      const beforeRenameSha = runGit(tempDir, ['rev-parse', 'HEAD']);

      runGit(tempDir, ['mv', 'AGENTS.md', 'docs-moved.md']);
      runGit(tempDir, ['commit', '-m', 'chore: rename AGENTS.md']);
      const afterRenameSha = runGit(tempDir, ['rev-parse', 'HEAD']);

      const renameResult = runCli({
        args: ['--base', beforeRenameSha, '--head', afterRenameSha, '--json'],
        cwd: tempDir,
      });
      expect(renameResult.status).toBe(1);
      const renamePayload = JSON.parse(renameResult.stdout) as JsonOutput;
      expect(renamePayload.status).toBe('blocked');
      expect(renamePayload.matchedPaths).toEqual(['AGENTS.md']);

      const badRefResult = runCli({
        args: ['--base', 'nonexistent-ref', '--head', 'HEAD', '--json'],
        cwd: tempDir,
      });
      expect(badRefResult.status).toBe(1);
      expect((JSON.parse(badRefResult.stdout) as JsonOutput).status).toBe(
        'error',
      );
    } finally {
      fs.rmSync(tempDir, { force: true, recursive: true });
    }
  });
});
