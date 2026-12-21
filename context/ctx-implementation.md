# Context — Implementation

An index of **how to write a feature in this repo**: folder structure, the entry → service → domain → repository flow, and import prohibitions.  
Style / DX conventions → `ctx-development.md`.  
Architecture decisions → `ctx-architecture.md`.

---

## Read first

| Document                                                                                                                 | Topic                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| [`../product-discovery/05-architecture/application-layer.md`](../product-discovery/05-architecture/application-layer.md) | Service, repository, entry point contracts, error handling                                |
| [`../product-discovery/06-engineering/rendering-strategy.md`](../product-discovery/06-engineering/rendering-strategy.md) | Server Component/Server Action boundary when writing a new entry point (ADR-016, ADR-095) |
| [`domain-model.md`](../product-discovery/05-architecture/domain-model.md)                                                | BC & boundary                                                                             |
| [`integration-layer.md`](../product-discovery/05-architecture/integration-layer.md)                                      | Outstand ACL — when touching publish/webhook/OAuth                                        |
| [`../product-discovery/06-engineering/monorepo-setup.md`](../product-discovery/06-engineering/monorepo-setup.md)         | `apps/web`, `packages/shared` layout                                                      |

---

## Code layout (quick recall)

```text
apps/web/
├── prisma/                  ← schema + migrations
├── src/
│   ├── app/                 ← Next.js App Router (entry points only)
│   ├── domains/
│   │   ├── identity/
│   │   ├── workspace/
│   │   ├── publishing/
│   │   ├── mcp-access/
│   │   ├── engagement/
│   │   ├── analytics/
│   │   ├── start-page/
│   │   ├── media/
│   │   └── notification/
│   └── lib/                 ← prisma, better-auth, env, supabase stubs
packages/shared/             ← ID, enum, VO — no business logic
```

Every domain module has a public surface via `index.ts` (and types/errors).

---

## Feature implementation flow

```text
UI / Route / Server Action / Route Handler
    → Application Service (domain module)
        → Domain rules / entities
        → Repository interface → Prisma implementation (infrastructure)
```

Data fetching in a Server Component (`page.tsx`) calls the Application Service
directly, **not** a Server Action — detail in `rendering-strategy.md` (RS-D02).

Webhook / cron / external → Route Handler or job runner → Application Service
(no logic in the handler). Outstand webhook handling: `integration-layer.md`.

---

## UI Components

UI foundation, styling, and the design-token mapping: `../product-discovery/06-engineering/README.md` (UI Component System), `dependency-strategy.md`, and `design-tokens.md` (ADR-097).

- `src/components/ui/` holds **selective** wrappers/re-exports for components that are critical, widely used, need consistent defaults, or adapt product behavior; simple local components may be imported directly from their copy.
- The theme toggle mechanism: `ThemeModeContext`/`useThemeMode` (`apps/web/src/components/Providers.tsx`).
- Naming & placement of component files/folders follows `monorepo-setup.md` section `## src/app/ — App Router Structure` (ADR-069).

---

## Operating rules

1. Hard rules for entry point / domain logic / cross-domain / shared types —
   see **`../AGENTS.md` rules 3-5**, not repeated here. (Server Actions
   for mutation only — see `rendering-strategy.md`.)
2. **One Application Service per BC** — orchestration, authorization (RBAC), repo coordination.
3. **Repository**: two layers — the interface (`IXxxRepository`) in
   `apps/web/src/domains/<domain>/repositories/`, the real Prisma implementation
   in `apps/web/src/lib/repositories/<domain>/`. The domain layer only
   depends on the interface (hard rule 4 of `AGENTS.md` — the domain must not
   import Prisma directly); the Server Action/Application Service
   _injects_ the Prisma implementation from `lib/repositories`. Precedent:
   `domains/publishing/repositories/publishing.repository.ts` ↔
   `lib/repositories/publishing/`.
4. **Separate use-case class**: if a flow needs an additional dependency
   that must be in the constructor (e.g. `IOutstandAdapter`) and the order of its
   operations is critical (persist first → call the adapter → persist the outcome),
   put it as a separate use-case class (`xxx.use-case.ts`) — not a new method
   on that domain's general service. The goal is that forgetting to pass the
   dependency is caught by TypeScript at the call site (compile error), instead of
   blowing up only at runtime. Precedent: `SchedulePostsUseCase`,
   `PublishNowUseCase`, `CancelScheduleUseCase`
   (`domains/publishing/services/*.use-case.ts`),
   `AnalyticsIngestionUseCase` (`domains/analytics/services/`).
5. **Outstand**: only through the adapter/ACL — see `integration-layer.md`.
6. **Billing (BC-10)**: do not implement as an MVP feature unless the decision changes + an ADR.
7. DB schema: align with `database-strategy.md` + `schema.prisma`; migrate through Prisma Migrate.
8. **Outstand contract (ADR-040):** `integration-layer.md` is the single home. Do not build comment/DM webhook handlers, send Supabase signed URLs as publish media, or ask the application user for the X secret.
9. The existence of a documentation or schema contract is **not** proof that the runtime is implemented. Verify the services, adapters, handlers, jobs, and tests that actually exist before relying on them.

---

## New feature checklist (brief)

1. Identify the BC + read the service contract in `application-layer.md`.
2. Check roles/status in `roles-permissions.md` if touching access or content workflow.
3. Check the UX flow in `04-ux/` (pointer in `ctx-design.md`) if there is UI.
4. If touching Outstand, read `integration-layer.md` (ADR-040).
5. Implement in `domains/<bc>/` + a thin entry point in `app/`.
6. If there is UI, follow the shadcn/Tailwind boundary above and the UX Baseline through
   `ctx-design.md`.
7. Run the checklist in `ctx-development.md`.

---

## Related context

- Coding/DX → `ctx-development.md`
- Architecture "why" → `ctx-architecture.md`
- Technical stack → `ctx-technical-context.md`
- Domain map → `ctx-domain.md`
