# PROJECT RULES

## Metadata

| Field | Value |
| --- | --- |
| Version | 0.3.2 |
| Status | Active |
| Last Updated | 2026-10-23 |

---

# Purpose

This document contains the rules, principles, and standards that must be followed during project planning and development.

All project members (Developers, AI Assistants, Designers, and other contributors) must refer to this document before making changes to the project, in documentation as well as in code implementation.

---

# Scope

This document governs:

- Core principles of project development.
- Document classification and governance.
- Development and architecture rules.
- Rules for collaborating with the AI Assistant.
- Rules for recording decisions.
- The overall project workflow.

This document does **not** govern:

- Status, progress, or the active phase of the project — see `PROJECT_STATE.md`.
- Details of technical or business decisions — see `DECISIONS.md`.
- Scope details of each discovery phase — see `README.md` in each `../product-discovery/` folder.

---

# Core Principles

This project is developed on the following principles:

- Documentation First
- Business First
- User-Centered Design
- Domain-Driven Design (DDD)
- Modular Monolith Architecture
- AI Friendly Development
- Simplicity over Premature Optimization
- Maintainability over Complexity
- Scalability by Design

---

# Documentation Governance

## Documentation Rules

- All important decisions must be documented.
- Documentation is always the primary reference before implementation.
- Documentation must be updated when requirements, architecture, or workflow change.
- Avoid duplicate or conflicting documentation.

## Document Type Classification

Every document in the project has a type that determines when and how it may be changed.

**Static Reference**

A document that describes structure, purpose, scope, and rules. It must not contain information that changes over time (status, progress, active phase).

It may be changed only when a **structural** change occurs — a new scope, a new document, or a new rule — and that change must be recorded as an ADR or in the related ticket (ADR-131).

Includes:

- All `README.md` files
- `PROJECT_OVERVIEW.md`
- `ARCHITECTURE_OVERVIEW.md`
- `PROJECT_RULES.md`
- Skill/navigator files (`SKILL.md`)
- Baseline documents already fixed in each `product-discovery/` phase
- Subagent definitions (`.claude/agents/*.md`, except `.claude/agents/README.md`
  which remains an ordinary README) — changes only at the user's explicit
  request, not on the AI's initiative (see `.claude/agents/README.md`)

**Living Document**

A document that is actively updated every session — the only document type that may record status and progress.

Includes:

- `PROJECT_STATE.md` — source of truth for **phase, milestone (M0–M9), overall progress, Active Conversation Mode, Known Issues, and Blockers**.
- GitHub Issues — open tickets and active specs (ADR-172).
- `tickets/vXX-*.md` — release tickets, including finished ones (ADR-062, ADR-131).
- `tickets/known-issues.md` — tickets born from a Known Issue (ADR-134).
- `specs/` — specs for work that spans more than one session (ADR-131).

**Ticket-status homes (the one statement of this rule; every other document links here):** the status of the _project phase_ belongs to `PROJECT_STATE.md`; the status of a _task_ belongs to GitHub Issues (ADR-172); `tickets/` keeps the status of old T-NNN tickets as history. `PROJECT_STATE.md` names no task; it points to GitHub Issues.

**Append-Only**

A document that only grows. Old entries must not be edited or deleted.

**One explicit exception (found as a gap on 2026-08-12; this practice had been running since ADR-056/057 before it was written down here):** the `Status` column on an old ADR row in `DECISIONS.md` AND the `### Status` header in the corresponding `decisions/ADR-XXX.md` file **may** be edited — but **only** to add/complete the tag `Accepted — Amended by ADR-YYY (date)` when a new ADR amends it. This is purely two-way cross-reference metadata, not a change to the decision/content of the old ADR. The Decision/Reason/Alternatives Considered content of an old ADR still **must not be changed**. If a new ADR states "amends ADR-XXX" in its body, the ADR-XXX row in `DECISIONS.md` and the Status header in the file `decisions/ADR-XXX-*.md` **must** be updated at the same time (do not postpone) — this gap is what left 14 old ADRs (ADR-005 onward) untagged until they were audited and backfilled.

**Second explicit exception (ADR-163, 2026-11-12):** in tickets, ADRs, and other history documents, **only document keywords** (e.g. "Berikutnya", "Belum terbukti", "Baca dulu", the status legend, and column names; the list of equivalents is in ticket T-264, `project-os/tickets/s007-documentation-language.md`) may be replaced with English. The decision content, numbers, IDs, links, and prose still must not be changed. The replacement is done once, in a ticket of its own, and checked with `bun run docs:check` and `docs-consistency-audit`.

Includes:

- `DECISIONS.md` — a **compact index** of ADRs (table of ADR#/Title/Status/Date/Summary/file link), one new row per new ADR. No longer the place for the full text of an ADR (see `decisions/`).
- `decisions/ADR-*.md` — one file per ADR, full content (Title/Status/Date/Decision/Reason/Alternatives Considered). Old entries must not be edited/deleted (except the `Amended by` tag in the Status header, see the exception above), the same as their parent.
- `CONVERSATIONS.md` — every important discussion session is recorded as a new entry.
- `BRAINSTORM.md` — every new idea is recorded as a new entry.

## Formatting Rules

- A README **must not** contain status (✅ ⏳ 🟡), progress (%), or the active phase.
- Folder status, milestone, and phase may be shown only in `PROJECT_STATE.md`.
- **Exception (ADR-062, ADR-131, ADR-134):** per-task status is allowed in the homes listed under **Living Document** above. This exception does **not** extend to phase, milestone, or overall progress — those three remain exclusive to `PROJECT_STATE.md`, and remain forbidden in a README and in any other Static Reference document.
- **Known Issues (ADR-066, ADR-067, ADR-131, ADR-132):** every KI uses an ID `KI-XXX` that is not recycled. An open KI has a ticket. Its row in `PROJECT_STATE.md` points to that ticket. A KI leaves the list when its closing ticket is finished.
- Every structural change to a Static Reference document must be recorded as an ADR or in the related ticket.

## Document Size Guardrail (Living/Append-Only)

So that `PROJECT_STATE.md` does not swell again, this is checked as part of the **Definition of Done** each time a milestone is finished:

- The `PROJECT_STATE.md` section "Completed (Summary)" is kept at **≤ 5 items** (a rolling window of the newest items — a binding rule, see **Working Rules for AI Sessions** below); "Recent Decisions (Summary)" is kept at ≤ ~10 items. Items pushed out stay in the `tickets/` tickets and in `DECISIONS.md`.
- `AVAILABLE_TICKETS.md` is retired (ADR-176); open tickets are GitHub Issues (ADR-172). New issues use only their GitHub number (ADR-176).
- Release tickets, including finished ones (✅), stay in `tickets/vXX-*.md`. Tickets born from a Known Issue are in `tickets/known-issues.md` (ADR-134). The AI opens that file only after the ID is chosen, and only that ticket's section.
- A new ticket is a GitHub Issue (ADR-172) that holds everything needed to build it, in English: what to build, decisions, acceptance, blocked by, and a spec link if there is one (ADR-176). Do not write session stories into a ticket. Session history is in git.

---

# Development Rules

- Implementation must follow the agreed documentation.
- A code change in `apps/` and `packages/` must have a ticket (ADR-132). The ticket may be created in the same session, before the first line of code.
- An open Known Issue has a ticket. `PROJECT_STATE.md` only keeps a pointer row.
- When product truth changes, write `product-discovery/` first, `context/` only when its pointer changes, then `project-os/`.
- Do not change a requirement without updating the related documentation.
- Every feature is developed based on the currently active milestone.
- Avoid implementing features outside the scope of the milestone.

---

# Architecture Rules

- Use a Hybrid Monorepo.
- Use a single main application (`apps/web`) in the early phase.
- Use a Modular Monolith architecture.
- Use Domain-Driven Design as the basis for dividing domains.
- Every domain must have clear responsibility boundaries.
- A shared package is used only for cross-domain or cross-application needs.

---

# AI Collaboration Rules

The full text of the rules for collaborating with the AI is in **`../AGENTS.md`**: read
the documentation first → section "Required at the start of a session"; do not change
architecture/business rules without an ADR → rule 2; keep the structure consistent →
the whole "Hard rules (do not break)" section. It is not copied here so that it does not
drift when one of them is updated. The rule "comply with the document classification"
needs no outward pointer — that is the **Document Type Classification** section below,
in this very document.

---

# Decision Rules

The following changes must be recorded in `DECISIONS.md`:

- Architecture changes
- Workflow changes
- Repository strategy changes
- Business requirement changes
- Addition of a new domain or phase
- Changes to the main technology
- Other important decisions that affect the direction of the project

---

# Project Workflow

```text
Idea
    ↓
Discovery
    ↓
Business
    ↓
Product
    ↓
User
    ↓
UX
    ↓
Architecture
    ↓
Engineering
    ↓
Repository & Bootstrap
    ↓
Implementation
    ↓
Testing
    ↓
Release
```

The status and progress of each stage of this workflow refer to the milestones recorded in `PROJECT_STATE.md`.

---

# Definition of Done

A milestone is considered finished when:

- The milestone's goal has been achieved.
- Documentation has been updated.
- Important decisions have been recorded in `DECISIONS.md`.
- There are no unresolved blockers.
- `PROJECT_STATE.md` has been updated.
- The ticket status is updated in its home (see **Living Document** in Documentation Governance). A milestone must not be declared finished while a ticket status is stale.
- The document size guardrail (see **Documentation Governance**) has been checked — rotate the `PROJECT_STATE.md` summaries if needed.

---

# Working Rules for AI Sessions

Rules for an AI agent working in a session. The `project-os-navigator` skill
routes to this section (ADR-173); it does not repeat it.

## Working a ticket

**The flow (ADR-176, Matt Pocock's skills).** `/ask-matt` helps to choose.

| Situation | What King Rezi runs |
| --- | --- |
| Small idea, one session | `/grill-with-docs`, then `/implement` |
| Big idea, several sessions | `/grill-with-docs`, `/to-spec`, `/to-tickets`, then `/implement` per ticket or `/implement-spec` for all |
| Raw or incomplete issue | `/triage`, then `/implement` once it is ready |
| Hard bug | `/diagnosing-bugs` |
| Huge and unclear | `/wayfinder`, then `/to-spec` |
| After a build that went badly | `/retro` |

- Grilling, spec and tickets stay in one session. Each `/implement` starts in a fresh one.
- **Ready** (`ready-for-agent`) means: no open decision, any design it needs is approved, nothing blocks it, and an agent can meet every acceptance item. Build only such issues.
- **A decision is missing while building:** stop, ask King Rezi, save the answer in the issue, then continue. Without an answer, label it `needs-info`.
- **Order:** finish one issue or spec before starting another. Urgent bugs first, then work already started, then new work.

Steps:

1. Check `PROJECT_STATE.md`: the task must fit the active phase, and
   `Active Conversation Mode` must allow this kind of action.
2. Code in `apps/` or `packages/` needs a ticket first (ADR-132). If there is
   none, create it as a GitHub Issue before the first line of code (ADR-172;
   labels per `docs/agents/issue-tracker.md`). Old tickets stay in
   `project-os/tickets/` as history.
3. Named subagents run only when King Rezi asks, except Neymar for design work
   (ADR-176). See **Skills and subagents** below.
4. Read the relevant baseline before creating a document and copy the format of
   an existing one in the same folder.
5. When the work is done, in the **same PR before merge** (not a later PR;
   ADR-153 addendum 2026-11-06):
   - a GitHub Issue is closed by hand right after the merge to `staging`, with a
     comment that links the PR (`Closes #N` works only for `main`, ADR-176).
     Leftover manual checks go to the "Staging checks" issue first;
   - an issue that came from a T-NNN ticket also gets its status changed in
     its ticket file;
   - `PROJECT_STATE.md` changes only when the phase, milestone, Known Issues or
     nearest focus changes. Do not copy task details there (ADR-062).

## Finished tickets, status ladder and verification

**Definition of a "finished feature ticket" (ADR-149, S-002):** a ticket that
changes product behavior (`apps/`, `packages/`) may only be `✅` when there is
a Playwright golden-path E2E test for its feature and the whole suite is green
on `local` (`bun run test:e2e`). The result is reported in the description of
the `feature/*` → `staging` PR. It applies in every mode, including tickets
born from a Known Issue (`known-issues.md`, ADR-134) that change `apps/` or
`packages/`.
**Effective after T-174 ✅** (the T-173 test account and the first E2E test
exist); before that, feature tickets are not blocked by this gate.
Exceptions: documentation tickets, trivial changes with no user-visible
behavior, and tooling tickets. Backend/API/cron/migrations without a UI change
are **not** an automatic exception; King Rezi decides every exception, and the
agent records the reason in the ticket. The CI gate against staging for
`staging` → `main` PRs is set in CI-D07, not here.

**Ticket status ladder (ADR-153, S-003):** a ticket has two stages. **Done (code)**
covers the ADR-149 definition above, `/code-review` with no open findings
(ADR-176), and `typecheck`, `lint`, and tests green; a ticket is `✅` at this stage without waiting for merge
or deploy (ADR-161, amending ADR-153). A GitHub Issue closes when that code is
merged to `staging` (ADR-176). Each ticket carries a **Verification**
field: `local` (provable locally) or `staging` (some item is provable only
after a deploy). **Verified (staging)** is one verification per spec/release batch after one
deploy of that batch (kept as a convention in the issue and PR text, ADR-172), for things that cannot be proven locally (OAuth behind
the Railway proxy, `app_runtime` RLS, a real MCP client, multi-instance).
Staging-only items move to the shared "Staging checks" issue (ADR-176) instead of
holding the originating ticket; a failed check becomes a new bug issue. The "Not yet proven" section in the originating ticket
stays mandatory and points to that verification ticket, so `✅` does not hide a
claim that has not been tested. There is no intermediate
`🟡 Done (code), waiting for Verified (staging)` status; the only ticket that
stays open for staging is the batch's verification ticket.

**Verification rule: automate first, manual for the rest.** Before handing
verification to King Rezi as a manual step, or writing "cannot be done from an
AI session":

1. **Inventory the existing tooling**, do not conclude from memory:
   the Playwright setup (`apps/web/playwright.config.ts`, `apps/web/e2e/`),
   browser preview, read-only Supabase MCP, a temporary local Postgres
   (PGlite) for SQL, and scripts in the scratchpad.
2. **Split the verification** into the part that can be automated and the part
   that is truly manual only (physical devices, real Safari, production
   accounts or data). Run the automated part first; do not wait for the manual
   part when something can be proven now.
3. **Actions that need permission** (writing to staging, downloading a browser,
   touching a shared DB) are still asked of King Rezi, with details of what
   will be run. Needing permission is not a reason to skip the step.
4. **Report honestly:** write what was automated, what the result was, which
   tools were checked and why they are not enough for the rest. An automated
   test is labeled as an automated test, not a substitute for a real device
   (e.g. Playwright WebKit is not real Safari). The manual remainder is written
   as a runbook with a results table in its ticket.

The session trail is the git commits. There is no separate changelog file (ADR-131).

## Decisions and ADRs

When planning a change or a decision, in order:

1. Identify what changes and its impact on the existing documents.
2. Evaluate whether it needs a new ADR (see **Decision Rules** above).

**Changes that MUST go into DECISIONS.md:**

- Target market / user segment
- Problem statement
- Product vision / scope
- MVP definition
- System architecture
- Tech stack
- Repository strategy
- Domain / bounded context

If it needs an ADR:

3. Create a new ADR file `project-os/decisions/ADR-[NNN]-[title-slug].md` (one file per ADR, no longer appended inline to `DECISIONS.md`) in this format. Say which ADRs it amends in the title, as ADR-172 and ADR-173 do:

```
## Decision ADR-[NNN]

### Title
[name of the decision (amends ADR-NNN, if any)]

### Status
Accepted

### Date
[YYYY-MM-DD]

### Context
[the situation that forces the decision]

### Decision
[what was decided]

### Reason
- [reason 1]
- [reason 2]

### Alternatives Considered
- [alternative not chosen]

### Risks
- [what could go wrong]
```

Then add one row to the index table in `project-os/DECISIONS.md` (ADR# | Title | Status | Date | 1-line summary | file link), at the very top row (the index is ordered newest-on-top).

4. Update the affected documents.
5. Update `PROJECT_STATE.md` — the **Snapshot** section (if relevant to next tasks/blockers) and **Recent Decisions (Summary)** (push the oldest ADR out of the list of 5 once it is full).

## Context rules (do not violate)

- Do not suggest code implementation if `PROJECT_STATE.md` is not yet in the Development phase.
- Do not change a baseline (Business, Product, User) without a new ADR.
- Do not create documents outside the scope of the active phase.
- Always use the established persona names: Raka, Maya, Sinta, Dimas, Lara.
- Always use existing IDs (ADR-XXX, I-XX, A-XX, etc.) when referencing decisions.
- If there is a gap between the documents and the reality of the phase, ask the user before assuming.
- Do not fix document inconsistencies silently — always state the finding to the user (see `project-os-navigator` § 1 Consistency check).
- Do not copy task details (subtasks, dependencies, technical notes) into `PROJECT_STATE.md` — their homes are listed under **Living Document** in Documentation Governance (ADR-062, ADR-172).
- Do not recycle task IDs. A cancelled task is marked `⏸️ Deferred` with its reason, not deleted.
- Follow the working preferences recorded in `project-os/PROJECT_OVERVIEW.md` section **Developer Profile & Working Preferences**, and add any new preferences you discover there.

## Skills and subagents

**The only skill folder in this project is `.claude/skills/<name>/`.**
`.agents/skills/` has been removed (ADR-064) so there are no two physical
copies that can diverge. Claude Code only reads `.claude/skills/`; Cursor still
reads the same folder through its compatibility path. That compatibility path
is a fallback, not the main native mechanism — re-evaluate if in the future
we move to another AI tool that only complies with the open
[Agent Skills](https://agentskills.io) standard (native location:
`.agents/skills/`) without a Claude special case.

Rules to keep duplication/divergence from recurring:

1. **Do not recreate the `.agents/skills/` folder** unless King Rezi makes a
   new, explicit decision to use it again.
2. Vendor/third-party skills (Prisma, Supabase, Vercel, Better Auth, etc.)
   are usually installed through the official installer (`npx skills add ...`)
   which **defaults to writing into `.agents/skills/`** — if that happens
   again, manually move the result to `.claude/skills/<name>` (do not leave it
   side by side with another folder), then delete the newly created
   `.agents/skills/` folder.
3. Edit/add custom project skills directly in `.claude/skills/<name>/`.

A long vendor guide file inside a skill (e.g. the full rules) is named
`REFERENCE.md`, not `AGENTS.md` — Cursor injects every file named `AGENTS.md`
into every message, so that name is reserved for the repo entry point at the
root (T-116).

**Implementing a spec or ticket:** a whole spec with its ticket graph uses the
`implement-spec` skill, and a single ticket uses the `implement` skill (Matt
Pocock's set, which replaced `wave-plan` and `wave-work`). Both are called only
when King Rezi asks for them. They bring their own `tdd` and `code-review`
skills. Pocock's skills have no migration or staging gate: the shared-DB
migration (ADR-081) and the merge to staging still need King Rezi's direct
permission.

**Named subagents (ADR-063, amended by ADR-176):** general helpers and the
`code-review` skill are the default. The named subagents run only when King Rezi
asks for them, except Neymar Product Designer, who does all work in the design
artifact. The chain Ridwan → Najwa → Gibran is no longer mandatory.

**Session hygiene:** one task per conversation. If a session has already
finished one task and is asked for a new unrelated task, briefly record the
task just finished in `CONVERSATIONS.md` (or make sure it is already reflected
in the ticket status/`PROJECT_STATE.md`), then suggest continuing in a new
session for the next task — a long conversation history is paid for again on
every later turn in the same session.

---

# Related Documents

- `README.md`
- `PROJECT_OVERVIEW.md`
- `ARCHITECTURE_OVERVIEW.md`
- `PROJECT_STATE.md`
- `DECISIONS.md`
- `../product-discovery/README.md`
