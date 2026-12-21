# PROJECT OVERVIEW

## Metadata

| Field | Value |
| --- | --- |
| Project Name | Postific |
| Version | 0.1.0 |
| Status | Active |
| Owner | Rezi |
| Last Updated | 2026-12-21 |

---

# Orientation

Postific is a web-based Social Media Management platform: a modern alternative to Buffer, with social integrations through the Outstand API. This file is a short orientation and a pointer list; it holds no product truth.

- Vision, goals, and target users: `../product-discovery/01-business/product-vision.md`, `../product-discovery/01-business/target-market.md`.
- MVP scope and supported platforms: `../product-discovery/02-product/mvp-definition.md`, `../product-discovery/02-product/product-scope.md` (ADR-037, ADR-138).
- Bounded Contexts and architecture: `../product-discovery/05-architecture/domain-model.md`.
- Technology stack: `../product-discovery/06-engineering/README.md`.
- Working principles: Documentation First, Business First, Domain-Driven Design, Maintainability over Complexity.

---

# Developer Profile & Working Preferences

This section documents who works on this project and what their working preferences are, so the AI Assistant can collaborate consistently without having to be told again every session.

Unlike the other sections of this document, this section **may grow** over time whenever a new preference is found in a working session — but it must still record only preferences that have been **confirmed**, not assumptions.

**Profile:**

- Solo developer (Rezi) — there is no other team at the moment.
- Builds this project while writing the documentation in parallel (Documentation First).

**Confirmed Working Preferences:**

- The language of communication and documentation follows `AGENTS.md` rule 8.
- Structural changes (folders, paths, rules) must be executed completely until all related documents are consistent — never left half-done.
- Every inconsistency the AI finds must be stated explicitly to the user, not ignored or silently fixed.
- Prefers a tidy, unambiguous documentation structure over speed — good documentation is considered more important than coding right away.
- Open to re-discussing documentation decisions (governance, document classification) if a long-term inconsistency risk is found.

**How to Add a New Entry:**

If a working session reveals a new preference (e.g. code review style, how decisions are approved, communication habits), add it as a new bullet above. Do not delete old entries unless the user explicitly states that preference no longer applies.

---

# Related Documents

→ ARCHITECTURE_OVERVIEW.md
→ PROJECT_STATE.md
→ PROJECT_RULES.md
→ DECISIONS.md
→ ../context/ctx-design.md
→ ../product-discovery/README.md
→ ../product-discovery/01-business/README.md
→ ../product-discovery/02-product/README.md
→ ../product-discovery/04-ux/README.md
→ ../product-discovery/05-architecture/README.md
→ ../product-discovery/06-engineering/README.md
→ ../product-discovery/06-engineering/design-tokens.md
