## Decision ADR-176

### Title

Matt Pocock's flow is the one way of working: `triage` makes issues ready, new issues use only their GitHub number, an issue closes when its code is merged to `staging`, and the named subagents run on request (amends ADR-063, ADR-131, ADR-153, ADR-161, ADR-172, ADR-173)

### Status

**Accepted** (King Rezi approved in chat, 2026-12-30). Dropping the `S-NNN` number for new specs (point 7) was confirmed in a second round the same day.

### Date

2026-12-30

### Context

King Rezi reported that issues are hard to finish and that some are started before their decisions are made. A check of the 23 open issues on 2026-12-30 found:

- 13 carried `ready-for-agent`, but several could not be finished by an agent: they waited for a manual step by King Rezi, for production traffic, or had no end.
- 21 were only a link to a long ticket file, so the remaining work and the decisions were not in the issue.
- Several had finished code on `staging` and stayed open for leftover proof, although ADR-161 already says such items move to a verification ticket.
- `Closes #N` did not close issues at the merge. PRs merge into `staging`, and GitHub acts on that keyword only for the default branch, `main`.

ADR-172 and ADR-173 added most of Matt Pocock's skills but not `triage`, the step that makes a raw issue ready. Two ways of working ran side by side: his flow, and the older mandatory chain of named subagents (ADR-063).

### Decision

1. **One flow.** Matt Pocock's flow is the only one. The table is in `project-os/PROJECT_RULES.md` § Working a ticket.
2. **Skills added.** `triage`, `ask-matt`, `handoff`, `retro` and `writing-for-agents` (which `retro` calls) are copied from `mattpocock/skills` at commit `558baad3` into `.claude/skills/`, as in ADR-172. `teach` is not added.
3. **Ready means ready.** `ready-for-agent` is allowed only when no decision is open, any design it needs is approved, nothing blocks it, and an agent can meet every acceptance item. A raw issue starts as `needs-triage`. Tickets from `to-tickets` skip triage.
4. **A decision missing during `implement`.** The skill stays as Pocock wrote it. The project rule is: build only `ready-for-agent` issues; when a decision is missing, stop, ask King Rezi, and save the answer in the issue. Without an answer the issue goes to `needs-info`.
5. **The issue is self-contained.** It holds the remaining work, the decisions and the acceptance list, in English. A link to a ticket file is background only.
6. **Closing.** An issue closes when its code is merged to `staging`. The agent closes it by hand after the merge, because `Closes #N` works only for `main`. Leftover manual checks move to one shared "Staging checks" issue. A failed check becomes a new bug issue; the old issue stays closed.
7. **Numbers.** New issues and specs use only their GitHub number. The old series end at issue #419 and `S-013`. Old IDs keep their meaning.
8. **Subagents.** General helpers and the `code-review` skill are the default. Prabowo, Mark, Elon, Ridwan, Najwa and Gibran run only when King Rezi asks. Neymar still does all design work.
9. **Order of work.** Finish one issue or spec before starting another: urgent bugs, then work already started, then new work. A spec may build several of its own tickets at once.
10. **Old queue.** `AVAILABLE_TICKETS.md` is retired (2026-12-30, after the open issues were cleaned up). The page stays as a short pointer because finished tickets link to it.
11. **Security.** An unfixed security hole goes in a private GitHub security advisory, not in an issue and not in a file of this public repo.

Unchanged: the design gate (`AGENTS.md` rule 10), King Rezi's permission for a shared-database migration (ADR-081) and for a merge to `staging`, the E2E rule for feature tickets (ADR-149), and the commit and push rule (rule 9).

### Reason

- An issue that is ready before coding can be finished in one run. Nine issues written directly in GitHub (#386, #388, #391, #393, #395, #407 to #410) had a clear problem and finish, and each closed within a day.
- Closing at the merge keeps the open list equal to the work that is left.
- One flow is less to remember than two, and `code-review` already checks standards and spec.
- A counter in a file needs a commit for every new issue; GitHub numbers need none.

### Alternatives Considered

- **Change Pocock's `implement` skill to add the decision check.** Rejected: a changed copy is harder to update. The rule lives in the project rules.
- **Keep the mandatory subagent chain next to Pocock's flow.** Rejected: two sets of steps for every issue.
- **Close only after proof on staging.** Rejected, as in ADR-153: finished work hides what is really left.

### Risks

- A closed issue means the code is done, not that everything is proven on staging. The "Staging checks" issue must really be worked through.
- The six named subagents carried project knowledge that a general helper must now get from the issue, `AGENTS.md` and `context/`.
- Text removed from this public repo stays readable in its git history.
