## Decision ADR-175

### Title

The account's own comment carries no status, and a mixed channel selection leaves Instagram out of the Impressions tile (amends KSP-06, ADR-157; applies ADR-169 addendum point 5)

### Status

**Accepted.** The comment rule is King Rezi's decision in chat ("No status badge", 2026-12-29). The tile rule follows ADR-169 addendum point 5, already accepted.

### Date

2026-12-29

### Context

The T-329 staging pass found the account's own reply counted as a comment waiting for a reply (#410), and Views always empty for Instagram (#408). The Engage design has no state for a comment the account wrote itself.

### Decision

1. The account's own comment has no status badge and no status actions, is not counted as waiting or to handle, and matches no status filter. It stays in the list and in the comment total. It is derived from the handles when read, so no migration or backfill is needed.
2. With only Instagram selected the tile reads Views. A selection that mixes Instagram with other channels reads Impressions and leaves Instagram out, so views and impressions are never added together. An Instagram row stores Instagram's own views or nothing, never another network's number.

The rules as product behavior are in `product-discovery/04-ux/key-screen-patterns.md` (KSP-06, KSP-07-F03).

### Considered Options

- A separate badge for own comments, or keeping the stored status on show: not chosen, the design has no such state.
- Adding Instagram views into Impressions in a mixed selection: rejected by ADR-169 addendum point 5.

### Consequences

- A tile in a mixed selection is smaller than the sum of the per-channel rows, because those rows still show an Instagram channel's views in the same column.
