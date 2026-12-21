# Context — Development

An index of **Developer Experience**, local/CI commands, and **coding rules / conventions**.  
Patterns for "where a feature goes / call flow" → `ctx-implementation.md`.  
Stack & env → `ctx-technical-context.md`.

---

## Read first

| Document                                                                                                                 | Topic                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| [`../product-discovery/06-engineering/dx-tooling.md`](../product-discovery/06-engineering/dx-tooling.md)                 | ESLint, Prettier, Lefthook, Vitest, scripts (ADR-034)                                 |
| [`../product-discovery/06-engineering/rendering-strategy.md`](../product-discovery/06-engineering/rendering-strategy.md) | Server Component vs Client, Server Actions, streaming, SSR/SSG/ISR (ADR-016, ADR-095) |
| [`../product-discovery/06-engineering/code-conventions.md`](../product-discovery/06-engineering/code-conventions.md)     | Naming, error handling hierarchy (ADR-095)                                            |
| [`cicd-pipeline.md`](../product-discovery/06-engineering/cicd-pipeline.md)                                               | CI gates that are the same as local                                                   |
| [`monorepo-setup.md`](../product-discovery/06-engineering/monorepo-setup.md)                                             | Workspace & TypeScript layout                                                         |
| [`../README.md`](../README.md)                                                                                           | Quick root setup                                                                      |

Config in the repo: `eslint.config.*`, `prettier.config.*`, `lefthook.yml`, `vitest.config.ts` (root), `apps/web/playwright.config.ts` (E2E, ADR-149).

---

## Core commands

| Goal            | Command                                   |
| --------------- | ----------------------------------------- |
| Dev server      | `bun run dev`                             |
| Typecheck       | `bun run typecheck`                       |
| Lint            | `bun run lint` / `bun run lint:fix`       |
| Format          | `bun run format` / `bun run format:check` |
| Test            | `bun run test`                            |
| Prisma generate | `bun run db:generate`                     |
| Migrate (dev)   | `bun run db:migrate`                      |

Before considering work done: typecheck + lint (+ test if it touches covered logic) must be green.

---

## Coding rules (operating)

The rules below complement the hard rules in [`../AGENTS.md`](../AGENTS.md). Architecture detail stays in the baseline. Full detail on rendering & error handling: `rendering-strategy.md`, `code-conventions.md`.

### General

1. Formatting & lint are entrusted to **Prettier + ESLint** — do not mass-reformat outside the task scope.
2. Strict TypeScript: avoid `any`; prefer types from `@postific/shared` for cross-BC IDs/enums.
3. Do not commit secrets; do not add a dependency without a clear reason (follow `dependency-strategy.md`).
4. Small & focused changes — no speculative refactors outside the task.
5. Comments only for non-obvious intent; do not write comments that re-narrate the code.

### UI / styling

6. UI foundation and styling: `../product-discovery/06-engineering/README.md` (UI Component System) and `dependency-strategy.md` (ADR-097).

### Naming & files

7. Domain module: `apps/web/src/domains/<domain>/` — name aligned with the BC (kebab/lowercase folder).
8. The domain's public API is exported from that module's `index.ts`.
9. Shared types: `packages/shared` — clear names, no business logic.
10. Personas & roles: use the canonical names from `user-personas.md` and `roles-permissions.md`.
11. React components in `apps/web/src/app/` and `src/components/`: files that
    export a component use PascalCase, folders & non-component files
    (helpers, Server Actions, data maps) stay kebab-case; the placement of the
    `components/` folder follows the lowest common ancestor (LCA) of the routes
    that use it. Detail & examples in `monorepo-setup.md` section
    `## src/app/ — App Router Structure` (ADR-069, resolution of KI-010).

### Repository & use-case structure

12. The **Repository** pattern (domain interface ↔ Prisma implementation split) and
    the **separate use-case class** pattern for flows with critical dependencies
    (e.g. `IOutstandAdapter`) — detailed in `ctx-implementation.md`
    (not here, per the file boundaries in `context/README.md`).

### Testing

13. Unit/domain tests: **Vitest** (`bun run test`). E2E tests: **Playwright** Chrome (`bun run test:e2e`), detail in `dx-tooling.md` DX-D08 (ADR-149).
14. Tests that are added must be relevant to the behavior that changed; do not over-stub without value.
15. Services/use-cases are tested with a fake repository, not a Prisma mock and not a real DB — `code-conventions.md`.

### From practices already proven in the code

16. An `{ error }` message to the user is an `ApplicationError` subclass and only a Server Action that returns `{ error }` uses `toActionError()` — `code-conventions.md` (CC-D01, CC-D02).
17. Prisma queries on an RLS table are wrapped in `withCurrentUser` (or `setCurrentUserId` inside an outer transaction), using the `tx` client — `database-orm.md`.
18. New ports and interfaces: PascalCase without the `I` prefix — `code-conventions.md` (CC-D04).
19. E2E rules (hydration wait, multi-account workspace, staging opt-in, quota ordering, interactive manual check protocol) — `dx-tooling.md` (DX-D08).

### Git / PR (when the user asks)

20. Commit only if the user asks — Conventional Commits, imperative, focus on "why".
21. Do not `--no-verify` / force push to main unless explicitly asked.

---

## Checklist before finishing a code task

- [ ] Does not violate the `AGENTS.md` hard rules (entry point, domain imports, Prisma/Supabase boundaries)
- [ ] An `{ error }` message to the user is an `ApplicationError` subclass, and only a Server Action that returns `{ error }` uses `toActionError` (`void` / `redirect` / `null` actions keep their contract)
- [ ] Read and write queries on RLS tables use `withCurrentUser` or `setCurrentUserId`, and the queries inside use the `tx` client
- [ ] `bun run typecheck` green
- [ ] `bun run lint` green
- [ ] Relevant tests green (if any)
- [ ] If adding/changing a shadcn component: UI smoke test + dark mode +
      Tailwind cascade layer + Next.js production build green
- [ ] Ticket status updated per `../project-os/PROJECT_RULES.md` § Documentation Governance

---

## Related context

- Feature implementation patterns → `ctx-implementation.md`
- Stack / Prisma / env → `ctx-technical-context.md`
- Project OS → `ctx-project.md`
