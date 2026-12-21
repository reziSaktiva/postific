# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the label strings used in this repo's issue tracker (`reziSaktiva/postific`).

The `triage` skill is **not installed**: King Rezi writes every issue, so nothing is triaged. The labels below are applied by hand or by `/to-tickets` and `/to-spec`.

| Label in mattpocock/skills | Label in our tracker | Meaning                                                       |
| -------------------------- | -------------------- | ------------------------------------------------------------- |
| `needs-triage`             | not created          | Not used. Create it only if `triage` is installed later.      |
| `needs-info`               | `needs-info`         | Waiting for more information                                  |
| `ready-for-agent`          | `ready-for-agent`    | Fully specified, ready for an AFK agent                       |
| `ready-for-human`          | `ready-for-human`    | Needs King Rezi, a design gate or a manual step (HITL)        |
| `wontfix`                  | `wontfix`            | Will not be actioned (GitHub default label)                   |

Extra Postific labels: `blocked` (waiting on another ticket or an external dependency) and `spec` (an issue that holds or links a spec). The `wayfinder:*` labels are created by `/wayfinder` when first used.

When a skill mentions a role (for example "apply the AFK-ready triage label"), use the corresponding label string from this table.
