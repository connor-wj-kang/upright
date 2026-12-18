import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  isProtectedPath,
  normalizeRepoPath,
  PROTECTED_PATHS_LABEL,
} from './check-protected-paths.mts';

export type PostToolUseOutput = {
  overwriteResult?: string;
};

export type PreToolUseOutput = {
  decision: 'allow' | 'ask' | 'deny';
  reason?: string;
};

export type StopOutput = {
  decision: 'continue' | 'stop';
  reason?: string;
};

type ConversationVerifyState = {
  lastEditAt: number;
  lastEditedPath: string;
  lastVerifyPassedAt: number;
};

type HookPayload = {
  artifactDirectoryPath?: string;
  continuationActive?: boolean;
  conversationId?: string;
  cwd?: string;
  error?: string;
  fullyIdle?: boolean;
  terminationReason?: string;
  toolCall?: {
    args?: Record<string, unknown>;
    id?: string;
    name?: string;
  };
  workspacePaths?: string[];
};

type VerifyStateFile = Record<string, ConversationVerifyState>;

const defaultRepoRoot = path.resolve(import.meta.dirname, '..');

const FILE_WRITE_TOOLS = new Set([
  'edit_file',
  'multi_replace_file_content',
  'replace_file_content',
  'write_file',
  'write_to_file',
]);

const FORBIDDEN_MANUAL_EDIT_RULES: readonly {
  match: (normalizedPath: string) => boolean;
  reason: string;
}[] = [
  {
    match: (p) =>
      p === 'src/components/ui' || p.startsWith('src/components/ui/'),
    reason:
      'Do not manually edit src/components/ui/. Add or update shadcn/ui primitives exclusively via: npx shadcn@latest add <component>.',
  },
  {
    match: (p) => p === 'src/routeTree.gen.ts',
    reason:
      'Do not manually edit generated src/routeTree.gen.ts. Regenerate it via: npm run routes:generate.',
  },
  {
    match: (p) => p === 'src/paraglide' || p.startsWith('src/paraglide/'),
    reason:
      'Do not manually edit generated src/paraglide/. Edit messages/{en,zh-CN}.json and run: npm run i18n:compile.',
  },
  {
    match: (p) =>
      p === 'convex/_generated' || p.startsWith('convex/_generated/'),
    reason:
      'Do not manually edit generated convex/_generated/. Regenerate via Convex CLI (npx convex dev or npx convex codegen).',
  },
];

const GIT_NO_VERIFY_PATTERN =
  /\bgit\s+(?:commit|push|merge|cherry-pick)\b[^;&|\n]*\s--no-verify(?:\s|$)/u;
const HUSKY_DISABLE_PATTERN = /(?:^|[\s;&|()])HUSKY\s*=\s*0(?:\s|$)/u;
const PROD_CONVEX_DEPLOY_PATTERN =
  /\b(?:npm\s+run\s+convex:deploy|(?:npx\s+)?convex\s+deploy\b)/u;
const DESTRUCTIVE_GIT_PATTERN =
  /\bgit\s+push\b[^;&|\n]*(?:\s--force(?:-with-lease)?\b|\s-f(?:\s|$))|\bgit\s+reset\s+--hard\b/u;
const VERIFY_COMMAND_PATTERN =
  /\bnpm\s+run\s+(?:--silent\s+)?(?:verify(?::json|:fast|:fast:json)?|check:static)\b|\bnode\s+scripts\/verify\.mts\b/u;

const VERIFY_TRACKED_PATH_PATTERN =
  /^(?:src|convex|e2e|scripts|messages)\/|^(?:[^/]+\.(?:[cm]?ts|[cm]?js|json))$/u;

const resolveWorkspaceRoot = (payload: HookPayload): string => {
  const firstWorkspace = payload.workspacePaths?.[0];
  if (typeof firstWorkspace === 'string' && firstWorkspace.trim().length > 0) {
    return path.resolve(firstWorkspace);
  }
  if (typeof payload.cwd === 'string' && payload.cwd.trim().length > 0) {
    return path.resolve(payload.cwd);
  }
  return defaultRepoRoot;
};

const extractTargetFilePath = (
  args: Record<string, unknown> | undefined,
): null | string => {
  if (!args) {
    return null;
  }
  for (const key of ['Path', 'TargetFile', 'path', 'targetFile']) {
    const value = args[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
  }
  return null;
};

const extractCommandLine = (
  args: Record<string, unknown> | undefined,
): null | string => {
  if (!args) {
    return null;
  }
  for (const key of ['CommandLine', 'commandLine', 'command']) {
    const value = args[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
  }
  return null;
};

export const resolveRepoRelativePath = (
  targetPath: string,
  workspaceRoot: string,
): null | string => {
  const absoluteTarget = path.isAbsolute(targetPath)
    ? path.resolve(targetPath)
    : path.resolve(workspaceRoot, targetPath);
  const relative = path.relative(workspaceRoot, absoluteTarget);
  if (
    relative.length === 0 ||
    relative.startsWith('..') ||
    path.isAbsolute(relative)
  ) {
    return null;
  }
  return normalizeRepoPath(relative);
};

const getStateFilePath = (payload: HookPayload): null | string => {
  const artifactDir = payload.artifactDirectoryPath?.trim();
  if (!artifactDir) {
    return null;
  }
  return path.join(artifactDir, 'scratch', '.upright-verify-state.json');
};

const readVerifyState = (statePath: string): VerifyStateFile => {
  try {
    const raw = fs.readFileSync(statePath, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as VerifyStateFile;
    }
  } catch {
    return {};
  }
  return {};
};

const writeVerifyState = (statePath: string, state: VerifyStateFile): void => {
  try {
    fs.mkdirSync(path.dirname(statePath), { recursive: true });
    fs.writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  } catch {
    return;
  }
};

export const evaluatePreToolUse = (payload: HookPayload): PreToolUseOutput => {
  const toolName = payload.toolCall?.name ?? '';
  const args = payload.toolCall?.args;

  if (FILE_WRITE_TOOLS.has(toolName)) {
    const targetFile = extractTargetFilePath(args);
    if (!targetFile) {
      return { decision: 'allow' };
    }

    const repoRelative = resolveRepoRelativePath(
      targetFile,
      resolveWorkspaceRoot(payload),
    );
    if (!repoRelative) {
      return { decision: 'allow' };
    }

    for (const rule of FORBIDDEN_MANUAL_EDIT_RULES) {
      if (rule.match(repoRelative)) {
        return {
          decision: 'deny',
          reason: rule.reason,
        };
      }
    }

    if (isProtectedPath(repoRelative)) {
      return {
        decision: 'ask',
        reason: `Editing protected governance/harness path "${repoRelative}" requires explicit user approval and the "${PROTECTED_PATHS_LABEL}" PR label.`,
      };
    }

    return { decision: 'allow' };
  }

  if (toolName === 'run_command') {
    const commandLine = extractCommandLine(args);
    if (!commandLine) {
      return { decision: 'allow' };
    }

    if (
      GIT_NO_VERIFY_PATTERN.test(commandLine) ||
      HUSKY_DISABLE_PATTERN.test(commandLine)
    ) {
      return {
        decision: 'deny',
        reason:
          'Bypassing git hooks (--no-verify / HUSKY=0) is disallowed. Fix the underlying lint or commitlint issue instead.',
      };
    }

    if (
      PROD_CONVEX_DEPLOY_PATTERN.test(commandLine) &&
      !/--preview-create\b/u.test(commandLine) &&
      !/(?:\s|^)(?:-h|--help)(?:\s|$)/u.test(commandLine)
    ) {
      return {
        decision: 'ask',
        reason:
          'Deploying directly to Convex production requires explicit confirmation. Verify the target deployment first per convex-deploy-guard.',
      };
    }

    if (DESTRUCTIVE_GIT_PATTERN.test(commandLine)) {
      return {
        decision: 'ask',
        reason:
          'Destructive git operation (force push or hard reset) requires explicit user confirmation.',
      };
    }
  }

  return { decision: 'allow' };
};

export const evaluatePostToolUse = (
  payload: HookPayload,
  now: number = Date.now(),
): PostToolUseOutput => {
  if (payload.error && payload.error.trim().length > 0) {
    return {};
  }

  const toolName = payload.toolCall?.name ?? '';
  const args = payload.toolCall?.args;
  const conversationId = payload.conversationId?.trim();
  const statePath = getStateFilePath(payload);
  const workspaceRoot = resolveWorkspaceRoot(payload);

  if (FILE_WRITE_TOOLS.has(toolName)) {
    const targetFile = extractTargetFilePath(args);
    if (!targetFile) {
      return {};
    }

    const repoRelative = resolveRepoRelativePath(targetFile, workspaceRoot);
    if (!repoRelative) {
      return {};
    }

    if (
      conversationId &&
      statePath &&
      VERIFY_TRACKED_PATH_PATTERN.test(repoRelative)
    ) {
      const state = readVerifyState(statePath);
      const current = state[conversationId] ?? {
        lastEditAt: 0,
        lastEditedPath: repoRelative,
        lastVerifyPassedAt: 0,
      };
      state[conversationId] = {
        ...current,
        lastEditAt: now,
        lastEditedPath: repoRelative,
      };
      writeVerifyState(statePath, state);
    }

    if (/^messages\/[^/]+\.json$/u.test(repoRelative)) {
      const i18nScript = path.join(workspaceRoot, 'scripts', 'check-i18n.mts');
      if (fs.existsSync(i18nScript)) {
        const check = spawnSync(process.execPath, [i18nScript], {
          cwd: workspaceRoot,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        if (check.status !== 0) {
          const details = [check.stdout, check.stderr]
            .map((part) => (part ?? '').trim())
            .filter(Boolean)
            .join('\n');
          return {
            overwriteResult: `Updated ${repoRelative}, but i18n parity check failed:\n${details}`,
          };
        }
      }
    }

    return {};
  }

  if (toolName === 'run_command' && conversationId && statePath) {
    const commandLine = extractCommandLine(args);
    if (commandLine && VERIFY_COMMAND_PATTERN.test(commandLine)) {
      const state = readVerifyState(statePath);
      const current = state[conversationId] ?? {
        lastEditAt: 0,
        lastEditedPath: '',
        lastVerifyPassedAt: 0,
      };
      state[conversationId] = {
        ...current,
        lastVerifyPassedAt: now,
      };
      writeVerifyState(statePath, state);
    }
  }

  return {};
};

export const evaluateStop = (payload: HookPayload): StopOutput => {
  if (
    payload.terminationReason !== 'NO_TOOL_CALL' ||
    payload.fullyIdle === false ||
    payload.continuationActive === true
  ) {
    return { decision: 'stop' };
  }

  const conversationId = payload.conversationId?.trim();
  const statePath = getStateFilePath(payload);
  if (!conversationId || !statePath) {
    return { decision: 'stop' };
  }

  const state = readVerifyState(statePath);
  const entry = state[conversationId];
  if (!entry || entry.lastEditAt <= 0) {
    return { decision: 'stop' };
  }

  if (entry.lastVerifyPassedAt >= entry.lastEditAt) {
    return { decision: 'stop' };
  }

  return {
    decision: 'continue',
    reason: `Tracked files (latest: ${entry.lastEditedPath}) were modified without a subsequent passing verification run. Run "npm run verify" (or "npm run verify:fast" during iteration) before finishing.`,
  };
};

const readStdinPayload = (): HookPayload => {
  const raw = fs.readFileSync(0, 'utf8').trim();
  if (raw.length === 0) {
    return {};
  }
  const parsed: unknown = JSON.parse(raw);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    return parsed;
  }
  return {};
};

const runCli = (argv: readonly string[] = process.argv.slice(2)): number => {
  const event = argv[0];
  let payload: HookPayload;
  try {
    payload = readStdinPayload();
  } catch {
    payload = {};
  }

  if (event === 'pre-tool-use') {
    console.log(JSON.stringify(evaluatePreToolUse(payload)));
    return 0;
  }
  if (event === 'post-tool-use') {
    console.log(JSON.stringify(evaluatePostToolUse(payload)));
    return 0;
  }
  if (event === 'stop') {
    console.log(JSON.stringify(evaluateStop(payload)));
    return 0;
  }

  console.log(JSON.stringify({}));
  return 0;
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
