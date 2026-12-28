/**
 * Plain-language titles of the MCP scopes (T-338, T-339), shared by the
 * consent screen and Settings → Account → AI clients. Keyed by the logical
 * scope name (ADR-138). `publish` and `reply` are deferred and never shown.
 */
export const MCP_SCOPE_TITLES = {
  read: "View workspace data",
  draft: "Create and edit drafts, add media",
  schedule: "Schedule posts",
} as const;
