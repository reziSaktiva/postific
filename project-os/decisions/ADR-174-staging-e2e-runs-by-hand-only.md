## Decision ADR-174

### Title

The staging E2E workflow runs by hand only (`workflow_dispatch`), after the Railway deploy succeeds (amends ADR-149, ADR-150, ADR-151; CI-D06, CI-D07)

### Status

**Accepted** (King Rezi approved in chat, 2026-12-22).

### Date

2026-12-22

### Context

ADR-150 moved the trigger from `push` to `staging` to `pull_request` to `main`, on the premise that Railway "Wait for CI" does not wait for a pull request run. That premise does not hold while the promotion PR is open and `staging` gets a new commit: the run attaches its check to that commit, Railway holds the deploy until the checks finish, and the run waits for the deploy. It happened twice on PR #384 (runs 50776197143 and 50794005238): the wait timed out after 20 minutes and the deploy was recorded as failed.

### Decision

1. `.github/workflows/e2e-staging.yml` has one trigger, `workflow_dispatch`. No automatic trigger runs it.
2. It is run by hand on `staging` after the Railway deploy of the `staging` tip is `success` (`gh workflow run e2e-staging.yml --ref staging`). The workflow still checks the deployment status of that commit before the tests.
3. A green run is expected before the `staging` to `main` merge. GitHub does not enforce it: the required check stays deferred to MVP public launch (ADR-151, T-088.1).
4. The staging secrets, including the opt-in write tests (`E2E_MCP_*`, `DATABASE_URL`), apply to every run, since every run is manual.
5. All other decisions of ADR-149 are unchanged.

### A required check later (T-088.1)

A required check named `E2E staging` is read on the head commit of the `staging` to `main` PR, which is the `staging` tip. With a manual trigger the PR would stay blocked until someone dispatches a run on `staging` for that commit, and a new commit needs a new run. It is **not yet proven** that GitHub accepts the check run of a `workflow_dispatch` run for a required check on a PR; T-088.1 proves it on a test PR first. If it does not, the job reports a commit status on that SHA (`statuses: write`) and branch protection requires that status instead.

### Reason

- Nothing runs on its own, so Railway has no run to wait for that itself waits for Railway.
- "Wait for CI" keeps holding the staging deploy for the Quality gates.

### Alternatives Considered

| Option                            | Why not                                                                                                      |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Turn off "Wait for CI" in Railway | Quality gates would no longer hold the staging deploy                                                        |
| Longer wait timeout               | It is a deadlock, not slowness                                                                               |
| `deployment_status`               | Rejected in ADR-150 because the file had to be on `main`; not re-evaluated here. King Rezi chose manual runs |

### Risks

- A promotion can be merged without an E2E run until T-088.1 is done.
- A run dispatched before the deploy finishes can hold that deploy again; wait for `success` first.
