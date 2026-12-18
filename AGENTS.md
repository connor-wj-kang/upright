# AGENTS.md

Instructions for AI coding agents working in this repository.

## UI & shadcn/ui Rules (Strict)

- **Use shadcn/ui (`base-luma` preset) exclusively for UI.** Stick to the default Luma design tokens, variants, spacing, and typography defined in `src/index.css` and `components.json`.
- **Use default shadcn/ui components — do not build custom UI.** Compose screens from official shadcn/ui primitives (Base UI + Lucide icons) and standard Tailwind layout utilities (flex/grid/gap/padding) without overriding component styles or writing custom CSS themes.
- **Prefer shadcn/ui components over native browser HTML UI tags.** Do not use raw HTML controls or UI elements (`<input>`, `<button>`, `<select>`, `<textarea>`, `<label>`, `<hr>`, `<table>`, `<dialog>`, etc.) whenever an official shadcn/ui equivalent exists (`Input`, `Button`, `Select`, `Textarea`, `Label`/`FieldLabel`, `Separator`, `Table`, `Dialog`, etc.). For forms with `@tanstack/react-form`, compose `<form>` directly with `FieldGroup`, `Field`, `FieldLabel`, `FieldDescription`, `FieldError`, and shadcn/ui controls per the official shadcn/ui TanStack Form pattern.
- **If a UI component is missing, add it with the shadcn CLI:**
  ```bash
  npx shadcn@latest add <component>
  ```
- **Do NOT touch `src/components/ui/`.** Files in `src/components/ui/` are owned and managed strictly by the `shadcn` CLI. Do not manually edit, refactor, reformat, or hand-write files in `src/components/ui/`. This directory is intentionally ignored by ESLint (`eslint.config.mts`) and Prettier (`.prettierignore`).

## UI/UX Design Workflow (Skills)

When designing, building, or redesigning UI/UX in this repository, follow this two-stage skill workflow:

1. **Design first with `ui-taste`** (`.agents/skills/ui-taste/SKILL.md`): Use the `ui-taste` skill first to establish layout direction, user flows, anti-slop craft, and the initial UI/UX design.
2. **Refine afterward with `refactoring-ui`** (`.agents/skills/refactoring-ui/SKILL.md`): Use the `refactoring-ui` skill afterward to audit and refine visual hierarchy, spacing rhythm, typography, contrast, depth, and layout composition.

Apply both skills within the strict `shadcn/ui` (`base-luma`) rules above — do not introduce custom CSS themes, override component internals, or edit `src/components/ui/`.

## Convex Backend Workflow (Skills & MCP)

When designing, writing, auditing, or debugging Convex backend code in `convex/`:

1. **Check version-matched docs and `convex-expert` first**: Read `node_modules/convex/docs/what-to-use-when.md` (and the relevant guide in `node_modules/convex/docs/`) together with `.agents/skills/convex-expert/SKILL.md` before writing `convex/` code. Use `.agents/skills/convex/SKILL.md` to route to specialized `convex-*` skills (e.g., `convex-design`, `convex-auth`, `convex-crons`, `convex-migrate`, `convex-test`, `convex-suggest`).
2. **Audit and verify before shipping**: Use `convex-reviewer` and `convex-authz` for security, validator, index, and performance checks, and `convex-verify` / `convex-test` to validate behavior.
3. **Inspect live deployments via Convex MCP**: Use the checked-in Convex MCP server config (`.agents/mcp_config.json` for Antigravity, `.mcp.json` for compatible harnesses — running local `npx --no-install convex mcp start`) to inspect dev deployments (`status`, `tables`, `functionSpec`, `data`, `logs`, `insights`, `runOneoffQuery`) rather than guessing schemas or runtime behavior.
4. **Keep Convex AI files current**: Refresh managed docs pointers and `.agents/skills/convex*` skills with `npx convex ai-files update` (configured in `convex.json`). `@convex-dev/eslint-plugin` and `npm run typecheck` enforce idiomatic Convex patterns and types.

## Tech Stack & Architecture

- **Desktop / Build**: Electron + Electron Forge + Vite 8 (`vite.main.config.mts`, `vite.preload.config.mts`, `vite.renderer.config.mts`), path aliases `@/*` -> `src/*` and `@convex/*` -> `convex/*`.
- **UI**: React 19, Tailwind CSS v4, shadcn/ui (`base-luma` / `@base-ui/react`, `lucide-react`, `@fontsource-variable/inter`).
- **Routing**: `@tanstack/react-router` with file-based routes in `src/routes/` and `createHashHistory()` for Electron compatibility. Do not manually edit generated `src/routeTree.gen.ts`.
- **i18n**: Paraglide JS (`@inlang/paraglide-js`, `@inlang/paraglide-js-react`) configured in `project.inlang/` with catalogs in `messages/{en,zh-CN}.json`, `LocaleProvider`/`useLocale` in `src/components/locale-provider.tsx` & `src/hooks/use-locale.ts`, and `paraglideVitePlugin` in `vite.renderer.config.mts` & `vitest.config.mts`. Do not manually edit generated `src/paraglide/`.
- **State**: `zustand` (`src/stores/`).
- **Forms & Validation**: `@tanstack/react-form` + `zod` (share schemas in `src/shared/`).
- **Backend & Auth**: Convex (`convex/`) + Convex Auth v2 (`@convex-dev/auth` with `auth`, `authPassword`, and `authUsername` components) wired via `ConvexAuthProvider` in `src/components/convex-client-provider.tsx`. Do not manually edit generated `convex/_generated/`.
- **Persistence**: `electron-store` in the main process (`src/main/`), exposed to the renderer only via typed `contextBridge` IPC in `src/preload.ts` and `src/shared/ipc.ts`.
- **Testing**: Vitest (`vitest.config.mts` with `convex` in `edge-runtime` via `convex-test`, `main` in `node` for `src/main/`, `src/preload`, and `scripts/`, and `renderer` in `jsdom` via Testing Library) and Playwright (`playwright.config.mts`, `e2e/`) launching Electron with isolated `userDataDir` fixtures.
- **Static Analysis**: Knip (`knip.config.ts`) for dead code/unused dependencies/exports, and Dependency Cruiser (`.dependency-cruiser.mts`) for circular dependency detection and Electron/Convex/renderer architecture boundary enforcement.
- **Git Hooks & CI/CD**: Commitlint (`commitlint.config.mts`, Conventional Commits), Husky (`.husky/pre-commit` running `lint-staged`, `.husky/commit-msg` running `commitlint`), and GitHub Actions in `.github/workflows/` (`ci.yml`, `protected-paths.yml`, `security.yml`, `post-merge-smoke.yml`, `preview-convex.yml`, `deploy-convex.yml`, `release-please.yml`, `release.yml`).
- **Protected-Paths Policy Gate**: Pull requests modifying governance, CI, dependencies, harness/static/test/build configs, `scripts/`, `src/main/security.ts`, `src/components/ui/`, or `convex/_generated/` are checked by `scripts/check-protected-paths.mts` (`npm run check:protected-paths`) in the standalone `.github/workflows/protected-paths.yml` workflow (`Protected Paths Policy` required check) and require explicit review plus the `allow-protected-paths` PR label to pass.
- **Agent Lifecycle Hooks**: `.agents/hooks.json` invokes `scripts/agent-hooks.mts` (`PreToolUse`, `PostToolUse`, `Stop`) to deny manual edits to CLI-owned/generated directories (`src/components/ui/`, `src/routeTree.gen.ts`, `src/paraglide/`, `convex/_generated/`), require confirmation on protected harness paths and high-risk commands, run immediate `i18n:check` parity feedback on `messages/*.json` edits, and remind agents to run `npm run verify` after code changes.
- **Post-Merge Smoke & Auto-Revert**: `.github/workflows/post-merge-smoke.yml` runs the packaged ASAR & Fuses smoke suite on pushes to `main` and opens a non-destructive revert PR (with revert-loop guards and a deduplicated `smoke-failure` fallback issue on revert conflict/loop) if the smoke check fails.

## Repo-Specific Skills & Parallel Worktrees

- **Repo-specific workflows** live under `.agents/skills/`:
  - `upright-ipc-channel` (`.agents/skills/upright-ipc-channel/SKILL.md`): adding/updating typed Electron IPC channels (`src/shared/ipc.ts` -> `src/main/` -> `src/preload.ts` -> `src/stores/`).
  - `upright-localized-route-form` (`.agents/skills/upright-localized-route-form/SKILL.md`): adding localized TanStack Router routes and shadcn/ui TanStack Forms with `en`/`zh-CN` parity.
  - `upright-verify-and-worktree` (`.agents/skills/upright-verify-and-worktree/SKILL.md`): worktree bootstrap, verification loop, visual proof, and packaged ASAR/Fuses smoke tests.
- **Parallel worktrees**: Run `npm run worktree:init` (after `npm ci`) in fresh git worktrees to seed `.env.local` with an isolated `UPRIGHT_USER_DATA_DIR`, compile Paraglide messages, and generate routes.

## Code Style & Checks

- Prefer `const` arrow functions and `const` arrow React components (enforced by ESLint).
- Prefer `type` over `interface` for TypeScript type definitions (enforced by ESLint; use `interface` only when required for declaration merging).
- Avoid code comments (enforced by `eslint-plugin-no-comments`); only `WHY` comments and tool/compiler directives (`/// <reference ...>`, `eslint`, `global`/`globals`, `@ts-*`, `prettier-ignore`, `@vite-ignore`, `@vitest-environment`, `v8 ignore`) are allowed.
- Prefer default exports for standalone React component modules (TanStack Router route files in `src/routes/` use named `export const Route`).
- Run checks before finishing changes:
  ```bash
  npm run worktree:init   # bootstrap fresh worktree (.env.local, isolated UPRIGHT_USER_DATA_DIR, i18n, routes)
  npm run verify:fast     # cached ESLint/Prettier/TypeScript + Vitest --changed for rapid inner-loop iterations (verify:fast:json)
  npm run verify          # full parallel static checks (incl. routes:check) + unit tests with failure logs in .vite/verify-logs/ (verify:json)
  npm run check:static    # i18n:compile, i18n:check, routes:check, lint, typecheck (app + convex), knip, depcruise
  npm run routes:check    # read-only check that src/routeTree.gen.ts matches src/routes/
  npm run routes:generate # regenerate src/routeTree.gen.ts after adding or renaming routes
  npm run test:e2e        # Playwright Electron end-to-end suite (use test:e2e:proof for visual proof PNGs)
  npm run test:e2e:smoke  # packaged ASAR + Fuses smoke test (run after `npm run package`)
  ```

<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

`node_modules/convex/docs/index.md` lists every page.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->
