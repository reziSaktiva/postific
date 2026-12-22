## Decision ADR-172

### Title

Open tickets and active specs move to GitHub Issues; wave-plan and wave-work are replaced by Matt Pocock's `implement` and `implement-spec` skills (amends ADR-131, ADR-132, ADR-134, and ADR-153 and ADR-161 for wave wording only, and supersedes the S-003 orchestration choice of 2026-11-02)

### Status

**Accepted** (King Rezi approved in chat, 2026-12-21). The 28 open tickets and three active specs (S-010 to S-012) were posted as GitHub Issues #341 to #371 on the same day.

### Date

2026-12-21

### Context

Tickets live in `project-os/AVAILABLE_TICKETS.md` and `project-os/tickets/`, and specs live in `project-os/specs/`. The wave skills (`wave-plan`, `wave-work`) read those files. On 2026-12-21 King Rezi decided to use Matt Pocock's skills (github.com/mattpocock/skills, MIT), whose `implement-spec`, `to-spec` and `to-tickets` expect an issue tracker with blocking links. The repo `reziSaktiva/postific` is **public**, has Issues enabled, and has no issues yet.

### Decision

Amends: ADR-131, ADR-132, ADR-134, and ADR-153 and ADR-161 (wave wording only; the Done (code) and Verified (staging) ladder is unchanged).

1. **Tracker:** GitHub Issues on `reziSaktiva/postific` holds open tickets and active specs. New tickets are issues. The global ID stays `T-NNN` in the issue title so existing references keep working; the next ID stays in `AVAILABLE_TICKETS.md` until that file is retired.
2. **What moves:** tickets that are not started (⏳) or in progress (🟡), and specs still being worked on (S-010, S-011, S-012). Done tickets, finished specs, ADRs and `DECISIONS.md` stay in the repo as files and are history.
3. **Labels:** `ready-for-agent` (AFK), `ready-for-human` (HITL), `needs-info`, `blocked`, plus the spec id as a label (for example `S-010`). Dependencies use GitHub's "blocked by" links, replacing the **Depends** field.
4. **Public repo rule:** nothing with secrets, keys, account IDs, customer data, or an unfixed security hole is posted as a public issue. Those stay in the ticket files or in GitHub private security advisories until fixed. KI-110 (T-312) is such a case.
5. **Skills:** `wave-plan` and `wave-work` are removed. `implement`, `implement-spec`, `tdd` and `code-review` from Matt Pocock's repo are added under `.claude/skills/`, copied (not the auto-updating plugin) so an upstream rename cannot reach the agents without a review.
6. **Gates that stay (Pocock's skills do not enforce them):** a migration to the shared database (ADR-081) and a merge to staging need King Rezi's direct permission in chat. Done (code) versus Verified (staging) (ADR-153, ADR-161) is kept as a convention in the issue and PR text. AGENTS.md rules 9, 10 and 12 still apply to every lane.
7. **Transition:** `AVAILABLE_TICKETS.md` is no longer extended once the open tickets are in Issues, and shrinks as old rows finish. T-185 (dry-run of the wave skills) is closed as obsolete.

### Reason

The skills King Rezi chose work through an issue tracker. Moving open work there removes hand-edited table drift and lets a PR close its issue. Keeping ADRs, finished tickets and finished specs as files keeps decisions versioned and reviewable.

### Alternatives Considered

| Option                                    | Why not                                                                  |
| ----------------------------------------- | ------------------------------------------------------------------------ |
| Keep ticket files and adapt Pocock skills | Needs an adapter for blocking links and labels; more custom code to own |
| Move every ticket and spec, done included | About 350 tickets of history as noise, with no value to agents           |
| Keep wave-plan and wave-work              | King Rezi chose to replace them                                          |

### Risks

- Pocock's skills have no migration or staging gate; the gates in item 6 depend on the agent following `AGENTS.md` and the navigator.
- Issues are not versioned in git and are not reviewed through a PR.
- The repo is public, so every issue is readable by anyone.

### King Rezi's answers

| #   | Question                              | Answer                                       |
| --- | ------------------------------------- | -------------------------------------------- |
| Q1  | Tickets to move                       | Not started + in progress, skip security     |
| Q2  | Where specs live                      | Active specs as issues, finished as files    |
| Q3  | Order                                 | ADR and labels first, then a dry run         |
| Q4  | Public repo OK for issue text         | "Its fine" (2026-12-21)                      |
