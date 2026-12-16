# AGENTS.md

Instructions for AI coding agents working in this repository.

## UI & shadcn/ui Rules (Strict)

- **Use shadcn/ui (`base-luma` preset) exclusively for UI.** Stick to the default Luma design tokens, variants, spacing, and typography defined in `src/index.css` and `components.json`.
- **Use default shadcn/ui components — do not build custom UI.** Compose screens from official shadcn/ui primitives (Base UI + Lucide icons) and standard Tailwind layout utilities (flex/grid/gap/padding) without overriding component styles or writing custom CSS themes.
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

## Tech Stack & Architecture

- **Desktop / Build**: Electron + Electron Forge + Vite 8 (`vite.main.config.mts`, `vite.preload.config.mts`, `vite.renderer.config.mts`), path aliases `@/*` -> `src/*` and `@convex/*` -> `convex/*`.
- **UI**: React 19, Tailwind CSS v4, shadcn/ui (`base-luma` / `@base-ui/react`, `lucide-react`, `@fontsource-variable/inter`).
- **Routing**: `@tanstack/react-router` with file-based routes in `src/routes/` and `createHashHistory()` for Electron compatibility. Do not manually edit generated `src/routeTree.gen.ts`.
- **State**: `zustand` (`src/stores/`).
- **Forms & Validation**: `@tanstack/react-form` + `zod` (share schemas in `src/shared/`).
- **Backend & Auth**: Convex (`convex/`) + Convex Auth v2 (`@convex-dev/auth` with `auth`, `authPassword`, and `authUsername` components) wired via `ConvexAuthProvider` in `src/components/convex-client-provider.tsx`. Do not manually edit generated `convex/_generated/`.
- **Persistence**: `electron-store` in the main process (`src/main/`), exposed to the renderer only via typed `contextBridge` IPC in `src/preload.ts` and `src/shared/ipc.ts`.

## Code Style & Checks

- Prefer `const` arrow functions and `const` arrow React components (enforced by ESLint).
- Prefer default exports for standalone React component modules (TanStack Router route files in `src/routes/` use named `export const Route`).
- Run checks before finishing changes:
  ```bash
  npm run lint
  npm run typecheck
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
