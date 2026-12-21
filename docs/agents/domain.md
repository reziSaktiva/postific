# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase. Single-context repo.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root, if it exists. It does not exist yet; `/domain-modeling` creates it when terms get resolved.
- **ADRs in `project-os/decisions/`** (one file per ADR, `ADR-NNN-*.md`), with the index in **`project-os/DECISIONS.md`**. Read the ADRs that touch the area you are about to work in. This repo does not use `docs/adr/`.
- For product behavior and UX, `product-discovery/` and `context/` (see `AGENTS.md`, Source of Truth).

If a file does not exist, **proceed silently**. Do not flag its absence and do not suggest creating it upfront.

## Where new records go

- A new ADR goes in `project-os/decisions/ADR-NNN-short-title.md` and gets a row in `project-os/DECISIONS.md` (next number: see that index). Follow `.claude/skills/domain-modeling/ADR-FORMAT.md` for the idea of what deserves an ADR, but keep this repo's section layout (copy the latest ADR).
- A new baseline change needs an ADR first (`AGENTS.md`, hard rule 2).
- A glossary goes in `GLOSSARY.md` at the root, in the format of `.claude/skills/domain-modeling/GLOSSARY-FORMAT.md`.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a test name), use the term as defined in `GLOSSARY.md` once it exists. Until then, use the project's own words from `product-discovery/` and `project-os/`, including the canonical personas (Raka, Maya, Sinta, Dimas, Lara).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-081 (shared database for staging and local), but worth reopening because…_
