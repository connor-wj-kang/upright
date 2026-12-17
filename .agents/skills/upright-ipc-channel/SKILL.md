---
name: upright-ipc-channel
description: >-
  Use this skill when adding, modifying, or removing a typed Electron IPC
  channel in Upright across `src/shared/ipc.ts`, Zod schemas in `src/shared/`,
  main-process handlers in `src/main/`, `contextBridge` bindings in
  `src/preload.ts`, and Zustand consumers in `src/stores/`.
---

# Upright Typed Electron IPC Channel Workflow

Follow this end-to-end procedure whenever introducing or changing a renderer-to-main IPC contract so runtime validation, preload isolation, and Dependency Cruiser boundaries stay intact.

## Steps

1. **Define runtime-neutral schemas and IPC contracts in `src/shared/`**
   - Put Zod payload/result schemas, validation error constants, defaults, and inferred `type` aliases (never `interface`) in a shared module under `src/shared/` (see `src/shared/settings.ts`).
   - Add channel name constants (`as const`) and typed methods on `ElectronAPI` in `src/shared/ipc.ts`. Keep the `eslint-disable-next-line` directive solely on `declare global { interface Window ... }`.
   - Keep `src/shared/` runtime-neutral: never import `electron`, `electron-store`, React, Zustand, UI libraries, or Node.js core modules (enforced by Dependency Cruiser rules `shared-is-runtime-neutral` and `shared-not-to-node-core`).

2. **Register and validate the handler in `src/main/`**
   - Implement `ipcMain.handle(...)` in a cohesive module under `src/main/` (see `src/main/settings-store.ts`) and invoke its registration function inside `app.whenReady()` in `src/main.ts` before `createWindow()`.
   - Parse every untrusted renderer payload at the IPC boundary with `schema.parse(rawInput)` before mutating state or `electron-store`.
   - Validate persisted `electron-store` reads with `schema.safeParse(...)` and fall back safely to defaults on corrupted data.
   - Never import `src/preload.ts`, renderer modules, UI libraries, or Convex modules from `src/main*` (enforced by `main-not-to-renderer`).

3. **Expose the minimal typed method in `src/preload.ts`**
   - Add the method to `electronAPI: ElectronAPI` forwarding directly to `ipcRenderer.invoke(CHANNEL, ...)` and expose it via `contextBridge.exposeInMainWorld('electronAPI', electronAPI)`.
   - Never expose `ipcRenderer` directly or accept arbitrary channel names from the renderer.
   - Keep `src/preload.ts` limited to `electron` and `src/shared/` imports (enforced by `preload-only-shared-contracts`).

4. **Consume via `window.electronAPI` in `src/stores/`**
   - Call `window.electronAPI?.<method>(...)` from `src/stores/` (see `src/stores/use-app-store.ts`) and handle the fallback path when `window.electronAPI` is undefined (e.g., jsdom tests).
   - Never import `src/main*`, `src/preload.ts`, `electron`, `electron-store`, or Node core modules in renderer files (enforced by `renderer-not-to-main-or-electron` and `renderer-not-to-node-core`).
   - Keep `src/stores/` independent of `src/components/`, `src/hooks/`, and `src/routes/` (enforced by `stores-not-to-ui-or-hooks`).

5. **Write tests across all layers**
   - **Main-process handler tests (`src/main/*.test.ts`)**: Runs in Vitest's `main` project (`environment: 'node'`; see `src/main/settings-store.test.ts`). Mock `electron` and `electron-store` via `vi.hoisted(...)` and test:
     - handler registration and default/initial reads,
     - valid round-trip writes and side effects,
     - invalid payloads throwing `ZodError` without mutating persisted state,
     - corrupted persisted data falling back cleanly to defaults.
   - **Shared schema & store tests**: Add or update `src/shared/*.test.ts` and `src/stores/*.test.ts` (Vitest `renderer` project).

## Verification

1. Fast main-process test loop:
   ```bash
   npx vitest run --project main
   ```
2. Full static boundary check (ESLint, TypeScript, Knip, Dependency Cruiser) + all unit tests:
   ```bash
   npm run verify
   ```
3. Electron runtime & packaged preload/ASAR/Fuses verification when startup, preload, or persisted IPC behavior changes:
   ```bash
   npm run test:e2e
   npm run package && npm run test:e2e:smoke
   ```
