## Decision ADR-169

### Title

Analyze follows the Buffer Insights pattern: one page with date presets and a channel filter kept in the URL, summary tiles with change against the previous range, Top 5 posts, a channel table, a posts chart, rule-based Weekly Takeaways, and CSV export (amends KSP-07; spec S-010)

### Status

**Accepted** (King Rezi's decisions in chat, 2026-12-01). Followers and per-platform metrics (Phase B) were not accepted here; they are accepted in the addendum below (2026-12-01), after the Outstand data check (T-320). The design `ScreenAnalyzeRedesign` was confirmed by King Rezi in the Postific Design Review gallery on 2026-12-01 (`AGENTS.md` rule 10); code may start per the tickets in S-010.

### Date

2026-12-01

### Context

Analyze (`/analyze`, KSP-07, T-043 to T-047) has two tabs, Overview and Reports, and a Weekly/Monthly select. Both tabs read weekly or monthly snapshots and rolling windows. There are no flexible date ranges, no channel filter, no chart, no Takeaways, and the only export is one CSV of the comparative report. After ADR-168 removed Home, Analyze is the only screen with performance numbers.

Buffer retired its Analyze product on 2026-10-07 and replaced it with Insights. On 2026-12-01 the logged-in Insights page was read with REA (Team plan, four channels), together with Buffer's public Insights page and two help-center articles. What it shows on one page: date presets (7 days, 30 days, Month to date, Last month, Custom) with a "Compared to" range; Summary tiles with a change badge and a definition button per tile; a channel filter that is the only filter, kept in the URL; Top 5 posts with a Reactions or Comments toggle and "View comments" and "Duplicate post"; a per-channel table with changes and a "View More" link; Followers and Posts charts; Weekly Takeaways cards with action buttons; and an Export menu (CSV, Markdown, PDF, chart images). Buffer's own articles say demographics and best-time-to-post are not in Insights and its custom report builder was removed. The logged-in "Save current view" and the metric info popovers were not read.

What our data supports today: `analytics_post_metrics` stores impressions, reach, likes, comments, shares and clicks per post and account, and `analytics_workspace_snapshots` stores weekly or monthly totals. Nothing stores followers or any daily series. The Outstand adapter reads `GET /v1/social-accounts/{id}/metrics` and keeps only post count, reach and engagement counts; whether Outstand returns followers, history, or per-platform metrics (views, saves, watch time) has not been checked.

### Decision

1. **Analyze becomes one page in the Buffer Insights pattern**; the Overview and Reports tabs are merged. The period comparison and account comparison from T-045 stay, as part of the main page.
2. **Date presets** replace Weekly/Monthly: 7 days, 30 days, Month to date, Last month, Custom (default 30 days). Every range shows its dates and a "Compared to" range of equal length ending the day before it starts. Days follow the user's time zone (ADR-146).
3. **One filter, by channel** (multi-select, searchable, Select all). The preset, custom range and channel selection are kept in the URL so a view can be bookmarked, shared and survives a refresh. No other filter in this ADR.
4. **Summary tiles:** Posts, Reach, **Impressions**, **Reactions** (our stored likes; the label follows Buffer), Comments, Eng. Rate. Each has a change badge and a definition button. A tile with no data says "No data yet", never 0.
5. **Top 5 posts** by Reactions or Comments, with "View comments" (to Engage) and "Duplicate post" (to the Draft Editor). The existing sortable Post Performance table **stays** below it (nothing is removed).
6. **A channel table** replaces Account Overview, with per-metric change and a "View More" link that applies that channel as the filter. **A posts-per-channel stacked bar chart**, built from published posts.
7. **Weekly Takeaways:** up to 3 rule-based cards about the last 7 days, each with a button that goes to the place to act. No AI call, no rating in v1. They say nothing when there is no data.
8. **Export as CSV** of the current view, built in the browser. PDF export is a later, separate decision.
9. **Ranges are computed live from post metrics.** Daily rollup tables are added only if a large workspace proves slow.
10. **All Analyze copy is in English** (matches the Notifications panel, ADR-166 addendum).
11. **Followers (Phase B) waited for the Outstand data check.** The check (T-320) is done and the scope is set in the addendum at the end of this ADR (2026-12-01).
12. **Delivery:** spec S-010. Design first (Neymar makes `ScreenAnalyzeRedesign`; King Rezi confirms it in Postific Design Review), then tickets in the order in S-010, per `AGENTS.md` rules 10 and 13.

### Reason

Maya's weekly review (KSP-07) needs to answer "what changed and what should I do next" without leaving the page. Flexible ranges, a filter that survives a refresh, a change badge on every number, and Takeaways with action buttons do that, and Buffer's own retirement of its report builder shows that depth beyond this is not needed to get there. Most of it needs no new data. Followers and per-platform metrics are the only parts that do, so they are separated until the data is known.

### Alternatives Considered

| Option                                             | Why not                                                                                          |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Keep the Overview and Reports tabs and add presets | Keeps two places for the same comparison; Buffer shows the comparison on every tile              |
| Add more filters now (platform, post type, tag)    | Buffer ships only a channel filter; our post-type data is not proven (T-132 covers imports only) |
| Commit to Followers in this ADR                    | Outstand's follower data is unverified; a table built on a guess may be wrong                    |
| Daily rollups before any UI                        | Extra table and sync work before any evidence that live queries are too slow                     |
| AI-written Takeaways                               | Cost and wrong-advice risk with no data to base them on; rules are testable                      |
| Replace Post Performance with Top 5 only           | Would remove a view Analyze has today                                                            |

### King Rezi's answers

| #   | Question               | Answer                                                       |
| --- | ---------------------- | ------------------------------------------------------------ |
| Q1  | Metric names           | Reactions, with Impressions shown next to Reach (2026-12-01) |
| Q2  | UI language            | English (2026-12-01)                                         |
| Q3  | Post Performance table | Keep it below Top 5 (2026-12-01)                             |
| Q4  | Followers scope        | Decide after the Outstand data check (2026-12-01)            |
| Q5  | Range data             | Live from post metrics (2026-12-01)                          |
| Q6  | Next step              | Write the spec, then this ADR (2026-12-01)                   |

### Consequences

- KSP-07 in `product-discovery/04-ux/key-screen-patterns.md` is amended; its period and account filters become the preset bar and the channel filter. The first ticket rewrites the section to match the confirmed design (done in T-322, 2026-12-02, which also removed the amendment marker).
- The Reports tab (T-045) and the Weekly/Monthly select disappear from the UI; the weekly and monthly snapshots keep serving MCP `get_analytics` and other readers.
- Analytics and publishing read queries gain a `{ start, end, channelIds }` shape with integration tests, and the Analyze entry points validate URL state.
- Any new table (Phase B) needs the migration review path of ADR-141 and ADR-167 for RLS, and its own addendum here.

### Addendum 2026-12-01: Phase B scope (after the Outstand data check, T-320)

The check read Outstand's public API spec and called `get_account_metrics` for the four channels connected on Cook It Real Good (Facebook, Instagram, TikTok, YouTube). Result and numbers are in T-320. King Rezi decided:

1. **Followers tile and section are built.** We capture `followers_count` once a day for every connected account, starting the day the capture is switched on, with no backfill before that. Outstand returns one current number per account and no history. The Followers tile shows change against the previous range once two days exist, and "No data yet" before.
2. **A new table is accepted:** one row per connected account per day, written by the existing analytics sync through the analytics repository only, with RLS through the migration review path of ADR-141 and ADR-167. Shared types go in `packages/shared`.
3. **Growth view is Instagram only.** Instagram returns gained, lost and daily new followers for a range; Facebook, TikTok and YouTube return nothing like it. Growth shows only when the selected channels are Instagram, and the design must show that state before the UI ticket starts.
4. **Per-channel extras are Instagram only.** With exactly Instagram selected, Summary adds Views, Shares, Saves and Stories, and Top 5 shows the post type. Facebook, TikTok and YouTube show the same tiles as the multi-channel view.
5. **Impressions are labelled per channel.** Facebook returns impressions; Instagram returns views instead (Meta's change). The tile says which it shows and never mixes them silently.
6. **TikTok and YouTube follower counts** are current snapshots, which suits the daily capture; their engagement numbers are lifetime totals and are not used for ranges.
7. **Known gap, outside this addendum:** our adapter sums likes, comments, shares, reposts and quotes, so a Facebook page counts 0 engagements (Facebook returns `post_engagements`). T-333 records it.

### Addendum 2026-12-01 (2): Accounts tile, Posts count rule, English empty states

Found by the docs consistency audit; decided by King Rezi.

1. **An Accounts tile stays in Summary** (amends decision 4). Today's Analyze shows "Akun" (active connected accounts), and ADR-168 relied on Analyze keeping every number Home showed. The tile shows the count of active connected channels now; it has no change badge, because it is a count and not a range value. It is a design addition; King Rezi confirmed it in Postific Design Review on 2026-12-01.
2. **The Posts tile counts one per post and channel**, as Analyze does today (ADR-136): one post sent to three channels counts 3, so the channel table adds up to the tile.
3. **Empty states and every other Analyze string are English** (decision 10 applies without exception). The confirmed design is already fully English; the Bahasa text ("Belum ada data analytics." and others) is in today's product code, so the page-frame ticket replaces it.
4. **The empty states get a "Create your first post" button** (King Rezi, 2026-12-01), as today's empty state has. With no connected channel: "Connect a channel" (primary) and "Create your first post" (secondary). With channels but no published posts: "Create your first post" only, shown once, in the Top 5 posts block (the other empty blocks have text only). It opens the Draft Editor. King Rezi re-confirmed the updated design (Accounts tile and this button) in Postific Design Review on 2026-12-01.

### Addendum 2026-12-02: channel filter keeps at least one channel

Found by the docs consistency audit; decided by King Rezi. The channel filter (decision 3) never lets the last selected channel go, and Select all is disabled while every channel is on, because an empty selection means every channel on the server. This differs from the confirmed `ScreenAnalyzeRedesign`, which lets the filter reach zero; the design artifact is matched to this by Neymar and confirmed by King Rezi in Postific Design Review (rule 10). Tile info buttons carry the definition only; no refresh cadence is stated (decision 9: ranges are computed live).
