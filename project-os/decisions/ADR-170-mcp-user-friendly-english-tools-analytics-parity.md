## Decision ADR-170

### Title

The MCP becomes user friendly: English tool text and actionable errors, `get_analytics` mirrors Analyze, clearer consent, Settings and a "Connect your AI" setup guide (amends S-001 and ADR-138 wording; spec S-011)

### Status

**Accepted** (King Rezi's decisions in chat, 2026-12-03).

### Date

2026-12-03

### Context

The MCP (S-001, ADR-138, ADR-139) works, but its tool names, descriptions, schema text and error messages are in Bahasa Indonesia, `get_analytics` takes only `period` weekly or monthly, and there is no guide for connecting an AI client. Analyze was redesigned (ADR-169, S-010) with date presets, a channel filter, comparison against the previous range, Top 5 posts, a channel table and Followers; the MCP does not expose any of it.

### Decision

1. **Tool-facing text is English:** tool descriptions, input schema descriptions, error messages and notes returned to AI clients. Tool names and output field names do not change (no break for connected clients).
2. **Tool quality for AI clients:** every tool states when to use it and what it returns, schemas carry examples, every error says what to fix, the server sends instructions at initialize, and tools carry read-only or write hints.
3. **`get_analytics` mirrors Analyze v1:** range (7 days, 30 days, month to date, last month, custom dates), channel filter, change against the previous range, per-channel table, top posts, and followers and Instagram extras when that data exists. It reuses the T-321 range read model; no new storage. `period` weekly or monthly stays accepted as an alias for compatibility.
4. **UI work** (consent screen wording, Settings → AI clients, a new "Connect your AI" guide) follows `AGENTS.md` rule 10: the design is checked in the Postific artifact first. The guide has no design yet, so it waits for a design King Rezi confirms.
5. **Delivery:** spec S-011, tickets T-336 to T-341 in `tickets/v05-mcp-server-mvp.md`.

### Reason

AI clients pick and call tools from the text they are given; English text and examples make the first call right more often. Analyze is the only place with performance numbers (ADR-168), so an AI that cannot read the same view gives answers that disagree with the page.

### Alternatives Considered

| Option                                                 | Why not                                                                               |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Keep Bahasa Indonesia                                  | Weaker tool selection with most AI clients; Analyze copy is already English (ADR-169) |
| Rename tools                                           | Breaks connected clients and saved prompts                                            |
| Only add a range and channel filter to `get_analytics` | Leaves out top posts and the channel table that Analyze shows                         |

### King Rezi's answers

| #   | Question        | Answer                                                                         |
| --- | --------------- | ------------------------------------------------------------------------------ |
| Q1  | Scope           | Analyze parity, tool quality, consent flow, Settings, setup guide (2026-12-03) |
| Q2  | Tool language   | English (2026-12-03)                                                           |
| Q3  | Analytics depth | Mirror Analyze v1 (2026-12-03)                                                 |
| Q4  | Sequencing      | New tickets now, in parallel with T-189 and T-193 (2026-12-03)                 |
