---
name: project-os-navigator
description: Project OS navigator for the Social Media Management project. A router for every working session — which document to read for which question, the behavior per interaction type, and where the rules live. Use at the start of every working session on this project, or whenever project context is needed.
---

# Project OS Navigator

A router, not a rulebook (ADR-173). The hard rules are in `AGENTS.md`; the working rules for AI sessions (ticket status ladder, ADR format, subagent delegation, session hygiene, skills housekeeping) are in `project-os/PROJECT_RULES.md` § Working Rules for AI Sessions. Domain words are in `GLOSSARY.md`.

## 1. Load context (3-level cascade)

Escalate step by step and stop as soon as you can answer. Do not read all of `project-os/` for a simple question.

**Level 1 — quick fact or technical lookup** (stack, conventions, domain boundaries): read the relevant `context/ctx-*.md` (map in `context/README.md`). No need to open `project-os/`.

**Level 2 — status, progress, "why was X decided"**:

- Read only the **Snapshot** at the top of `project-os/PROJECT_STATE.md`.
- For what comes next, run `gh issue list -R reziSaktiva/postific` (open tickets are GitHub Issues, ADR-172). Legacy rows and the next free T-NNN ID are in `AVAILABLE_TICKETS.md`; where each ticket status lives: `PROJECT_RULES.md` § Documentation Governance.
- For a chosen ticket: `gh issue view <N>`; for a legacy ticket open only its section in the file named by the File column (`tickets/vXX-*.md`, `tickets/known-issues.md`, `tickets/s004-orchestration-language.md`, `tickets/s007-documentation-language.md`).
- For a named ADR open only `project-os/decisions/ADR-XXX-*.md`; the index is `project-os/DECISIONS.md`.

**Level 3 — real task** (new work, planning a change, bug or inconsistency), in order: `PROJECT_STATE.md` → the ticket (Issue, or legacy section plus its **Docs** / **Read first**) → `PROJECT_RULES.md` → `DECISIONS.md` and the relevant ADR → `PROJECT_OVERVIEW.md`. If the work has no ticket yet, ask King Rezi whether to create one first (ADR-132).

For a domain, also read `GLOSSARY.md` and `product-discovery/0X-*/` (the product Source of Truth, a sibling of `project-os/`). Before code work, check the Domain → Subagent map in `.claude/agents/README.md` (ADR-063).

**Consistency check.** When you read a Static Reference document (README, `PROJECT_OVERVIEW.md`, `PROJECT_RULES.md`, `SKILL.md`, a baseline) and it holds status (✅ 🟡 ⏳), progress (%) or the active phase, state it as an inconsistency before continuing. Never fix it silently. `bun run docs:check` catches the mechanical cases.

## 2. Behavior per interaction type

| Mode                                | What to do                                                                                                                                                                                                       |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Discussion / Q&A**                | Stay aligned with the baselines; name a conflicting ADR; stay inside the active phase (`Active Conversation Mode` in `PROJECT_STATE.md`); record an important insight in `CONVERSATIONS.md`.                       |
| **Brainstorming**                   | Explore freely, mark "speculative" versus "aligned with baseline", evaluate afterwards, record worthwhile ideas in `BRAINSTORM.md`.                                                                                |
| **New work / document creation**    | Fit the task to the active phase and mode; make sure the ticket exists; read the baseline first; copy an existing document's format; at the end close the issue through the PR (`Closes #N`) and update `PROJECT_STATE.md` only if phase, milestone, Known Issues or focus changed. Steps to follow: `PROJECT_RULES.md` § Working a ticket; finished-ticket and verification rules are in the same section group. |
| **Planning a change / decision**    | Identify the impact on documents. A baseline, architecture, stack, scope or domain change needs a new ADR first (`PROJECT_RULES.md` § Decisions and ADRs), then the affected documents and the `PROJECT_STATE.md` Snapshot. |
| **Bug / document inconsistency**    | Find which documents conflict, pick the Source of Truth (usually the earlier baseline or the one covered by an ADR), fix the other, and write an ADR if a decision was undocumented.                                |
| **A decision is not in the baseline** | Use the `grilling` skill: ask in rounds and recommend an answer for each question.                                                                                                                              |

## 3. Which document to read first

| Task type                    | Context first                                | Minimum baseline                                                                                     |
| ---------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Feature / use case           | `ctx-domain` + `ctx-implementation`          | BC in `05-architecture/` + UX in `04-ux/` + `rendering-strategy.md` (+ `ctx-business` for roles/MVP) |
| Schema / migration           | `ctx-architecture` + `ctx-technical-context` | `database-strategy.md` + `database-orm.md` + `apps/web/prisma/schema.prisma`                         |
| Auth / session               | `ctx-architecture` + `ctx-technical-context` | `auth-architecture.md` + `auth-strategy.md`                                                          |
| Outstand / webhook / publish | `ctx-architecture`                           | `integration-layer.md`                                                                               |
| Jobs / cron                  | `ctx-architecture`                           | `background-jobs.md`                                                                                 |
| Env / deploy / CI            | `ctx-technical-context`                      | `environment-management.md`, `deployment-infrastructure.md`, `cicd-pipeline.md`                      |
| Coding conventions / DX      | `ctx-development`                            | `dx-tooling.md` + `code-conventions.md`                                                              |
| UI component / styling       | `ctx-design` + `ctx-implementation`          | `apps/web/.claude/CLAUDE.md` + `monorepo-setup.md` + `design-tokens.md` + ADR-097                    |
| Design / UI handoff          | `ctx-design`                                 | `04-ux/` + pointer to the Postific design artifact (ADR-140)                                         |

## 4. Where things live (one home per fact)

| Kind of information                         | Home                                                              |
| ------------------------------------------- | ----------------------------------------------------------------- |
| Product truth (business to engineering)     | `product-discovery/01-business` … `06-engineering`                |
| Short AI orientation per domain             | `context/ctx-*.md` (pointers only)                                |
| Domain vocabulary                           | `GLOSSARY.md`                                                     |
| Phase, milestone, Known Issues              | `project-os/PROJECT_STATE.md` (Snapshot first)                    |
| Open tickets and active specs               | GitHub Issues (ADR-172)                                           |
| Legacy rows, next free `T-NNN`              | `project-os/AVAILABLE_TICKETS.md`                                 |
| Finished tickets and specs                  | `project-os/tickets/`, `project-os/specs/`                        |
| Decisions                                   | `project-os/DECISIONS.md` (index) + `project-os/decisions/`       |
| Process and working rules                   | `project-os/PROJECT_RULES.md`                                     |
| Discussion log and idea bank                | `project-os/CONVERSATIONS.md`, `project-os/BRAINSTORM.md`         |

Do not copy task details into `PROJECT_STATE.md` (ADR-062). Do not recycle task IDs. Use the persona names Raka, Maya, Sinta, Dimas, Lara and existing IDs (ADR-XXX, T-NNN) when you refer to something.

## Additional resources

- `product-discovery/04-ux/README.md`, `product-discovery/06-engineering/README.md`
- `project-os/PROJECT_RULES.md` — the full rules
