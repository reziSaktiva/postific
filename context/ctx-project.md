# Context — Project

An operating index for **how the project works** (Project OS). Not a copy of `project-os/`.

---

## Read first

| Document                                                                   | When                                                                                                                                                                                                                               |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`../project-os/PROJECT_STATE.md`](../project-os/PROJECT_STATE.md)         | Every session — phase, mode, Known Issues, blockers                                                                                                                                                                                |
| [`../project-os/AVAILABLE_TICKETS.md`](../project-os/AVAILABLE_TICKETS.md) | Before working a task — the legacy queue of unfinished work, no longer extended (ADR-172); open tickets are GitHub Issues. Tickets, including finished ones, are in `tickets/vXX-*.md` (open only the section whose ID was chosen) |
| [`../project-os/PROJECT_RULES.md`](../project-os/PROJECT_RULES.md)         | Governance, document classification, AI collaboration                                                                                                                                                                              |
| [`../project-os/DECISIONS.md`](../project-os/DECISIONS.md)                 | Before changing a material decision                                                                                                                                                                                                |
| [`../project-os/PROJECT_OVERVIEW.md`](../project-os/PROJECT_OVERVIEW.md)   | Short product orientation + working preferences                                                                                                                                                                                    |
| [`../AGENTS.md`](../AGENTS.md)                                             | Agent entry point + hard rules                                                                                                                                                                                                     |

Required skill: [`.claude/skills/project-os-navigator/SKILL.md`](../.claude/skills/project-os-navigator/SKILL.md).

Before executing a code implementation task, you **must** evaluate subagent
delegation through the Domain → Subagent mapping in
[`.claude/agents/README.md`](../.claude/agents/README.md) (ADR-063).

---

## Operating rules

1. Status, progress, active milestone, and where ticket status lives → `../project-os/PROJECT_RULES.md` § Documentation Governance (home of the rule); the live value is in `PROJECT_STATE.md`.
2. Material decisions (scope, architecture, stack, BC) → ADR in `DECISIONS.md` before changing the baseline.
3. Code implementation task → **evaluate subagent delegation first** (`../AGENTS.md` item 3, ADR-063) — see the Domain → Subagent mapping in `.claude/agents/README.md`.
4. Important discussion insights → `CONVERSATIONS.md`; speculative ideas → `BRAINSTORM.md`.
5. After work is finished → follow `PROJECT_RULES.md` (close the issue via the PR, ADR-172; update `PROJECT_STATE.md` only if phase/milestone/Known Issues change). Order of writing product truth: `product-discovery/` → `context/` (pointer only) → `project-os/` (AGENTS.md rule 14).
6. The language of documentation and communication follows `AGENTS.md` rule 8.
7. Do not commit/push unless the user explicitly asks. Do not commit secrets (`.env.local`, credentials).

---

## Living vs static

Which document types may carry status or progress, and which are append-only, is defined in `../project-os/PROJECT_RULES.md` § Documentation Governance. Do not copy it here.

---

## Brief architecture orientation

High-level blueprint (not BC detail): [`../project-os/ARCHITECTURE_OVERVIEW.md`](../project-os/ARCHITECTURE_OVERVIEW.md).

System detail → `ctx-architecture.md`. Stack/infra → `ctx-technical-context.md`.

---

## Related context

- Product / persona / MVP → `ctx-business.md`
- DDD domain → `ctx-domain.md`
