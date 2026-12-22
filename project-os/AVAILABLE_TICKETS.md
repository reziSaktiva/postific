# AVAILABLE_TICKETS

Queue of unfinished tickets. ADR-131, ADR-132.

> ADR-172 (2026-12-21): open tickets and active specs S-010 to S-012 now live as GitHub Issues #341 to #371 on `reziSaktiva/postific` (the title starts with the T-NNN id). Their rows below carry an issue link and are frozen history until the ticket finishes; edit the issue, not the row. Not moved: T-119, T-158 (King Rezi manual steps) and T-312 (KI-110, security); they stay in files.

The search for available work stops at this file for tickets not yet moved; for the rest, search GitHub Issues. ✅ and ⏸️ tickets live in `tickets/vXX-*.md`. Tickets born from a Known Issue live in `tickets/known-issues.md` (ADR-134). S-004 tickets live in `tickets/s004-orchestration-language.md` and S-007 tickets in `tickets/s007-documentation-language.md`. Open that file only after the ID is chosen, and only that ticket's section.

A code change in `apps/` and `packages/` must have a ticket here, in a release file, or in `tickets/known-issues.md`. Description: docs → spec → ticket → implement. The shape is in [`specs/README.md`](specs/README.md).

---

## How to use

1. Pick one ID from the table below, or one open issue on GitHub (ADR-172).
2. Open **one** file named by the File column and jump to that ticket's heading. Release tickets live in `tickets/vXX-*.md`. Tickets born from a Known Issue live in `tickets/known-issues.md` (ADR-134). S-004 tickets live in `tickets/s004-orchestration-language.md` and S-007 tickets in `tickets/s007-documentation-language.md`. Follow the **Docs** / **Read first** field. Do not sweep the `tickets/` folder.
3. If the work spans several sessions and no spec exists yet, write `specs/S-NNN.md` first. Existing specs: S-001 (MCP Server MVP), S-002 (QA E2E Playwright), S-003 (wave-based AI orchestration, superseded by ADR-172), S-004 (AI orchestration language, decision 2026-11-11, T-234 to T-246), S-005 (Draft Editor redesign in the Buffer pattern, Stage 1), S-006 (per-post Engage in the Buffer pattern), S-007 (layer 3 document language, draft 2026-11-12), S-008 (Publish redesign in the Buffer pattern, ADR-165, 2026-11-24, T-286 to T-295), S-009 (infinite scroll for long lists, ADR-166, 2026-11-25, T-301 to T-305), S-010 (Analyze redesign in the Buffer Insights pattern, ADR-169, 2026-12-01, T-320 to T-333, issue #369), S-011 (MCP user friendly, ADR-170, 2026-12-03, T-336 to T-341, issue #370), S-012 (product UI in English, ADR-171, 2026-12-03, T-342 to T-352, issue #371), S-013 (one home per fact, ADR-173, issue #374, ticket issues #375 to #381).
4. When done: status ✅ in its ticket file, and its row is removed from this table. A moved ticket is closed by its PR on GitHub; on close, remove its row here and set the status in its ticket file. Do not add session notes.

Phase and blockers are in [`PROJECT_STATE.md`](PROJECT_STATE.md). An open Known Issue has a row in that file's KI table, and its ticket is here.

| Symbol | Meaning |
| --- | --- |
| ⏳ | Not started |
| 🟡 | In progress |
| 🚫 | Blocked, waiting for King Rezi or an external dependency |

✅ tickets are at Done (code); staging items move to the wave verification ticket, with no intermediate status (ADR-161, amending ADR-153). Old 🟡 rows with that wording are evaluated in T-247.5.

Global ticket ID, never recycled. Next: **T-362**. Next spec: **S-014**. New tickets are GitHub issues; take the ID from here and bump it (ADR-172 item 1).

---

## Now

| ID | Status | Judul | File |
| --- | --- | --- | --- |
| T-037 | 🟡 | Enrich the coding rules in `product-discovery/06-engineering/code-conventions.md` and `dx-tooling.md` · [#341](https://github.com/reziSaktiva/postific/issues/341) | [v0.2](tickets/v02-publishing-mvp.md) |
| T-115 | 🟡 | Wire up the daily Import Posts cron. Remaining: native Facebook posts · [#342](https://github.com/reziSaktiva/postific/issues/342) | [v0.2](tickets/v02-publishing-mvp.md) |
| T-013 | 🟡 | Connect account. Remaining: T-013.4 BYOK X · [#343](https://github.com/reziSaktiva/postific/issues/343) | [v0.1](tickets/v01-foundation.md) |
| T-119 | 🚫 | Fill in the Google OAuth env. KI-015. King Rezi fills in the secrets | [KI](tickets/known-issues.md) |
| T-158 | 🚫 | Detach the old Claude Design project and verify its contents against the artifact. KI-103. Before 2026-12-14. Manual step for King Rezi | [KI](tickets/known-issues.md) |
| T-171 | 🟡 | Watch the Start Page view/click ratio after release (T-171.1, remainder of T-164.6). T-171.2 (real Safari) ✅ closed with an iPhone iOS 18 result; the remainder of T-171.1 needs real production traffic · [#344](https://github.com/reziSaktiva/postific/issues/344) | [v0.6](tickets/v06-start-page-mvp.md) |
| T-189 | 🟡 | Wave A staging verification (T-151, T-152, T-154 to T-157, T-180; S-003) · [#345](https://github.com/reziSaktiva/postific/issues/345) | [v0.5](tickets/v05-mcp-server-mvp.md) |
| T-193 | 🟡 | Fix hydration races in `mcp.e2e.ts` consent steps (Done (code), staging run green; remainder of T-193.4: the revoke-read test and reproducing the cause) · [#346](https://github.com/reziSaktiva/postific/issues/346) | [v0.5](tickets/v05-mcp-server-mvp.md) |
| T-195 | 🟡 | Scheduling fails with Outstand HTTP 400 and one post published immediately while recorded as `failed` (KI-105). Read-only investigation and an Outstand write test are recorded in the ticket; the cause of the 400 is not yet proven, not finished. Do not test Scheduled posts on a real account before this is done · [#347](https://github.com/reziSaktiva/postific/issues/347) | [KI](tickets/known-issues.md) |
| T-208 | 🟡 | Save as Draft from the Queue does not move to Drafts: a Realtime server action makes `router.push` fail (KI-108, ADR-054). The fix is already on `staging`; remaining proof: the router mechanism and Schedule/Publish Now in the browser (T-208.1 `[~]`), staging verification in T-249 · [#348](https://github.com/reziSaktiva/postific/issues/348) | [KI](tickets/known-issues.md) |
| T-202 | 🟡 | Draft Editor: editor, media, and network blocks (accordion, format, Pinterest field, validation banner). Depends T-199, T-200, T-201 · [#349](https://github.com/reziSaktiva/postific/issues/349) | [v0.2](tickets/v02-publishing-mvp.md) |
| T-204 | ✅ | Draft Editor: TikTok and Pinterest previews, generic card, brand guideline check of logos and badges (HITL). Depends T-203 | [v0.2](tickets/v02-publishing-mvp.md) |
| T-205 | ✅ | Draft Editor: footer and schedule (Set schedule popover, Save as Draft, Schedule, Publish Now, Confirmation Summary with Preview). Depends T-199, T-202 | [v0.2](tickets/v02-publishing-mvp.md) |
| T-207 | ✅ | Draft Editor: QA and verification (E2E, review, QA, Done (code), Verified (staging), HITL). Depends T-206 | [v0.2](tickets/v02-publishing-mvp.md) |
| T-209 | ⏳ | Replace platform icons with the official logo files from the brand kit (follow-up to T-204.4, HITL: King Rezi's download and permission). Depends T-204 · [#350](https://github.com/reziSaktiva/postific/issues/350) | [v0.2](tickets/v02-publishing-mvp.md) |
| T-249 | ⏳ | Staging verification of the S-005 wave (Draft Editor and KI-108). HITL. Depends on the wave 10 integration PR being merged · [#351](https://github.com/reziSaktiva/postific/issues/351) | [v0.2](tickets/v02-publishing-mvp.md) |
| T-251 | ✅ | Schedule: server-side role check like Publish Now (decision T-205.4). Done (code); the MCP-path gap is closed in T-252. AFK. Depends T-205 | [v0.2](tickets/v02-publishing-mvp.md) |
| T-252 | ✅ | MCP `schedule_posts`: server-side role check. Done (code): `actorRole` in `SchedulePostsUseCase` and `ScheduleContentsUseCase`, role from `authorizeCall`. AFK. Depends T-251 | [v0.2](tickets/v02-publishing-mvp.md) |
| T-253 | 🟡 | Channels popover: spacing from "Select all" to the search field and checkbox contrast in light mode (King Rezi's finding in T-249.3). HITL (design check). Depends T-201 · [#352](https://github.com/reziSaktiva/postific/issues/352) | [v0.2](tickets/v02-publishing-mvp.md) |
| T-286 | ✅ | Publish page shell: Calendar · List · Board switcher, old routes, view-only timezone (S-008, AFK) | [v0.2](tickets/v02-publishing-mvp.md) |
| T-287 | ✅ | Publish Calendar: month and week in the new layout, "+N lainnya", schedule on a day, No date panel (S-008, AFK). Depends T-286 | [v0.2](tickets/v02-publishing-mvp.md) |
| T-288 | ✅ | Post preview popover and expanded dialog with inline video (S-008, AFK). Depends T-287 | [v0.2](tickets/v02-publishing-mvp.md) |
| T-289 | ✅ | Publish List: Queue, Drafts, Approvals and History tabs (S-008, AFK). Depends T-286 | [v0.2](tickets/v02-publishing-mvp.md) |
| T-290 | ✅ | Publish Board: status columns (S-008, AFK). Depends T-286, T-288 | [v0.2](tickets/v02-publishing-mvp.md) |
| T-291 | ✅ | Empty Queue: best-time suggestions from stored post metrics (S-008, AFK). Depends T-289 | [v0.2](tickets/v02-publishing-mvp.md) |
| T-292 | ✅ | Publish on tablet and phone (S-008, AFK). Depends T-287 to T-291 | [v0.2](tickets/v02-publishing-mvp.md) |
| T-293 | ✅ | Keep the UX baseline in line with the Publish build (baseline already aligned in the ADR-165 PR; S-008, AFK). Depends T-286 | [v0.2](tickets/v02-publishing-mvp.md) |
| T-294 | ✅ | S-008 QA: E2E, review and QA (S-008, AFK). Depends T-286 to T-293 | [v0.2](tickets/v02-publishing-mvp.md) |
| T-295 | ✅ | S-008 wave verification on staging (S-008, HITL). Depends on the wave integration PR being merged | [v0.2](tickets/v02-publishing-mvp.md) |
| T-296 | ✅ | Submit for review control in the Draft Editor (S-008, HITL design gate, then AFK). Depends T-289 | [v0.2](tickets/v02-publishing-mvp.md) |
| T-297 | ✅ | Draft Editor save and delete for In Review and Ready to Schedule posts (S-008, AFK). Depends T-289 | [v0.2](tickets/v02-publishing-mvp.md) |
| T-305 | ✅ | S-009 wave verification on staging (S-009, HITL). Depends T-302 to T-304 and the wave merged to staging | [v0.2](tickets/v02-publishing-mvp.md) |
| T-308 | ✅ | Deleted post stays in a Publish List tab; staging E2E failures after S-009 (S-009 follow-up, AFK) | [v0.2](tickets/v02-publishing-mvp.md) |
| T-299 | ⏳ | Imported Reels and videos play inline in the post preview (T-295 follow-up; HITL data check and design gate, then AFK). Blocked by its own Outstand data check · [#353](https://github.com/reziSaktiva/postific/issues/353) | [v0.2](tickets/v02-publishing-mvp.md) |
| T-300 | ✅ | Board on a phone gets stuck after scrolling to a column with cards (S-008 follow-up, AFK, found by King Rezi on staging) | [v0.2](tickets/v02-publishing-mvp.md) |
| T-309 | 🟡 | Thumbnails for every imported post: refresh expired media links on re-import, one-off full re-import of Cook It Real Good (AFK code, HITL staging run) · [#354](https://github.com/reziSaktiva/postific/issues/354) | [v0.2](tickets/v02-publishing-mvp.md) |
| T-310 | ✅ | Daily import resumes a slow Outstand import instead of failing after 25 seconds (T-309 follow-up, AFK) | [v0.2](tickets/v02-publishing-mvp.md) |
| T-281 | ⏳ | Align the UX baselines (KSP-05, KSP-D02, NP-D11) with the shipped Draft Editor through an ADR-155 addendum (T-207.7 follow-up, HITL). Depends T-207 · [#355](https://github.com/reziSaktiva/postific/issues/355) | [v0.2](tickets/v02-publishing-mvp.md) |
| T-254 | ✅ | Record the decision to translate the eight `.claude/agents/` files and amend ADR-160 (S-004, HITL) Done (code), ADR-162 Accepted |
| T-255 | ✅ | Translate the agents README (S-004, AFK). Depends T-254 |
| T-256 | ✅ | Translate prabowo-feature-engineer (S-004, AFK). Depends T-254 |
| T-257 | ✅ | Translate mark-ui-engineer (S-004, AFK). Depends T-254 |
| T-258 | ✅ | Translate neymar-product-designer (S-004, AFK). Depends T-254 |
| T-259 | ✅ | Translate elon-backend-engineer (S-004, AFK). Depends T-254 |
| T-260 | ✅ | Translate ridwan-architecture-reviewer (S-004, AFK). Depends T-254 |
| T-261 | ✅ | Translate najwa-qa-engineer (S-004, AFK). Depends T-254 |
| T-262 | ✅ | Translate gibran-project-manager (S-004, AFK). Depends T-254 |
| T-263 | ✅ | Record the decision to translate layer 3 and amend the language rule (S-007, HITL). Done (code), ADR-163 Accepted |
| T-264 | ✅ | Fix the English equivalents of the document keywords (S-007, HITL). Done (code), list approved by King Rezi 2026-11-13 |
| T-265 | ✅ | Make docs:check, docs:where, and four skills use the English keywords (S-007, AFK). Done (code) |
| T-266 | ✅ | Translate context/ (pilot) (S-007, AFK). Done (code), pointer fixes in T-278 |
| T-278 | ✅ | Fix stale AGENTS.md rule-number pointers in context/ (S-007, AFK). Done (code) | tickets/s007-documentation-language.md |
| T-279 | ✅ | Fix stale pointers found while translating layer 3 (S-007, AFK). Done (code) | tickets/s007-documentation-language.md |
| T-267 | ✅ | Review the context/ pilot and decide the remaining scope questions (S-007, HITL). Done (code), decisions by King Rezi 2026-11-13 |
| T-268 | ✅ | Translate product-discovery/01-business (S-007, AFK). Done (code) |
| T-269 | ✅ | Translate product-discovery/02-product (S-007, AFK). Done (code) |
| T-270 | ✅ | Translate product-discovery/03-user (S-007, AFK). Done (code) |
| T-271 | ✅ | Translate product-discovery/04-ux (S-007, AFK). Done (code) |
| T-272 | ✅ | Translate product-discovery/05-architecture (S-007, AFK). Done (code) |
| T-273 | ✅ | Translate product-discovery/06-engineering (S-007, AFK). Done (code) |
| T-274 | ✅ | Translate the project-os rules and overviews (S-007, AFK). Done (code) |
| T-275 | ✅ | Translate AVAILABLE_TICKETS.md and PROJECT_STATE.md (S-007, AFK). Done (code) |
| T-276 | ✅ | Replace the document keywords in the history files (S-007, AFK). Done (code) |
| T-277 | ✅ | Close S-007: language audit across layer 3 (S-007, AFK). Done (code) |
| T-222 | 🟡 | Per-post Engage: QA and verification. E2E green on `local`, Ridwan review, Najwa QA, `/code-review` done (2026-11-06); T-222.1-.3 not yet checked (real replies not covered, open findings); Verified (staging) T-222.4 waiting for HITL. Depends T-219, T-220, T-224 · [#356](https://github.com/reziSaktiva/postific/issues/356) | [v0.4](tickets/v04-engagement-mvp.md) |
| T-226 | ⏳ | Engage E2E: harden selectors and cover card height on narrow screens (follow-up from the S-006 g3 retro). AFK. Depends T-222 · [#357](https://github.com/reziSaktiva/postific/issues/357) | [v0.4](tickets/v04-engagement-mvp.md) |
| T-088.1 | ⏳ | Make the staging E2E check a required check for `main` (from T-175.3, ADR-151). Deferred: the AI must remind King Rezi when v1.0 / MVP public launch starts · [#358](https://github.com/reziSaktiva/postific/issues/358) | [v1.0](tickets/v10-public-launch.md) |
| T-280 | 🟡 | Skip Railway deployments when a push only changes docs (`railway*.json` watch paths done; open: staging proof T-280.5 and the T-280.6 CI path) · [#359](https://github.com/reziSaktiva/postific/issues/359) | [v0.1](tickets/v01-foundation.md) |
| T-282 | ✅ | Lane brief: stale-text check in the definition of done (wave 12 retro, S-003, AFK) | [v0.1](tickets/v01-foundation.md) |
| T-283 | ✅ | Lane brief: lane commit rule and worktree-base check (wave 12 retro, S-003, AFK) | [v0.1](tickets/v01-foundation.md) |
| T-284 | ✅ | docs:where: show open-item counts per ticket (wave 12 retro, S-003, AFK) | [v0.1](tickets/v01-foundation.md) |
| T-285 | ✅ | wave-work step 6: integration PR base is always staging (wave 12 retro, S-003, AFK) | [v0.1](tickets/v01-foundation.md) |
| T-311 | ✅ | Outstand webhooks to staging (KI-109). Done (docs), Verified (staging) 2026-11-27: webhook registered, signed test 200, a real `post.published` processed (T-311.2, T-313), registration steps in the deploy docs (T-311.4). T-311.3 (health-check fallback) closed as not needed. Not yet seen: a real `account.token_expired` or `post.error` | [KI](tickets/known-issues.md) |
| T-312 | 🟡 | Public roles can call eight SECURITY DEFINER functions through the Data API (KI-110, advisor lints 0028/0029, found after T-196). T-312.1 and T-312.2 done (callers mapped, decision taken 2026-11-30); migration applied to staging by hand 2026-11-30 (King Rezi approved the SQL) and recorded by the PR 319 deploy; existing-session pages load; open: fresh sign-in, invitation, Realtime delivery, cron and webhook checks on staging (T-312.3) | [KI](tickets/known-issues.md) |
| T-313 | ✅ | Real `post.published` webhooks fail to parse: parser reads `data.id`, Outstand sends `data.postId` (KI-111). Done (code), Verified (staging) 2026-11-27. AFK | [KI](tickets/known-issues.md) |
| T-314 | 🟡 | Instagram and Facebook Stories never reach Postific, old or new (KI-112). Postific still holds 0 Stories for Cook It Real Good. Instagram imports resumed 2026-11-28 (T-310), but the probe (T-314.3) cannot tell "no Story posted" from "Outstand did not return it". Open: Outstand's answer (T-314.2) and a native Story posted by King Rezi, then the decision T-314.4. HITL · [#360](https://github.com/reziSaktiva/postific/issues/360) | [KI](tickets/known-issues.md) |
| T-315 | ✅ | Make Publish the default page and remove the Home screen (ADR-168). Done (code) 2026-11-30, Verified (staging) 2026-12-01: `/` lands on `/publish`, nav without Home at three widths. E2E problems found on the way are T-316 to T-319. HITL | [v0.3](tickets/v03-analytics-mvp.md) |
| T-316 | ✅ | E2E: Draft Editor S11 golden path times out after 120 seconds and S12 to S18 never run. Fails the same before T-315. AFK | [v0.1](tickets/v01-foundation.md) |
| T-317 | ✅ | Done (code) 2026-12-03. E2E: Publish History infinite-scroll test cannot reach the end of a very long list. Printed total 2,159; the old loop stopped at 1,200. The 1,000+ scroll is still unproven. AFK | [v0.1](tickets/v01-foundation.md) |
| T-318 | ✅ | Done (code) 2026-12-03. E2E: Engage T-230 thumbnail test. The three images are the thumbnail, the platform icon, and the account avatar. AFK | [v0.1](tickets/v01-foundation.md) |
| T-319 | ✅ | E2E: Engage "filter Status" test is flaky (failed 3 of 4 after T-315, passed 2 of 2 before; not settled). AFK | [v0.1](tickets/v01-foundation.md) |
| T-342 | ✅ | Rename Indonesian artifact names and gallery ids to English (S-012) | [v0.1](tickets/v01-foundation.md) |
| T-343 | ✅ | Align `04-ux/` and `design-tokens.md` copy to the English artifact (S-012) | [v0.1](tickets/v01-foundation.md) |
| T-344 | ✅ | App copy in English: Auth, onboarding, accept-invite (S-012) | [v0.1](tickets/v01-foundation.md) |
| T-345 | ✅ | App copy in English: Publish (S-012) | [v0.1](tickets/v01-foundation.md) |
| T-346 | ✅ | App copy in English: Draft Editor (S-012) | [v0.1](tickets/v01-foundation.md) |
| T-347 | ✅ | App copy in English: Engage (S-012) | [v0.1](tickets/v01-foundation.md) |
| T-348 | ✅ | App copy in English: Settings screens (S-012) | [v0.1](tickets/v01-foundation.md) |
| T-349 | ✅ | App copy in English: Start Page (S-012) | [v0.1](tickets/v01-foundation.md) |
| T-350 | ✅ | App copy in English: navigation, notifications, shared primitives, Server Action messages (S-012) | [v0.1](tickets/v01-foundation.md) |
| T-352 | ✅ | App copy in English: transactional emails (S-012) | [v0.1](tickets/v01-foundation.md) |
| T-351 | 🟡 | S-012 guard, E2E update and staging verification (HITL) (S-012) · [#361](https://github.com/reziSaktiva/postific/issues/361) | [v0.1](tickets/v01-foundation.md) |
| T-336 | 🟡 | MCP tool text for AI clients: English, examples, actionable errors, server instructions (S-011, AFK) · [#362](https://github.com/reziSaktiva/postific/issues/362) | [v0.5](tickets/v05-mcp-server-mvp.md) |
| T-337 | 🟡 | MCP `get_analytics` mirrors Analyze v1 (S-011, AFK) · [#363](https://github.com/reziSaktiva/postific/issues/363) | [v0.5](tickets/v05-mcp-server-mvp.md) |
| T-338 | ⏳ | Consent screen wording (S-011, HITL design gate). Depends T-151 · [#364](https://github.com/reziSaktiva/postific/issues/364) | [v0.5](tickets/v05-mcp-server-mvp.md) |
| T-339 | ⏳ | Settings → AI clients: last used and plain-language scopes (S-011, HITL design gate). Depends T-156 · [#365](https://github.com/reziSaktiva/postific/issues/365) | [v0.5](tickets/v05-mcp-server-mvp.md) |
| T-340 | ⏳ | "Connect your AI" setup guide, no design yet (S-011, HITL design gate). Depends T-156 · [#366](https://github.com/reziSaktiva/postific/issues/366) | [v0.5](tickets/v05-mcp-server-mvp.md) |
| T-341 | ⏳ | S-011 QA, E2E and staging verification (S-011, HITL). Depends T-336 to T-340 · [#367](https://github.com/reziSaktiva/postific/issues/367) | [v0.5](tickets/v05-mcp-server-mvp.md) |
| T-335 | ✅ | Done (code) 2026-12-03, Verified (staging) on the deploy of #337. The Status filter reads "Status: Selesai", hides the other comments on the post, and keeps the just-resolved row while the save is held and after it lands. AFK | [v0.1](tickets/v01-foundation.md) |
| T-334 | ✅ | Done (code) 2026-12-02, Verified (staging) in T-329. Engage deep link: open one post's comments from `/engage?postId=` (S-010 follow-up, AFK, design check for the empty state). Depends T-323 | [v0.3](tickets/v03-analytics-mvp.md) |
| T-329 | 🟡 | In progress 2026-12-03: Playwright passed on staging, DB checks and manual pass open. Analyze redesign: E2E and staging verification of the wave (S-010, HITL). Depends T-322 to T-327 · [#368](https://github.com/reziSaktiva/postific/issues/368) | [v0.3](tickets/v03-analytics-mvp.md) |
| T-330 | ✅ | Done (code) 2026-12-02, Verified (staging) in T-329. Analyze Phase B: daily follower capture, table, adapter and sync (S-010, HITL migration review) | [v0.3](tickets/v03-analytics-mvp.md) |
| T-331 | ✅ | Done (code) 2026-12-02, Verified (staging) in T-329. Analyze Followers tile and section, Growth for Instagram only (S-010, HITL design check). Depends T-322, T-330 | [v0.3](tickets/v03-analytics-mvp.md) |
| T-332 | ✅ | Done (code) 2026-12-02, Verified (staging) in T-329. Analyze Instagram extras for a single-channel view (S-010, HITL). Depends T-322, T-323 | [v0.3](tickets/v03-analytics-mvp.md) |

**T-199 ✅ Done (code, 2026-11-04, on King Rezi's decision):** Draft Editor foundation (shadcn `calendar` and `accordion`, `Modal` split); merged to staging via PR 250; 13 E2E tests green on `local` after the T-208 fix; not yet Verified (staging). **T-200 ✅ Done (code, 2026-11-03, on King Rezi's decision):** the rule that a Reel requires exactly one video is enforced in the domain, the Server Action, and MCP; merged to staging via PR 250; not yet Verified (staging), the rule has not been tested directly in the browser (see the ticket). **T-177 ✅ Done (2026-11-02):** dark mode flash (KI-104), `theme.e2e.ts` passes on staging. **T-187 ✅ Done (2026-11-02):** round-based `proactive-clarification` skill, tested on a real clarification. **T-186 ✅ Done (2026-11-02, PR 233):** `docs:where` and `docs:check` scripts, lefthook and CI triggers, zero findings. **T-166 and T-167 ✅ Done (2026-10-29, PR 217):** custom public 404 without inline styles, plus repository hardening and Start Page interaction tests; verified on staging (T-167.4 migration applied, custom 404 passes on Chromium/Firefox/WebKit, E2E 8/8), the remaining real Safari verification is in T-171. **T-173, T-174, T-175 ✅ Done (2026-10-29, PR 211, PR 212):** test accounts, Start Page tests, and the staging E2E CI workflow; the remainder of T-175.3 (required check on `main`) is deferred to T-088.1 (ADR-151). **T-176 ✅ Done (2026-10-29, PR 210):** Playwright E2E is part of the definition of a finished ticket. **T-146 ✅ Done (2026-10-23, on King Rezi's statement after browser verification).** **T-122 ✅ Done (2026-10-23, on King Rezi's statement after a manual test; no automated proof, KI-053).** **T-143 ✅ Done (2026-10-23, on King Rezi's statement; cron evidence not yet visible in the DB, see the T-143.5 note).** **T-144 and T-145 ✅ Done (2026-10-23, PR 194):** WIB Publish display and the `occurred_at` generated column for History ordering; verified on a local dev server against the same DB (not a Railway deploy), the remaining review notes are in ticket T-145. T-037 is low priority and does not block a release. T-115 is still 🟡: the import job and watermark are proven on staging; the remainder of T-115.5 is native Facebook posts appearing in Postific. T-142 finished 2026-10-23 (PR 193): History uses `publishedAt` for grouping, ordering, and card time; verified by King Rezi in the browser. T-124 finished 2026-10-19 (void column error, KI-091). T-116 → T-117 → T-118 (agent token) finished 2026-10-16, see `tickets/v01-foundation.md`. T-131 and T-132 finished 2026-10-20 (Import Posts scope revision from King Rezi; T-132 `ContentFormat` classification via Outstand Analytics, ADR-135). **T-130, T-134, T-135, T-136 (🔴 high priority)** were born from one investigation of the same Supabase vs Outstand data mismatch; their implementation was completed 2026-10-21 (Ridwan review PASS, Najwa QA PASS, ADR-136). The real test account "Cook It Real Good" became available 2026-10-22: **T-134 and T-135 ✅ Done**. 2026-10-23: **T-130, T-136, T-139 ✅ Done** (Home shows the 12 October posts matching the DB; the Instagram import of 182 posts is stored through per-transaction chunks) and the new bug **T-141 ✅ Done** (`GET /v1/posts` pagination, max limit 100). **T-133 ✅ Done (2026-10-23):** the T-133.2/.3 scripts were run on King Rezi's confirmation (Facebook 184, Instagram 182 posts, classified), verified in Home/Analyze/History; TikTok is proven supported by Import, Pinterest remains an explicit limitation (no test account). **T-140 ✅ Done** (2026-10-22, KI-100): production bug, an infinite redirect loop `/` ↔ `/login` when the session cookie is stale/invalid in `proxy.ts`, found by King Rezi during local `bun dev`, fixed in the same session (delete the stale session cookie before redirecting, see `tickets/known-issues.md`). **T-235 to T-246 ✅ Done (2026-11-11, on King Rezi's decision):** translation of the orchestration skills and the wave-work companion files (S-004); Verified without a staging deploy through a gate-equivalence test session and `bun run docs:check`.

---

## Not in the near queue

Still ⏳, worked on when their release becomes active. Details are in each file.

| Release | ID | File |
| --- | --- | --- |
| v0.4 | T-055 Inbox assignment | [v04](tickets/v04-engagement-mvp.md) |
| v0.5 | T-150 – T-157, T-168, T-179, T-180, T-191, T-192, T-193 (MCP Server, ADR-138; T-149 ✅ 2026-10-26; T-178 ✅ 2026-10-29; T-150 🟡 In Progress, T-150.1–.8 finished, .9 🟡 Done (code, 2026-11-02); **T-151, T-152, T-154, T-180 🟡 Done (code), waiting for Verified (staging) via T-189 (ADR-152 Accepted)**; T-192 🟡 Done (code, 2026-11-03), waiting for Verified (staging) via T-189; T-193 🟡 Done (code, 2026-11-02), remainder T-193.4; T-179.4 Done (code), T-179.1 investigation, the rest of T-179 is a decision or manual test by King Rezi) | [v05](tickets/v05-mcp-server-mvp.md) |
| v1.0 | T-080 – T-088, including KI-028 in T-088 | [v10](tickets/v10-public-launch.md) |

v0.3 has no open tickets. v0.7 has no open tickets (T-165, T-169 ✅). v0.6 is finished (T-070 – T-074 ✅, T-159 ✅, T-163 ✅, T-164 ✅, T-170 ✅); only the follow-ups T-166, T-167, T-171 remain in the Now table.

---

## Pending decisions

| Ticket | Still undecided | Blocks |
| --- | --- | --- |
| T-086 | Observability tool | Job visibility |
| — | Billing is not in any release yet | No ticket yet |
| S-006 g3 (proposal, no ID yet) | Engage follow-ups without a ticket: Engage unread badge in the sidebar and the Home Engagement Snapshot (struck from T-222.2, consumers not built yet); pagination of the List view (currently capped at 200); a decision on Ridwan findings S1, S2, S6, S7, K5-K8 and the 5 `/code-review` findings that were not fixed; confirmation of the T-216 design deviation (details in T-222) | New ticket waits for King Rezi; T-222 gets checked |

---

## Where finished tickets live

| Release | File |
| --- | --- |
| v0.1 | [tickets/v01-foundation.md](tickets/v01-foundation.md) |
| v0.2 | [tickets/v02-publishing-mvp.md](tickets/v02-publishing-mvp.md) |
| v0.3 | [tickets/v03-analytics-mvp.md](tickets/v03-analytics-mvp.md) |
| v0.4 | [tickets/v04-engagement-mvp.md](tickets/v04-engagement-mvp.md) |
| v0.5 | [tickets/v05-mcp-server-mvp.md](tickets/v05-mcp-server-mvp.md) |
| v0.6 | [tickets/v06-start-page-mvp.md](tickets/v06-start-page-mvp.md) |
| v0.7 | [tickets/v07-astryx-shadcn-migration.md](tickets/v07-astryx-shadcn-migration.md) |
| v1.0 | [tickets/v10-public-launch.md](tickets/v10-public-launch.md) |
| KI | [tickets/known-issues.md](tickets/known-issues.md) |
| S-004 | [tickets/s004-orchestration-language.md](tickets/s004-orchestration-language.md) |
| S-007 | [tickets/s007-documentation-language.md](tickets/s007-documentation-language.md) |

T-018 (⏸️) is in v0.1. Not a queue. Tickets born from a Known Issue live in the KI file, not in a release file (ADR-134). S-004 tickets live in their own file (ADR-159), and so do S-007 tickets (ADR-164).
