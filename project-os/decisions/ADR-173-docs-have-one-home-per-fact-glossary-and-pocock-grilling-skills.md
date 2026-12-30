## Decision ADR-173

### Title

Each fact has one home; `GLOSSARY.md` holds the domain vocabulary; Pocock's `grilling`, `domain-modeling`, `to-spec`, `to-tickets`, `diagnosing-bugs` and `pr` skills are added and replace `proactive-clarification`; doc consistency is checked by a script (amends ADR-064, ADR-172)

### Status

**Accepted — Amended by ADR-176 (2026-12-30)** (King Rezi approved in chat, 2026-12-21).

### Date

2026-12-21

### Context

The same fact can live in `product-discovery/`, `context/` and `project-os/`, so keeping the layers consistent took manual runs of the `docs-consistency-audit` skill. `AGENTS.md` already promised a `GLOSSARY.md` that did not exist. `project-os-navigator` (354 lines) repeated much of `AGENTS.md`. ADR-172 added Matt Pocock's `implement`, `implement-spec`, `tdd` and `code-review` skills; his grilling, domain and ticket skills overlap the older `proactive-clarification` skill and the docs, spec, ticket flow of ADR-131.

### Decision

1. **One home per fact.** `product-discovery/` holds product truth. `context/` holds short AI orientation that points to it. `project-os/` holds process, decisions and history. A fact is written once and the other layers link to it (AGENTS.md rule 14 still sets the order).
2. **Glossary.** `GLOSSARY.md` at the repo root holds the domain vocabulary in the format of `.claude/skills/domain-modeling/GLOSSARY-FORMAT.md`. ADRs stay in `project-os/decisions/` with the index in `DECISIONS.md`; the repo does not use `docs/adr/`.
3. **Skills.** `grilling`, `domain-modeling`, `to-spec`, `to-tickets`, `diagnosing-bugs` and `pr` are copied from Matt Pocock's repo into `.claude/skills/` (copies, as in ADR-172). `proactive-clarification` is removed and `grilling` replaces it, including the references to it from `AGENTS.md`, the agents and the other skills. `prototype`, `wizard`, `research` and `codebase-design` are already in the repo from `staging`; they are kept but not adopted into the project flow (no pointer to them from `AGENTS.md` or the navigator).
4. **Navigator.** `project-os-navigator` becomes a router: read cascade, task-to-document table and the after-changing-something checklist. Session hygiene and housekeeping rules move to `PROJECT_RULES.md`.
5. **Automated checks.** `bun run docs:check` also checks that every ADR file has one row in the `DECISIONS.md` index with no numbering gaps, and that live documents do not name a removed skill (list in `scripts/docs/check.ts`). The removed-skill check skips history files, `AVAILABLE_TICKETS.md`, and any line that says the skill was `replaced`, `removed` or `retired`. The ticket counter may be above max file ID + 1 (open tickets are Issues, ADR-172) but never below it; the spec counter must match exactly. The check runs in `lefthook` pre-commit when a Markdown file or a file under `scripts/docs/` is staged, and in CI. A check for stale ticket references is not added now; it needs the Issues-versus-legacy split to settle first and gets its own ticket.
6. **Audit skill.** `docs-consistency-audit` stays as an on-demand skill only, for example after a large translation. It is no longer a routine step.
7. **Unchanged.** The form of address King Rezi, the 5 Magic Words, the gates of ADR-172 item 6, and `work-report-simple`, `review-work` and `claude-design-scope-discipline`.
8. **Out of scope.** Restructuring or translating `product-discovery/`, `context/` and `project-os/` files becomes separate tickets, so it does not collide with S-007.

### Reason

Fewer duplicated facts means less to audit. A script checks the rest on every commit instead of a person on a schedule. A glossary gives tickets, specs and agents the same words. Matt Pocock's skills already use the glossary and ADRs, so adopting them removes an overlapping home-made skill.

### Alternatives Considered

| Option                                | Why not                                                |
| ------------------------------------- | ------------------------------------------------------ |
| Keep routine `docs-consistency-audit` | Manual and tiring; drift is found late                 |
| Only Pocock's docs skills, no script  | No safety net for about 2,500 lines of `project-os/`   |
| Move ADRs to `docs/adr/`              | About 170 ADRs and many links would change for no gain |
| Restructure every layer in one go     | Collides with S-007 and is too large for one change    |

### Risks

- A check script can fail on an old document that was never consistent; known old cases go in a baseline file, as `english-ui-guard.baseline.json` does.
- The Pocock skill copies can drift from upstream; they are updated only after review (same as ADR-172).
