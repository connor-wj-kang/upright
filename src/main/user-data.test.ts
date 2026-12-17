import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  configureUserDataDir,
  hasExplicitUserDataDirArg,
  resolveUserDataDir,
  UPRIGHT_USER_DATA_DIR_ENV,
} from './user-data';

const createdTempDirs: string[] = [];

const makeTempDir = (): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'upright-user-data-test-'));
  createdTempDirs.push(dir);
  return dir;
};

afterEach(() => {
  while (createdTempDirs.length > 0) {
    const dir = createdTempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { force: true, recursive: true });
    }
  }
});

describe('hasExplicitUserDataDirArg', () => {
  it('detects --user-data-dir=<path> and --user-data-dir <path>', () => {
    expect(
      hasExplicitUserDataDirArg([
        'electron',
        '.',
        '--user-data-dir=/tmp/upright-e2e',
      ]),
    ).toBe(true);
    expect(
      hasExplicitUserDataDirArg([
        'electron',
        '.',
        '--user-data-dir',
        '/tmp/upright-e2e',
      ]),
    ).toBe(true);
  });

  it('ignores empty values, dangling flags, and args after --', () => {
    expect(hasExplicitUserDataDirArg(['electron', '.'])).toBe(false);
    expect(
      hasExplicitUserDataDirArg(['electron', '.', '--user-data-dir=']),
    ).toBe(false);
    expect(
      hasExplicitUserDataDirArg(['electron', '.', '--user-data-dir=   ']),
    ).toBe(false);
    expect(
      hasExplicitUserDataDirArg(['electron', '.', '--user-data-dir']),
    ).toBe(false);
    expect(
      hasExplicitUserDataDirArg([
        'electron',
        '.',
        '--user-data-dir',
        '--no-sandbox',
      ]),
    ).toBe(false);
    expect(
      hasExplicitUserDataDirArg([
        'electron',
        '.',
        '--',
        '--user-data-dir=/tmp/ignored',
      ]),
    ).toBe(false);
  });
});

describe('configureUserDataDir', () => {
  it('does nothing when UPRIGHT_USER_DATA_DIR is unset or blank', () => {
    const tempRoot = makeTempDir();
    const setPath = vi.fn();
    const mockApp = { isPackaged: false, setPath };

    expect(
      configureUserDataDir(mockApp, {
        argv: ['electron', '.'],
        cwd: tempRoot,
        env: {},
      }),
    ).toBeUndefined();

    expect(
      configureUserDataDir(mockApp, {
        argv: ['electron', '.'],
        cwd: tempRoot,
        env: { [UPRIGHT_USER_DATA_DIR_ENV]: '   ' },
      }),
    ).toBeUndefined();

    expect(setPath).not.toHaveBeenCalled();
  });

  it('resolves UPRIGHT_USER_DATA_DIR, ensures the directory exists, and configures app userData', () => {
    const tempRoot = makeTempDir();
    const targetDir = path.join(tempRoot, 'nested', 'profile');
    const setPath = vi.fn();
    const mockApp = { isPackaged: false, setPath };

    const configured = configureUserDataDir(mockApp, {
      argv: ['electron', '.'],
      cwd: tempRoot,
      env: { [UPRIGHT_USER_DATA_DIR_ENV]: `  ${targetDir}  ` },
    });

    expect(configured).toBe(targetDir);
    expect(fs.existsSync(targetDir)).toBe(true);
    expect(fs.statSync(targetDir).isDirectory()).toBe(true);
    expect(setPath).toHaveBeenCalledTimes(1);
    expect(setPath).toHaveBeenCalledWith('userData', targetDir);
  });

  it('resolves relative UPRIGHT_USER_DATA_DIR paths against cwd', () => {
    const tempRoot = makeTempDir();
    const expectedDir = path.join(tempRoot, 'isolated-profile');
    const setPath = vi.fn();
    const mockApp = { isPackaged: false, setPath };

    const configured = configureUserDataDir(mockApp, {
      argv: ['electron', '.'],
      cwd: tempRoot,
      env: { [UPRIGHT_USER_DATA_DIR_ENV]: './isolated-profile' },
    });

    expect(configured).toBe(expectedDir);
    expect(fs.existsSync(expectedDir)).toBe(true);
    expect(setPath).toHaveBeenCalledWith('userData', expectedDir);
  });

  it('gives explicit --user-data-dir CLI arguments precedence over UPRIGHT_USER_DATA_DIR', () => {
    const tempRoot = makeTempDir();
    const envTargetDir = path.join(tempRoot, 'should-not-be-created');
    const setPath = vi.fn();
    const mockApp = { isPackaged: false, setPath };

    const configuredEquals = configureUserDataDir(mockApp, {
      argv: ['electron', '.', '--user-data-dir=/tmp/e2e-profile'],
      cwd: tempRoot,
      env: { [UPRIGHT_USER_DATA_DIR_ENV]: envTargetDir },
    });

    const configuredSeparate = configureUserDataDir(mockApp, {
      argv: ['electron', '.', '--user-data-dir', '/tmp/e2e-profile'],
      cwd: tempRoot,
      env: { [UPRIGHT_USER_DATA_DIR_ENV]: envTargetDir },
    });

    expect(configuredEquals).toBeUndefined();
    expect(configuredSeparate).toBeUndefined();
    expect(fs.existsSync(envTargetDir)).toBe(false);
    expect(setPath).not.toHaveBeenCalled();
  });

  it('loads UPRIGHT_USER_DATA_DIR from .env.local in unpacked non-test mode', () => {
    const tempRoot = makeTempDir();
    const firstDir = path.join(tempRoot, 'first');
    const quotedDir = path.join(tempRoot, 'profile with spaces');
    const singleQuotedDir = path.join(tempRoot, 'single-quoted');
    const commentDir = path.join(tempRoot, 'with-comment');

    fs.writeFileSync(
      path.join(tempRoot, '.env.local'),
      [
        '# comment line',
        '',
        'VITE_CONVEX_URL=http://127.0.0.1:3210',
        `UPRIGHT_USER_DATA_DIR=${firstDir}`,
        `export UPRIGHT_USER_DATA_DIR="${quotedDir}"`,
      ].join('\n'),
      'utf8',
    );

    const setPath = vi.fn();
    const configured = configureUserDataDir(
      { isPackaged: false, setPath },
      { argv: ['electron', '.'], cwd: tempRoot, env: {} },
    );

    expect(configured).toBe(quotedDir);
    expect(fs.existsSync(quotedDir)).toBe(true);
    expect(setPath).toHaveBeenCalledWith('userData', quotedDir);

    fs.writeFileSync(
      path.join(tempRoot, '.env.local'),
      `UPRIGHT_USER_DATA_DIR='${singleQuotedDir}'\n`,
      'utf8',
    );
    expect(
      resolveUserDataDir(false, {
        argv: ['electron', '.'],
        cwd: tempRoot,
        env: {},
      }),
    ).toBe(singleQuotedDir);

    fs.writeFileSync(
      path.join(tempRoot, '.env.local'),
      `UPRIGHT_USER_DATA_DIR=${commentDir} # inline comment\n`,
      'utf8',
    );
    expect(
      resolveUserDataDir(false, {
        argv: ['electron', '.'],
        cwd: tempRoot,
        env: {},
      }),
    ).toBe(commentDir);

    fs.writeFileSync(
      path.join(tempRoot, '.env.local'),
      'UPRIGHT_USER_DATA_DIR=\n',
      'utf8',
    );
    expect(
      resolveUserDataDir(false, {
        argv: ['electron', '.'],
        cwd: tempRoot,
        env: {},
      }),
    ).toBeUndefined();
  });

  it('parses quoted .env.local values with inline comments, escapes, and fallback cases', () => {
    const tempRoot = makeTempDir();
    const envLocalPath = path.join(tempRoot, '.env.local');
    const doubleQuotedCommentDir = path.join(tempRoot, 'my profile #1');
    const singleQuotedCommentDir = path.join(tempRoot, 'single profile #2');
    const escapedDir = path.join(tempRoot, 'dir\\nested "quoted" profile');
    const uncPath = '\\\\server\\share\\my profile';

    fs.writeFileSync(
      envLocalPath,
      `UPRIGHT_USER_DATA_DIR="${doubleQuotedCommentDir}" # inline comment\n`,
      'utf8',
    );
    expect(
      resolveUserDataDir(false, {
        argv: ['electron', '.'],
        cwd: tempRoot,
        env: {},
      }),
    ).toBe(doubleQuotedCommentDir);

    fs.writeFileSync(
      envLocalPath,
      `UPRIGHT_USER_DATA_DIR='${singleQuotedCommentDir}' # inline comment\n`,
      'utf8',
    );
    expect(
      resolveUserDataDir(false, {
        argv: ['electron', '.'],
        cwd: tempRoot,
        env: {},
      }),
    ).toBe(singleQuotedCommentDir);

    fs.writeFileSync(
      envLocalPath,
      `UPRIGHT_USER_DATA_DIR=${JSON.stringify(escapedDir)} # json-escaped\n`,
      'utf8',
    );
    expect(
      resolveUserDataDir(false, {
        argv: ['electron', '.'],
        cwd: tempRoot,
        env: {},
      }),
    ).toBe(escapedDir);

    fs.writeFileSync(
      envLocalPath,
      `UPRIGHT_USER_DATA_DIR=${JSON.stringify(uncPath)} # unc path\n`,
      'utf8',
    );
    expect(
      resolveUserDataDir(false, {
        argv: ['electron', '.'],
        cwd: tempRoot,
        env: {},
      }),
    ).toBe(path.resolve(tempRoot, uncPath));

    fs.writeFileSync(
      envLocalPath,
      'UPRIGHT_USER_DATA_DIR="C:\\Users\\alice" # invalid json escape\n',
      'utf8',
    );
    expect(
      resolveUserDataDir(false, {
        argv: ['electron', '.'],
        cwd: tempRoot,
        env: {},
      }),
    ).toBe(path.resolve(tempRoot, 'C:\\Users\\alice'));

    fs.writeFileSync(
      envLocalPath,
      'UPRIGHT_USER_DATA_DIR="unclosed # comment\n',
      'utf8',
    );
    expect(
      resolveUserDataDir(false, {
        argv: ['electron', '.'],
        cwd: tempRoot,
        env: {},
      }),
    ).toBe(path.resolve(tempRoot, '"unclosed'));

    fs.writeFileSync(
      envLocalPath,
      'UPRIGHT_USER_DATA_DIR="quoted" extra\n',
      'utf8',
    );
    expect(
      resolveUserDataDir(false, {
        argv: ['electron', '.'],
        cwd: tempRoot,
        env: {},
      }),
    ).toBe(path.resolve(tempRoot, '"quoted" extra'));

    fs.writeFileSync(
      envLocalPath,
      "UPRIGHT_USER_DATA_DIR='unclosed # comment\n",
      'utf8',
    );
    expect(
      resolveUserDataDir(false, {
        argv: ['electron', '.'],
        cwd: tempRoot,
        env: {},
      }),
    ).toBe(path.resolve(tempRoot, "'unclosed"));

    fs.writeFileSync(
      envLocalPath,
      "UPRIGHT_USER_DATA_DIR='quoted' extra\n",
      'utf8',
    );
    expect(
      resolveUserDataDir(false, {
        argv: ['electron', '.'],
        cwd: tempRoot,
        env: {},
      }),
    ).toBe(path.resolve(tempRoot, "'quoted' extra"));
  });

  it('ignores .env.local when packaged, in NODE_ENV=test, or when env var is explicitly blank', () => {
    const tempRoot = makeTempDir();
    const envLocalDir = path.join(tempRoot, 'from-env-local');
    fs.writeFileSync(
      path.join(tempRoot, '.env.local'),
      `UPRIGHT_USER_DATA_DIR=${envLocalDir}\n`,
      'utf8',
    );

    expect(
      resolveUserDataDir(true, {
        argv: ['electron', '.'],
        cwd: tempRoot,
        env: {},
      }),
    ).toBeUndefined();

    expect(
      resolveUserDataDir(false, {
        argv: ['electron', '.'],
        cwd: tempRoot,
        env: { NODE_ENV: 'test' },
      }),
    ).toBeUndefined();

    expect(
      resolveUserDataDir(false, {
        argv: ['electron', '.'],
        cwd: tempRoot,
        env: { [UPRIGHT_USER_DATA_DIR_ENV]: '' },
      }),
    ).toBeUndefined();
  });

  it('uses process defaults when options are omitted', () => {
    const previousValue = process.env[UPRIGHT_USER_DATA_DIR_ENV];
    delete process.env[UPRIGHT_USER_DATA_DIR_ENV];
    try {
      const setPath = vi.fn();
      expect(
        configureUserDataDir({ isPackaged: true, setPath }),
      ).toBeUndefined();
      expect(setPath).not.toHaveBeenCalled();
    } finally {
      if (previousValue !== undefined) {
        process.env[UPRIGHT_USER_DATA_DIR_ENV] = previousValue;
      }
    }
  });
});
