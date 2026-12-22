# Context — Technical Context

An index of **stack & infrastructure**: runtime, ORM, auth config, env, deploy, CI, dependency.  
Not the place for domain folder patterns or code style rules (those are `ctx-implementation` / `ctx-development`).

---

## Read first

| Document                                                                                           | Topic                                                                                                                                              |
| -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`../product-discovery/06-engineering/README.md`](../product-discovery/06-engineering/README.md)   | Engineering Baseline v1.0 index (ADR-036)                                                                                                          |
| [`monorepo-setup.md`](../product-discovery/06-engineering/monorepo-setup.md)                       | Hybrid Monorepo layout, Bun workspaces                                                                                                             |
| [`database-orm.md`](../product-discovery/06-engineering/database-orm.md)                           | Prisma 7, migrate, pooling, Supabase client limits (ADR-031)                                                                                       |
| [`auth-strategy.md`](../product-discovery/06-engineering/auth-strategy.md)                         | Better Auth, Google OAuth, Realtime JWT (ADR-030)                                                                                                  |
| [`environment-management.md`](../product-discovery/06-engineering/environment-management.md)       | Env vars, secrets, local piggybacking on the staging project (ADR-033, amendment ADR-081)                                                          |
| [`deployment-infrastructure.md`](../product-discovery/06-engineering/deployment-infrastructure.md) | Railway + Supabase SEA (ADR-028, ADR-029)                                                                                                          |
| [`cicd-pipeline.md`](../product-discovery/06-engineering/cicd-pipeline.md)                         | GitHub Actions gates, Railway CD (ADR-032)                                                                                                         |
| [`dependency-strategy.md`](../product-discovery/06-engineering/dependency-strategy.md)             | Caret default, lockfile, `@postific/shared` (ADR-035); UI foundation (ADR-097)                                                                     |
| [`design-tokens.md`](../product-discovery/06-engineering/design-tokens.md)                         | SoT for visual tokens — co-equal with the design artifact, locked iteratively without waiting for an external designer (ADR-038, ADR-140, ADR-057) |

Implementation in the repo:

| Path                            | Role                              |
| ------------------------------- | --------------------------------- |
| `apps/web/`                     | Next.js App Router                |
| `apps/web/prisma/schema.prisma` | Prisma schema                     |
| `apps/web/prisma.config.ts`     | Migrate URL (`DIRECT_URL`)        |
| `apps/web/src/lib/prisma/`      | Prisma client singleton + adapter |
| `apps/web/src/lib/better-auth/` | Auth server                       |
| `apps/web/src/lib/env.ts`       | Env fail-fast                     |
| `apps/web/.env.example`         | Env catalog (EM-D04)              |
| `packages/shared/`              | Shared types                      |
| `.github/workflows/ci.yml`      | CI gates                          |

---

## Stack

The stack table (runtime, app, auth, ORM, DB, social API, deploy, CI, UI, styling) lives in `../product-discovery/06-engineering/README.md`; each row's detail is in its source document listed above.

---

## Operating rules

1. Local env: `apps/web/.env.local` (from `.env.example`) — **do not commit**.
2. Prisma 7: do not assume v6 patterns (URL in the schema only); follow `database-orm.md` + `prisma.config.ts`.
3. Dependency: follow `dependency-strategy.md`.
4. Required CI: install → prisma generate/validate → typecheck → lint → test.
5. Transactional email provider and the env catalog: `auth-strategy.md` (AS-D04) and `environment-management.md`.
6. Do not change the Engineering Baseline without an ADR.
7. Supabase JS boundary: `../AGENTS.md` rule 6. Design tokens: `design-tokens.md`. Outstand/X BYOK and media flow: `integration-layer.md` (ADR-040).
8. Claude Code ↔ Cursor tool compatibility (ADR-064) — see the table below.

---

## Tool compatibility: Claude Code ↔ Cursor (ADR-064)

This project is worked in **two tools**: Claude Code (primary) and Cursor.
Some agent assets are readable in both, some are not:

| Asset                                                           | Claude Code                                     | Cursor                                          |
| --------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------- |
| `AGENTS.md` (entry point + hard rules)                          | ✅ via `CLAUDE.md`                              | ✅ native                                       |
| `.claude/skills/`                                               | ✅ the only location                            | ✅ compatibility path                           |
| `.claude/agents/` (7 working subagents)                         | ✅                                              | ✅ compatibility path                           |
| MCP config (`xds`, `supabase`, `railway`, `shadcn`, `outstand`) | ✅ `.mcp.json`                                  | ⚠️ `.cursor/mcp.json` — **separate file**       |
| Secret-read protection                                          | ✅ `.claude/settings.json` (`permissions.deny`) | ⚠️ `.cursorignore` — **separate file**          |
| `.claude/launch.json` (preview server)                          | ✅                                              | ❌ no counterpart — run the dev server manually |

**Two twin file pairs that MUST be kept in sync.** The MCP config and secret
protection have no cross-tool compatibility path — each tool
reads only its own format, and they cannot be unified through a symlink without
repeating the fragile pattern that was dropped in ADR-064. The consequences:

1. Adding/changing an MCP server → change **`.mcp.json` and `.cursor/mcp.json`**
   in the same change. The format is identical (`mcpServers` key).
2. Adding/changing a secret-file pattern → change **`permissions.deny` in
   `.claude/settings.json` and `.cursorignore`** in the same change.
   If only one is changed, one of the tools loses its protection
   without any warning.

Other rules (skills, subagents, hard rules, documentation flow) apply identically in
both tools — there are no per-tool instructions other than the table above.

---

## Related context

- System architecture → `ctx-architecture.md`
- Scripts, lint, coding conventions → `ctx-development.md`
- Feature patterns in code → `ctx-implementation.md`
