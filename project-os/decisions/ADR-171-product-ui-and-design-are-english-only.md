## Decision ADR-171

### Title

Product UI and the Postific design artifact are English only; no Bahasa Indonesia in screens, design cards or the review gallery (amends ADR-163 scope for UI; spec S-012)

### Status

**Accepted** (King Rezi's hard directive in chat, 2026-12-03).

### Date

2026-12-03

### Context

ADR-169 and ADR-170 already set English for Analyze and the MCP. Other screens, the app code copy, the design artifact and the UX baseline (`product-discovery/04-ux/`) still carry Bahasa Indonesia. On 2026-12-03 Neymar translated the whole Postific design artifact and the Design Review gallery to English on King Rezi's order, so the app code and the baseline now lag the design.

### Decision

1. **All user-visible copy is English**: screens, dialogs, errors, toasts, empty states, aria-labels, and the same text in the Postific design artifact and the Design Review gallery. No new Bahasa Indonesia.
2. **The artifact is the visual source of truth (ADR-140)**; the app code and `04-ux/` are aligned to it, in this order: artifact (done 2026-12-03), `04-ux/` and `design-tokens.md` copy, then app code by area (spec S-012).
3. **Facts stay as they are:** the Asia/Jakarta (WIB) time zone and the Indonesia time zone group are product facts, not copy.
4. **Artifact names and gallery ids** that contain Indonesian words (`ScreenPublishRedesain`, `ScreenDraftEditorRedesain`, `ScreenPlatformIconsResmi`, `publish-redesain`, `draft-editor-redesain`, `platform-icons-resmi`) are renamed to English.
5. **Not changed by this ADR:** the language of conversation and work reports (`AGENTS.md` rule 8) and of project documents (ADR-163, S-007).

### Reason

One language removes mixed screens, makes the design and the code the same text, and matches the direction already taken for Analyze and the MCP.

### Alternatives Considered

| Option                               | Why not                                                 |
| ------------------------------------ | ------------------------------------------------------- |
| Translate only the MCP screens       | Leaves mixed-language screens next to each other        |
| Add i18n with Indonesian and English | Not asked for; extra cost with no second language owner |

### King Rezi's answers

| #   | Question                        | Answer                               |
| --- | ------------------------------- | ------------------------------------ |
| Q1  | Language of design and UI       | English only, hard rule (2026-12-03) |
| Q2  | Artifact scope                  | Whole artifact (2026-12-03)          |
| Q3  | Rename Indonesian names and ids | Yes, "fix those things" (2026-12-03) |
