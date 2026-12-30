# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the label strings used in this repo's issue tracker (`reziSaktiva/postific`).

The labels are applied by `/triage`, `/to-tickets` and `/to-spec`, or by hand. Issues from King Rezi and from agents are both triaged (ADR-176); tickets from `/to-tickets` are not. The category labels are `bug` and `enhancement`.

| Label in mattpocock/skills | Label in our tracker | Meaning                                                |
| -------------------------- | -------------------- | ------------------------------------------------------ |
| `needs-triage`             | `needs-triage`       | Raw issue, not checked yet                             |
| `needs-info`               | `needs-info`         | Waiting for more information                           |
| `ready-for-agent`          | `ready-for-agent`    | Meets the four conditions for ready (ADR-176)          |
| `ready-for-human`          | `ready-for-human`    | Needs King Rezi, a design gate or a manual step (HITL) |
| `wontfix`                  | `wontfix`            | Will not be actioned (GitHub default label)            |

Extra Postific labels: `blocked` (waiting on another ticket or an external dependency) and `spec` (an issue that holds or links a spec). The `wayfinder:*` labels are created by `/wayfinder` when first used.

When a skill mentions a role (for example "apply the AFK-ready triage label"), use the corresponding label string from this table.
