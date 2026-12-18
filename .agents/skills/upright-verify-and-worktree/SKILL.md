---
name: upright-verify-and-worktree
description: >-
  Use this skill when bootstrapping a parallel git worktree for Upright
  (`npm run worktree:init`, `UPRIGHT_USER_DATA_DIR`), running the inner-loop
  verification suite (`npm run verify` / `verify:json`), capturing E2E and
  visual proof screenshots, or running packaged Electron ASAR/Fuses smoke tests.
---

# Upright Worktree Bootstrap & Verification Runbook

Follow this runbook to prepare an isolated git worktree and execute Upright's layered verification ladder from fast static/unit checks up to packaged Electron smoke tests.

## 1. Parallel Git Worktree Bootstrap

In a newly created git worktree:

1. Install locked dependencies if `node_modules/` is absent:
   ```bash
   npm ci
   ```
2. Bootstrap the worktree idempotently:
   ```bash
   npm run worktree:init
   ```
   Useful flags supported by `scripts/worktree-init.mts`:
   - `--json`: emit machine-readable `{ ok, worktreeRoot, envLocalStatus, userDataDir, convexUrl, steps }`.
   - `--convex-port <port>`: seed `VITE_CONVEX_URL` in `.env.local` for a dedicated local Convex port.
   - `--force`: overwrite an existing `.env.local` (by default an existing `.env.local` is preserved).
3. What `worktree:init` sets up:
   - Derives a deterministic per-worktree `UPRIGHT_USER_DATA_DIR` under the OS temp directory so concurrent `npm run start` sessions never collide on Electron `userData` or `electron-store` files and never dirty `git status`. (Explicit `--user-data-dir` CLI arguments such as Playwright's still take precedence.)
   - Seeds gitignored `.env.local` from `.env.example` when missing.
   - Runs offline `npm run i18n:compile` and `npm run routes:generate` so generated `src/paraglide/` and `src/routeTree.gen.ts` exist immediately.

## 2. Fast Inner-Loop Verification

- **Rapid cached inner-loop check (ESLint/Prettier/TypeScript caches + `vitest --changed`)**:
  ```bash
  npm run verify:fast
  npm run --silent verify:fast:json
  ```
- **Full parallel static + unit check (required pre-PR gate; includes `routes:check` and writes full failure logs to `.vite/verify-logs/`)**:
  ```bash
  npm run verify
  npm run --silent verify:json
  ```
- **Static checks only** (single Paraglide compile + `i18n:check`, `routes:check`, `eslint --max-warnings=0`, `prettier --check`, `tsc --noEmit`, `typecheck:convex`, `knip`, `depcruise src convex e2e`):
  ```bash
  npm run check:static
  ```
- **Targeted Vitest suites & coverage**:
  ```bash
  npm run test:convex                 # edge-runtime via convex-test
  npm run test:main                   # node main-process, preload, and scripts tests
  npm run test:renderer               # jsdom React / store tests
  npm run test:coverage               # enforces vitest.config.mts V8 thresholds
  ```

## 3. Electron E2E & Visual Proof

- **Full Electron E2E suite**:
  ```bash
  npm run test:e2e
  ```
  `e2e/fixtures.ts` launches Electron against an isolated temp `--user-data-dir`, blocks local `.env*`/`VITE_*`/`CONVEX_*` bleed (set `E2E_CONVEX_URL` explicitly to run the full-stack auth + tasks flow in `e2e/convex-auth-tasks.spec.ts`, which skips cleanly offline), fails on any renderer `pageerror` or `console.error`, and captures traces/screenshots on failure.
- **Deterministic visual proof screenshots & rendered accessibility**:
  ```bash
  npm run test:e2e:proof
  ```
  Runs `e2e/visual-proof.spec.ts` to verify zero horizontal overflow at the default 800x600 launch window size, capture `home-en-light.png`, `settings-en-dark.png`, `home-zh-cn-light.png`, and `settings-zh-cn-dark.png` at 1280x800 under `test-results/visual-proof/`, and assert zero critical or serious WCAG 2.0/2.1 A/AA violations via `@axe-core/playwright` on Home and Settings in both light and dark themes. Inspect these screenshots before finishing UI changes.

## 4. Packaged ASAR & Fuses Smoke Verification

Required whenever changing Electron main/preload code, `forge.config.mts`, Vite configs, or packaging dependencies:

```bash
npm run package && npm run test:e2e:smoke
```

`e2e/smoke-packaged.mts` locates the built binary in `out/`, verifies `app.asar` exists, launches with `--inspect=0` to prove `EnableNodeCliInspectArguments=false` suppresses the Node debugger, connects via CDP, confirms `window.electronAPI` IPC and initial UI render with zero runtime errors, and cleans up the child process and temp `userDataDir`.

## 5. Pre-Commit Hygiene

- Never commit `.env.local`, `test-results/`, `playwright-report/`, `coverage/`, or `out/`.
- Use Conventional Commits (enforced by `.husky/commit-msg` + `commitlint.config.mts`); `.husky/pre-commit` runs `lint-staged`.
