# AGENTS.md — Postific

Entry point for an AI coding agent. Read this file first in every working
session on this repo. This file is a **door**, not an encyclopedia (ADR-133) —
detail that already has a home in another document is referenced in one line,
not copied. If a pointer here conflicts with the document it references, the
referenced document wins.

## Source of Truth

| Area                             | Location                                       |
| -------------------------------- | ---------------------------------------------- |
| Status, phase, milestone, issue  | `project-os/PROJECT_STATE.md`                  |
| Open tickets, active specs       | GitHub Issues `reziSaktiva/postific` (ADR-172) |
| Legacy queue, next free T-NNN ID | `project-os/AVAILABLE_TICKETS.md`              |
| Finished tickets (history)       | `project-os/tickets/`                          |
| Finished specs                   | `project-os/specs/`                            |
| Working rules and governance     | `project-os/PROJECT_RULES.md`                  |
| Domain vocabulary (glossary)     | `GLOSSARY.md` (ADR-173)                        |
| Decisions (ADR)                  | `project-os/DECISIONS.md`                      |
| Product and engineering          | `product-discovery/`                           |
| Visual reference (artifact)      | `context/ctx-design.md` (ADR-140)              |
| Architecture orientation (short) | `project-os/ARCHITECTURE_OVERVIEW.md`          |
| Developer workflow (mermaid)     | `project-os/DEVELOPER_WORKFLOW.md`             |
| AI Context (short, per domain)   | `context/`                                     |

## Required at the start of a session

1. Read the **Snapshot** in `project-os/PROJECT_STATE.md` — phase, conversation mode, nearest focus.
2. When working a ticket: open tickets and active specs are GitHub Issues (ADR-172) — list and pick with `gh issue list -R reziSaktiva/postific` (labels `ready-for-agent` / `ready-for-human`) and read the issue. Only a ticket not yet in Issues (a legacy row in `project-os/AVAILABLE_TICKETS.md`, or a security ticket such as T-312) uses the file route: open `AVAILABLE_TICKETS.md` and stop there to choose an ID. Then open **one** section in the file named by the File column (`tickets/vXX-*.md`, `tickets/known-issues.md` for a ticket born from a Known Issue — ADR-134, `tickets/s004-orchestration-language.md` for S-004, ADR-159, or `tickets/s007-documentation-language.md` for S-007, ADR-164). Code changes only when the ticket already exists (ADR-132). Description follows ADR-131 (docs → spec → ticket → implement).
   Find a `path:line` for an ID or title with `bun run docs:where <query>` (then read with `offset`/`limit`); check links and counters with `bun run docs:check` (T-186).
3. **Evaluate subagent delegation** (ADR-063) when the task is code or UI implementation — see the Domain → Subagent map and the trivial-change exception in `project-os/PROJECT_RULES.md` § Working Rules for AI Sessions and `.claude/agents/README.md`.
   Implementing: `implement` (one ticket) and `implement-spec` (whole spec), only when King Rezi asks (ADR-172); a migration to the shared DB (ADR-081) and a merge to staging still need King Rezi's direct permission in chat. A PR closes its issue (`Closes #N`).
4. Follow the project skill: `.claude/skills/project-os-navigator/SKILL.md` — read cascade, task → document mapping and where each kind of information lives. Session hygiene and skill/subagent housekeeping are in `project-os/PROJECT_RULES.md` § Working Rules for AI Sessions.
5. For a decision that is not in the baseline yet: follow `.claude/skills/grilling/SKILL.md` (ask in rounds, recommend an answer for each question; vocabulary from `GLOSSARY.md`, decisions in `project-os/decisions/`).
6. After the work is finished: follow `.claude/skills/work-report-simple/SKILL.md`.
   Definition of a finished feature ticket (E2E, ADR-149) and the Done (code) / Verified (staging) ladder (ADR-153): see `project-os/PROJECT_RULES.md` § Working Rules for AI Sessions.
7. For technical context per domain: open the relevant `context/ctx-*.md` file — the full map and the boundary between files are in `context/README.md`.

## Hard rules (do not break)

1. Address the user as **King Rezi** in every communication and text output — not "user", "Anda", or another name. Use the **"5 Magic Words"**: please, sorry, thank you, excuse me, go ahead. The main AI in this project is named **"Jokowi"** — whenever addressed by that name, give a short report: (a) the last 3 pieces of work, (b) tasks not yet done, (c) relevant earlier discussion, closed with a recommended next step when there is one. Applies to the main AI and every subagent.
2. Do not change the Architecture / Engineering / Product / Business baseline without a new ADR in `DECISIONS.md`.
3. Entry points (RSC, Server Actions, Route Handlers, Middleware) must **not** contain business logic — they only call an Application Service.
4. Domain logic does **not** import Prisma, the Supabase client, or the Outstand HTTP client.
5. Cross-domain: through the other domain's public API module — not an implementation import across folders. Shared types live only in `packages/shared` (ID, enum, value object) — without business logic.
6. Supabase JS client: **only** Realtime + Storage. CRUD goes through Prisma.
7. Progress status (% / ✅ / active phase / milestone) lives **only** in
   `PROJECT_STATE.md` — do not put it in the README or a baseline. **One
   exception (ADR-062, ADR-131):** per-ticket status lives in
   GitHub Issues (open tickets and active specs, ADR-172),
   `project-os/AVAILABLE_TICKETS.md` (unfinished legacy rows),
   `project-os/tickets/vXX-*.md` (release tickets, including finished ones),
   `project-os/tickets/known-issues.md` (tickets born from a Known Issue, ADR-134),
   `project-os/tickets/s004-orchestration-language.md` (S-004 tickets, ADR-159), and
   `project-os/tickets/s007-documentation-language.md` (S-007 tickets, ADR-164).
8. Canonical personas: Raka, Maya, Sinta, Dimas, Lara. The default language for conversation and work reports is **English**. King Rezi may request another language. Documents in `project-os/`, `product-discovery/`, and `context/` move to English in stages (ADR-163, S-007); until a file is translated in its own ticket it stays Bahasa Indonesia. New specs, tickets, and ADRs are written in English (ADRs from ADR-165 on). History (ADRs, tickets, finished specs, `CONVERSATIONS.md`) keeps its Bahasa Indonesia prose; only its document keywords are replaced, once, in a ticket of their own. A file is translated as one whole file in its own ticket, or not at all. The rule text for language lives only in this rule (ADR-160, ADR-163, ADR-165).
9. Do not commit / push unless King Rezi asks explicitly. Do not commit secrets (`.env.local`, credentials). Before commit/push: if HEAD is on `main` **or** `staging`, create a new branch first (`feature/<name>` or `fix/<name>`) — never commit directly to either of those two branches (CI-D03 flow: `feature/* → PR → staging → PR → main`).
10. **Product UI uses shadcn/ui** (ADR-097). **Every task King Rezi orders must
    be classified first**: UI/UX-related (touches a screen, visual component,
    layout, style, or a flow the user sees) or not.
    - If **UI/UX-related**: before writing code, check the Postific design
      artifact (artifact "Postific", pointer in `context/ctx-design.md`,
      read through the `Artifact` tool action `read`; ADR-140) for whether
      the relevant screen/component already has a design there. If it
      **does not**: **STOP**, tell King Rezi, and wait until the design is
      made and confirmed in the "Postific Design Review" gallery before
      continuing. If it exists but the element to implement is **ambiguous**
      (more than one shadcn/ui pattern is equally valid and the design has
      not locked a concrete pattern): **STOP**, ask King Rezi through
      `AskUserQuestion` with concrete options, do not guess (incident
      KI-054/KI-055, see `tickets/v07-astryx-shadcn-migration.md` § T-103).
    - If **not** UI/UX-related: continue as usual.
    - Before writing or changing a UI component, also read `apps/web/.claude/CLAUDE.md`
      and do not guess component names, props, or styling patterns. Before changing
      anything in the design artifact or adding a comparison control (toggle/switch
      between variants), read `.claude/skills/claude-design-scope-discipline/SKILL.md`
      first (incident ADR-052).
11. For a new Outstand capability: **do not** build a Fake adapter on the
    production path. `OUTSTAND_API_KEY` is required (`getOutstandAdapter()` throws
    when it is empty — ADR-119). Unit tests and use-case tests use a local double
    in the test file, not the production singleton.
12. MCP config and secret-read protection are two twin file pairs
    (`.mcp.json`/`.cursor/mcp.json`, `permissions.deny`/`.cursorignore`) that
    **must be changed together** — the detail and the reason are in
    `context/ctx-technical-context.md` (ADR-064).
13. A code change in `apps/` and `packages/` must have a ticket: a GitHub Issue
    for new work (ADR-172), or the existing entry in
    `project-os/tickets/` for legacy tickets (ADR-132). The ticket may be created in the same session
    before the first line of code. An open Known Issue has a ticket (ADR-132).
14. When product truth changes, write it in this order: `product-discovery/`,
    then `context/` only when its pointer changes, then `project-os/` (ADR,
    ticket, phase). Do not copy the same paragraph into all three.

## Stack & layout (quick recall)

- Runtime: **Bun** · App: **Next.js** (`apps/web`) · Shared: `packages/shared`
- Auth: **Better Auth** · ORM: **Prisma 7** · DB/Storage/Realtime: **Supabase**
- Social integration: **Outstand** (through an Anti-Corruption Layer), not a direct network SDK
- Architecture: **Modular Monolith + DDD** · domains in `apps/web/src/domains/`
- UI: **shadcn/ui** (ADR-097) · Tailwind as direct styling
- Deploy: **Railway** (web + cron) · CI: **GitHub Actions**
- Staging web: URL and deploy detail in `PROJECT_STATE.md` (KI-025).

Detail: `project-os/PROJECT_OVERVIEW.md`, `context/ctx-technical-context.md`, and `product-discovery/06-engineering/`.

## Working subagents

7 working subagents (Prabowo Feature Engineer, Mark UI Engineer, Neymar Product
Designer, Elon Backend Engineer, Ridwan Architecture Reviewer, Najwa QA
Engineer, Gibran Project Manager) are defined in `.claude/agents/*.md` —
Static Reference, read-only, changed only on an explicit request from King Rezi.
Usage guidance, orchestration rules, and the Domain → Subagent map are in
`.claude/agents/README.md`.

## Skills (`.claude/skills/`)

The only skill folder in this project is `.claude/skills/<name>/`.
The full rules (why, how to prevent duplication, naming `REFERENCE.md`
for a long vendor guide) are in `project-os/PROJECT_RULES.md`
under **Working Rules for AI Sessions** § Skills and subagents.

## Agent skills

### Issue tracker

GitHub Issues on `reziSaktiva/postific` (ADR-172). See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: `GLOSSARY.md` at the root; ADRs in `project-os/decisions/` (index `project-os/DECISIONS.md`). See `docs/agents/domain.md`.

## Agent skills

### Issue tracker

GitHub Issues on `reziSaktiva/postific` (ADR-172). See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: `GLOSSARY.md` at the root (created lazily); ADRs in `project-os/decisions/`. See `docs/agents/domain.md`.

## shadcn/ui workflow (ADR-097)

For every UI task in `apps/web`: read `apps/web/.claude/CLAUDE.md` first —
that document is the source of truth for the shadcn CLI/MCP workflow that
applies. Do not guess a command here.

## Working mode

See `Active Conversation Mode` in `PROJECT_STATE.md` for the current phase,
objective, allowed actions, and restrictions.

## Mapping task → read first, and after changing something

The "task → context/baseline" table and the "after changing something" checklist
are in `.claude/skills/project-os-navigator/SKILL.md` — do not duplicate them
here.

## Related

- Root setup: `README.md`
- Skills: `.claude/skills/`
- AI Context index: `context/README.md`
- Developer workflow (mermaid): `project-os/DEVELOPER_WORKFLOW.md`
