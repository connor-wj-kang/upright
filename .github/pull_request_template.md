## Summary & Goal

<!-- Describe what changed, why it is needed, and link any related issue. -->

## Verification Checklist

- [ ] `npm run verify` passed (Paraglide compile + i18n parity, ESLint, Prettier, TypeScript app + Convex, Knip, Dependency Cruiser, and Vitest `convex` / `main` / `renderer` suites)
- [ ] `npm run test:e2e` passed (or `N/A` — explain below)
- [ ] `npm run package && npm run test:e2e:smoke` passed (required when changing Electron main/preload, packaging, Fuses, or Vite/Forge configs; otherwise `N/A`)
- [ ] `npm run test:coverage` passes repository coverage thresholds when adding or modifying runtime code

## Visual / Runtime Proof

<!-- For UI/renderer changes: run `npm run test:e2e:proof` (`test-results/visual-proof/`) or reference the CI `visual-proof` artifact confirming `en` + `zh-CN` and light + dark parity with zero horizontal overflow. For backend/tooling changes: note test or Convex MCP verification output, or `N/A`. -->

## Risk & Protected-Path Checklist

- [ ] No manual edits to generated or CLI-owned paths (`src/components/ui/`, `src/routeTree.gen.ts`, `src/paraglide/`, `convex/_generated/`)
- [ ] **Convex schema / auth** (`convex/schema.ts`, `convex/auth*.ts`): verified access-control checks, validators, indexes, and migration safety (or `N/A`)
- [ ] **Electron IPC / preload** (`src/shared/ipc.ts`, `src/preload.ts`, `src/main/`): main-process handler validates payloads with Zod, `contextBridge` surface stays minimal, and main-process unit tests cover invalid inputs (or `N/A`)
- [ ] **CI / packaging / dependencies / agent harness** (`.github/`, `package.json`, `forge.config.mts`, `tsconfig.json`, `eslint.config.mts`, `vitest.config.mts`, `.dependency-cruiser.mts`, `knip.config.ts`, `.husky/`, `scripts/`, `src/main/security.ts`, `.agents/`, `.mcp.json`): reviewed security, permissions, and rollback impact (or `N/A`)
