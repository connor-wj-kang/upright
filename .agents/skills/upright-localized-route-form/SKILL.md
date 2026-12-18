---
name: upright-localized-route-form
description: >-
  Use this skill when adding or updating a localized TanStack Router route or a
  shadcn/ui (`base-luma`) TanStack Form in Upright, covering the
  `ui-taste` -> `refactoring-ui` workflow, raw HTML UI control restrictions,
  Paraglide `en`/`zh-CN` message parity, route generation, and UI tests.
---

# Upright Localized Route & Form Workflow

Use this workflow when creating or modifying routes in `src/routes/` or forms/views in `src/components/` so UI composition, localization, routing, and accessibility pass all Upright guardrails.

## Steps

1. **Follow the two-stage UI design workflow within `shadcn/ui` (`base-luma`) rules**
   - Establish layout direction and user flows with `.agents/skills/ui-taste/SKILL.md`, then audit hierarchy, spacing, contrast, and alignment with `.agents/skills/refactoring-ui/SKILL.md`.
   - Compose screens strictly from `shadcn/ui` primitives in `src/components/ui/`, Lucide icons, and standard Tailwind layout utilities. Add missing primitives via `npx shadcn@latest add <component>`; never manually edit `src/components/ui/`.
   - Never render raw HTML UI controls (`<input>`, `<button>`, `<select>`, `<textarea>`, `<label>`, `<hr>`, `<table>`, `<dialog>`) or arbitrary Tailwind color classes (e.g. `bg-[#...]`, `text-[rgb(...)]`) in `src/**/*.{jsx,tsx}` — ESLint mechanically enforces both alongside `jsx-a11y-x` to preserve `base-luma` tokens.

2. **Add or update the TanStack Router route**
   - Create or edit files under `src/routes/` using `createFileRoute('/...')({ component: PageComponent })` with named `export const Route` (see `src/routes/settings.tsx` and `src/routes/index.tsx`).
   - Standalone components under `src/components/` must use default exports (`import-x/prefer-default-export`) and must not import from `src/routes/` (Dependency Cruiser `components-not-to-routes`).
   - Regenerate `src/routeTree.gen.ts` after adding or renaming any route file (never edit `src/routeTree.gen.ts` by hand):
     ```bash
     npm run routes:generate
     ```
   - If adding top-level navigation, update `src/routes/__root.tsx` using TanStack Router `<Link>` with `buttonVariants(...)`.

3. **Compose forms with `@tanstack/react-form` + `zod` + `Field` primitives**
   - Put shared Zod schemas and validation error code constants in `src/shared/` (see `src/shared/settings.ts` and `src/shared/auth.ts`).
   - Build `<form noValidate>` with `FieldGroup`, `Field`, `FieldLabel`, `FieldDescription`, `FieldError`, and shadcn/ui controls (`Input`, `Select`, `Checkbox`, `Button`, `Alert`, `Spinner`), matching `src/routes/settings.tsx` and `src/components/auth-card.tsx`.
   - Handle submission with `void form.handleSubmit()` to satisfy `@typescript-eslint/no-floating-promises`.
   - Set `data-invalid`, `aria-invalid`, and `aria-describedby` on invalid fields, and map Zod error codes to localized messages via `localizeFieldErrors(...)` in `src/lib/i18n-labels.ts`.

4. **Maintain strict Paraglide i18n parity (`en` and `zh-CN`)**
   - Add every user-facing string to both `messages/en.json` and `messages/zh-CN.json` with identical keys, non-empty values, and identical `{placeholder}` tokens (`i18n:check` also rejects empty/whitespace-only values and unused/orphaned keys across `src/`).
   - Read messages via `useLocale()` (`const { locale, t } = useLocale(); t(m.some_key)`) or `<ParaglideMessage>` from `@inlang/paraglide-js-react`. Never use dynamic message key indexing (`paraglide/no-dynamic-message-access`).
   - Compile and check parity (never manually edit `src/paraglide/`):
     ```bash
     npm run i18n:compile && npm run i18n:check
     ```

5. **Add renderer unit tests and Electron E2E coverage**
   - Add jsdom tests alongside components (`src/components/*.test.tsx`, see `src/components/auth-card.test.tsx`) using `@testing-library/react` and `@testing-library/user-event`. Reset `syncParaglideLocale('en')` and `useAppStore.setState(...)` in `beforeEach`.
   - Assert validation errors, submission/error states, and `zh-CN` reactive localization updates.
   - Add or update Electron E2E assertions in `e2e/` (`e2e/app.spec.ts` / `e2e/visual-proof.spec.ts`) for new routes or primary user flows.

## Verification

1. Fast renderer unit test loop:
   ```bash
   npm run test:renderer
   ```
2. Full static checks (including `i18n:check`, ESLint raw-HTML/a11y/Paraglide rules, Prettier, TypeScript, Knip, DepCruiser) and all unit tests:
   ```bash
   npm run verify
   ```
3. Full Electron E2E and deterministic visual proof screenshots (`en`/`zh-CN`, light/dark, zero horizontal overflow under `test-results/visual-proof/`):
   ```bash
   npm run test:e2e
   npm run test:e2e:proof
   ```
