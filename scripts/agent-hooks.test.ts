import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { describe, expect, it } from 'vitest';

import {
  evaluatePostToolUse,
  evaluatePreToolUse,
  evaluateStop,
  resolveRepoRelativePath,
} from './agent-hooks.mts';
import { writeVerifyLastPass } from './verify.mts';

const scriptPath = path.resolve(import.meta.dirname, 'agent-hooks.mts');
const workspaceRoot = path.resolve(import.meta.dirname, '..');

describe('agent-hooks', () => {
  it('resolves repo-relative paths and ignores paths outside workspace', () => {
    expect(
      resolveRepoRelativePath(
        path.join(workspaceRoot, 'src/components/ui/button.tsx'),
        workspaceRoot,
      ),
    ).toBe('src/components/ui/button.tsx');
    expect(resolveRepoRelativePath('src/routes/index.tsx', workspaceRoot)).toBe(
      'src/routes/index.tsx',
    );
    expect(
      resolveRepoRelativePath('/tmp/outside-workspace/note.md', workspaceRoot),
    ).toBeNull();
  });

  it('denies manual edits to CLI-owned and generated directories', () => {
    const deniedPaths = [
      'src/components/ui/button.tsx',
      'src/routeTree.gen.ts',
      'src/paraglide/messages.js',
      'convex/_generated/api.d.ts',
    ];

    for (const relPath of deniedPaths) {
      const result = evaluatePreToolUse({
        toolCall: {
          args: { Path: path.join(workspaceRoot, relPath) },
          name: 'edit_file',
        },
        workspacePaths: [workspaceRoot],
      });
      expect(result.decision).toBe('deny');
      expect(result.reason).toBeTruthy();
    }
  });

  it('prompts for confirmation on protected governance/harness paths and allows normal app files', () => {
    const protectedResult = evaluatePreToolUse({
      toolCall: {
        args: { TargetFile: path.join(workspaceRoot, 'vitest.config.mts') },
        name: 'write_to_file',
      },
      workspacePaths: [workspaceRoot],
    });
    expect(protectedResult.decision).toBe('ask');
    expect(protectedResult.reason).toContain('allow-protected-paths');

    const normalResult = evaluatePreToolUse({
      toolCall: {
        args: { Path: path.join(workspaceRoot, 'src/routes/index.tsx') },
        name: 'edit_file',
      },
      workspacePaths: [workspaceRoot],
    });
    expect(normalResult).toEqual({ decision: 'allow' });

    const artifactResult = evaluatePreToolUse({
      toolCall: {
        args: { Path: '/tmp/artifacts/plan.md' },
        name: 'write_file',
      },
      workspacePaths: [workspaceRoot],
    });
    expect(artifactResult).toEqual({ decision: 'allow' });
  });

  it('blocks git hook bypasses and prompts on risky production/git commands', () => {
    expect(
      evaluatePreToolUse({
        toolCall: {
          args: { CommandLine: 'git commit --no-verify -m "skip hooks"' },
          name: 'run_command',
        },
      }).decision,
    ).toBe('deny');

    expect(
      evaluatePreToolUse({
        toolCall: {
          args: { CommandLine: 'HUSKY=0 git commit -m "skip hooks"' },
          name: 'run_command',
        },
      }).decision,
    ).toBe('deny');

    expect(
      evaluatePreToolUse({
        toolCall: {
          args: { CommandLine: 'npx convex deploy' },
          name: 'run_command',
        },
      }).decision,
    ).toBe('ask');

    expect(
      evaluatePreToolUse({
        toolCall: {
          args: { CommandLine: 'npx convex deploy --preview-create pr-42' },
          name: 'run_command',
        },
      }),
    ).toEqual({ decision: 'allow' });

    expect(
      evaluatePreToolUse({
        toolCall: {
          args: { CommandLine: 'git push --force origin main' },
          name: 'run_command',
        },
      }).decision,
    ).toBe('ask');

    expect(
      evaluatePreToolUse({
        toolCall: {
          args: { CommandLine: 'npm run verify' },
          name: 'run_command',
        },
      }),
    ).toEqual({ decision: 'allow' });
  });

  it('tracks edits per conversation and gates Stop against verified pass stamps', () => {
    const artifactDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'upright-hook-state-'),
    );
    const tempWorkspace = fs.mkdtempSync(
      path.join(os.tmpdir(), 'upright-hook-workspace-'),
    );
    const conversationId = 'conv-123';

    try {
      expect(
        evaluateStop({
          artifactDirectoryPath: artifactDir,
          continuationActive: false,
          conversationId,
          fullyIdle: true,
          terminationReason: 'NO_TOOL_CALL',
          workspacePaths: [tempWorkspace],
        }),
      ).toEqual({ decision: 'stop' });

      expect(
        evaluatePostToolUse(
          {
            artifactDirectoryPath: artifactDir,
            conversationId,
            toolCall: {
              args: {
                Path: path.join(tempWorkspace, 'src/routes/index.tsx'),
              },
              name: 'edit_file',
            },
            workspacePaths: [tempWorkspace],
          },
          1000,
        ),
      ).toEqual({});

      const blockedStop = evaluateStop({
        artifactDirectoryPath: artifactDir,
        continuationActive: false,
        conversationId,
        fullyIdle: true,
        terminationReason: 'NO_TOOL_CALL',
        workspacePaths: [tempWorkspace],
      });
      expect(blockedStop.decision).toBe('continue');
      expect(blockedStop.reason).toContain('src/routes/index.tsx');

      expect(
        evaluateStop({
          artifactDirectoryPath: artifactDir,
          continuationActive: true,
          conversationId,
          fullyIdle: true,
          terminationReason: 'NO_TOOL_CALL',
          workspacePaths: [tempWorkspace],
        }),
      ).toEqual({ decision: 'stop' });

      expect(
        evaluatePostToolUse(
          {
            artifactDirectoryPath: artifactDir,
            conversationId,
            toolCall: {
              args: { CommandLine: 'npm run verify' },
              name: 'run_command',
            },
            workspacePaths: [tempWorkspace],
          },
          1500,
        ),
      ).toEqual({});

      expect(
        evaluateStop({
          artifactDirectoryPath: artifactDir,
          continuationActive: false,
          conversationId,
          fullyIdle: true,
          terminationReason: 'NO_TOOL_CALL',
          workspacePaths: [tempWorkspace],
        }).decision,
      ).toBe('continue');

      writeVerifyLastPass(tempWorkspace, {
        fast: true,
        finishedAt: 1800,
        startedAt: 900,
      });

      expect(
        evaluateStop({
          artifactDirectoryPath: artifactDir,
          continuationActive: false,
          conversationId,
          fullyIdle: true,
          terminationReason: 'NO_TOOL_CALL',
          workspacePaths: [tempWorkspace],
        }).decision,
      ).toBe('continue');

      writeVerifyLastPass(tempWorkspace, {
        fast: true,
        finishedAt: 2400,
        startedAt: 2000,
      });

      expect(
        evaluateStop({
          artifactDirectoryPath: artifactDir,
          continuationActive: false,
          conversationId,
          fullyIdle: true,
          terminationReason: 'NO_TOOL_CALL',
          workspacePaths: [tempWorkspace],
        }),
      ).toEqual({ decision: 'stop' });
    } finally {
      fs.rmSync(artifactDir, { force: true, recursive: true });
      fs.rmSync(tempWorkspace, { force: true, recursive: true });
    }
  });

  it('runs end-to-end via CLI stdin/stdout JSON contract', () => {
    const preResult = spawnSync(
      process.execPath,
      [scriptPath, 'pre-tool-use'],
      {
        cwd: path.join(workspaceRoot, '.agents'),
        encoding: 'utf8',
        input: JSON.stringify({
          toolCall: {
            args: {
              Path: path.join(workspaceRoot, 'src/components/ui/card.tsx'),
            },
            name: 'edit_file',
          },
          workspacePaths: [workspaceRoot],
        }),
      },
    );
    expect(preResult.status).toBe(0);
    const parsed = JSON.parse(preResult.stdout) as {
      decision: string;
      reason?: string;
    };
    expect(parsed.decision).toBe('deny');
    expect(parsed.reason).toContain('shadcn@latest add');
  });
});
