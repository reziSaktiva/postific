## Decision ADR-168

### Title

Publish is the default page after sign-in, and the Home screen (KSP-01) is removed because Analyze already covers its only built zone (amends IA-D01, IA-D03, KSP-01, KSP-D01, and the Home deep links in `navigation-patterns.md`)

### Status

**Accepted** (King Rezi's decision in chat, 2026-11-30). The updated navigation and the Analyze screen still need a design confirmed by King Rezi in the Postific Design Review gallery before any code (`AGENTS.md` rule 10).

### Date

2026-11-30

### Context

The Home route (`/`, T-042) renders `DashboardHome`: three stat tiles (posts published, total engagement, active accounts) and an average engagement rate bar, with a weekly/monthly selector. Analyze (`/analyze`) already shows the same kind of numbers in its Summary Row (Post, Akun, Reach, Eng. Rate), an Engagement Summary card (Komentar, Likes), and the same period selector. Nothing Home shows is missing from Analyze.

The KSP-01 baseline gives Home four zones: Today's Schedule (F01), Recent Activity (F02), Engagement Snapshot (F03), and Analytics Snapshot (F04). Only F04 was ever built. No open ticket builds F01 to F03. So Home today is a smaller copy of Analyze.

King Rezi first proposed making Start Page (`/start-page`) the default page. Start Page is the link-in-bio editor and is an occasional configuration screen (KSP-D11), not part of the daily work cycle (UXP-01). It also shows a "Create page" card to a workspace that has none, and it is RBAC-gated. King Rezi chose Publish instead (2026-11-30).

### Decision

1. **Publish (`/publish`) is the default page.** Opening `/` for a signed-in user redirects to `/publish`. The places that send a user to the app after sign-in (login, register, invite, verify email, the proxy for a signed-in user on an auth page, onboarding, workspace switch) target `/publish` directly, so they do not pay an extra redirect (code-review finding on PR 321). `/` stays as the fallback for the Settings back arrow, the logo link and old bookmarks.
2. **The Home screen is removed**: the Home content of the `/` route, `DashboardHome`, its Server Action `getDashboardSummaryAction`, and the "Home" item in the primary navigation (desktop, tablet icon rail, and mobile). The `/` route stays only as the redirect.
3. **Nothing moves into Analyze.** Home has no feature that Analyze lacks (the audit is repeated in the ticket before deleting code; if it finds a gap, the gap is added to Analyze in the same ticket).
4. **Primary navigation becomes Publish, Engage, Analyze, Start Page** (amends IA-D01). IA-D03 (Home as an orientation screen) and KSP-D01 are withdrawn. KSP-01 is marked removed.
5. **KSP-01-F01 to F03 are dropped from the MVP.** Today's Schedule is already visible in Publish Calendar and Queue, and unread comments in the Engage badge. They are not rebuilt elsewhere. A future need gets its own ADR.
6. **Start Page stays as it is**, in the primary navigation, with its `/u/[slug]` public route unchanged.
7. **Delivery:** ticket T-315. Design first (Neymar updates the artifact; King Rezi confirms in Postific Design Review), then code, in this order, per `AGENTS.md` rules 10 and 13.

### Reason

Two screens with the same numbers add a navigation slot and a maintenance cost with no new information. Publish is where the daily cycle starts (UXP-01; IA-D04 already makes Calendar the default Publish view), so landing there saves a click for Raka and Maya.

### Alternatives Considered

| Option                                     | Why not                                                                                                                             |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Keep Home and build F01 to F03             | Large new scope for a screen the daily cycle does not need; King Rezi did not choose it                                             |
| Start Page as the default page             | Occasional configuration screen; first screen for a new workspace would be "Create page"; RBAC error risk on landing (not verified) |
| Redirect only, keep Home in the navigation | Keeps the duplicate screen King Rezi wants removed                                                                                  |

### King Rezi's answers

| #   | Question                           | Answer                                                                |
| --- | ---------------------------------- | --------------------------------------------------------------------- |
| Q1  | Remove duplicate Home features     | Yes (2026-11-30)                                                      |
| Q2  | Move Home-only features to Analyze | Yes if any; the audit found none (2026-11-30)                         |
| Q3  | Remove the Home page               | Yes (2026-11-30)                                                      |
| Q4  | Default page                       | Publish, not Start Page (2026-11-30)                                  |
| Q5  | Next step                          | Write the ADR and ticket now, delegate the design update (2026-11-30) |
