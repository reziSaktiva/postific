import { expect, test, type Locator, type Page } from "@playwright/test";

import { waitUntilHydrated } from "./support/mcp";
import {
  MULTI_ACCOUNT_WORKSPACE_NAME,
  switchToWorkspaceNamed,
} from "./support/workspace";

/**
 * S-009 Publish infinite scroll (T-302, ADR-166, ADR-149) on the large real
 * workspace "Cook It Real Good" (King Rezi, 2026-11-25). Read only: the test
 * scrolls and filters, never saves, schedules or publishes; switching the
 * workspace changes only this test context's cookie.
 *
 * A section with 20 items or fewer there cannot show a second page: that
 * test is skipped with the reason, recorded as not yet proven, never faked.
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(240_000);
test.use({ viewport: { width: 1440, height: 900 } });

const PAGE_SIZE = 20;

async function apiTotal(page: Page, search: string): Promise<number> {
  const response = await page.request.get(`/api/publish/list${search}`);
  expect(response.ok(), `count ${search}`).toBe(true);
  return ((await response.json()) as { total: number }).total;
}

async function tabCount(page: Page, tab: string): Promise<number> {
  const count = page.getByTestId(`publish-tab-count-${tab}`);
  await expect(count).toBeVisible();
  return Number(await count.textContent());
}

/** Scrolls the list footer into view until more rows than `loaded` show. */
async function loadNextPage(page: Page, rows: Locator, loaded: number) {
  await page
    .locator('[data-slot="infinite-list-footer"]')
    .last()
    .scrollIntoViewIfNeeded();
  await expect
    .poll(() => rows.count(), { timeout: 30_000 })
    .toBeGreaterThan(loaded);
}

test.beforeEach(async ({ page }) => {
  await switchToWorkspaceNamed(page, MULTI_ACCOUNT_WORKSPACE_NAME);
});

/** Biggest History slice that still reaches its end in a reasonable time. */
const MAX_END_TO_END_POSTS = 150;

/**
 * Narrows History to one channel whose total fits one end-to-end scroll
 * (more than one page, at most MAX_END_TO_END_POSTS), so the test does not
 * depend on how large the real workspace is. Returns that channel's total,
 * or null when no channel qualifies.
 */
async function filterHistoryToModestChannel(
  page: Page,
): Promise<number | null> {
  const filterButton = page.getByRole("button", { name: "Filter" });
  await waitUntilHydrated(filterButton, "Publish List");
  await filterButton.click();
  const ids = (
    await page
      .locator('[id^="list-acc-"]')
      .evaluateAll((nodes) => nodes.map((node) => node.id))
  ).map((id) => id.replace("list-acc-", ""));
  let pick: { id: string; total: number } | null = null;
  for (const id of ids) {
    const total = await apiTotal(page, `?tab=history&channels=${id}&count=1`);
    if (
      total > PAGE_SIZE &&
      total <= MAX_END_TO_END_POSTS &&
      (!pick || total > pick.total)
    ) {
      pick = { id, total };
    }
  }
  if (!pick) {
    await page.keyboard.press("Escape");
    return null;
  }
  await page.locator(`[id="list-acc-${pick.id}"]`).click();
  await page.keyboard.press("Escape");
  return pick.total;
}

test("History loads the next page on scroll and its count is the true total", async ({
  page,
}) => {
  await page.goto("/publish?view=list&tab=history");
  const rows = page.getByTestId("publish-list-row");
  await expect(rows.first()).toBeVisible({ timeout: 30_000 });

  const workspaceTotal = await apiTotal(page, "?tab=history&count=1");
  expect(await tabCount(page, "history")).toBe(workspaceTotal);
  test.skip(
    workspaceTotal <= PAGE_SIZE,
    `History has ${workspaceTotal} posts here; a second page is not yet proven`,
  );

  // Narrow to one channel of 21 to 150 posts: the whole list can be scrolled
  // to its end, whatever the size of the real workspace.
  const total = await filterHistoryToModestChannel(page);
  // Fail, not skip: a skip here would leave the end line untested while green.
  expect(
    total,
    `No channel has between ${PAGE_SIZE + 1} and ${MAX_END_TO_END_POSTS} History posts here; the end line cannot be checked`,
  ).not.toBeNull();
  const expected = total as number;
  await expect(page.getByTestId("publish-tab-count-history")).toHaveText(
    String(expected),
    { timeout: 30_000 },
  );

  // First page only, then the second page on scroll.
  await expect(rows).toHaveCount(PAGE_SIZE);
  await loadNextPage(page, rows, PAGE_SIZE);
  expect(await rows.count()).toBeLessThanOrEqual(2 * PAGE_SIZE);

  // Scroll to the end: every post loads once, no repeats, and the end line
  // shows; the loaded number is the count on the tab.
  const end = page.getByText("You have reached the oldest post.");
  const guardLimit = Math.ceil(expected / PAGE_SIZE) + 3;
  for (
    let guard = 0;
    guard < guardLimit && !(await end.isVisible());
    guard += 1
  ) {
    await loadNextPage(page, rows, await rows.count()).catch(() => undefined);
  }
  await expect(
    end,
    `end line missing with ${await rows.count()} of ${expected} rows loaded`,
  ).toBeVisible();
  await expect(rows).toHaveCount(expected);

  // T-317: record why the old full-workspace loop (60 pages of 20 = 1,200
  // rows) missed the end line. Printed only; it asserts nothing new.
  console.log(
    `[T-317] History workspace total=${workspaceTotal}; ` +
      `narrowed channel total=${expected}; loaded rows=${await rows.count()}; ` +
      `end line visible=${await end.isVisible()}; ` +
      `old loop limit=1200 rows (${
        workspaceTotal > 1200 ? "below" : "not below"
      } the workspace total)`,
  );

  // A day split across two pages keeps one heading: no two neighbouring
  // headings are equal. (Headings carry no year, so the same day and month in
  // two different years may legitimately repeat further apart.)
  const headings = await page.locator("section > h3").allTextContents();
  headings.forEach((heading, index) => {
    if (index > 0)
      expect(heading, `heading ${index}`).not.toBe(headings[index - 1]);
  });
});

test("a filter change clears the list and shows the first page and count for the new filter", async ({
  page,
}) => {
  await page.goto("/publish?view=list&tab=history");
  const rows = page.getByTestId("publish-list-row");
  await expect(rows.first()).toBeVisible({ timeout: 30_000 });

  const filterButton = page.getByRole("button", { name: "Filter" });
  await waitUntilHydrated(filterButton, "Publish List");
  await filterButton.click();
  await page.getByRole("checkbox", { name: "Error" }).check();
  await page.keyboard.press("Escape");

  const failedTotal = await apiTotal(
    page,
    "?tab=history&statuses=failed&count=1",
  );
  await expect(page.getByTestId("publish-tab-count-history")).toHaveText(
    String(failedTotal),
    { timeout: 30_000 },
  );
  if (failedTotal === 0) {
    await expect(rows).toHaveCount(0);
    return;
  }
  await expect(rows.first()).toBeVisible({ timeout: 30_000 });
  await expect(rows).toHaveCount(Math.min(failedTotal, PAGE_SIZE));
  // Only Error cards are left: published cards of the old filter never show.
  await expect(rows.filter({ hasText: "Published" })).toHaveCount(0);

  // Reset brings the full History back from its first page.
  await page.getByRole("button", { name: "Filter" }).click();
  await page.getByRole("button", { name: "Reset filter" }).click();
  await page.keyboard.press("Escape");
  const total = await apiTotal(page, "?tab=history&count=1");
  await expect(page.getByTestId("publish-tab-count-history")).toHaveText(
    String(total),
    { timeout: 30_000 },
  );
  await expect(rows).toHaveCount(Math.min(total, PAGE_SIZE));
});

test("a Board column loads its next page as that column is scrolled", async ({
  page,
}) => {
  await page.goto("/publish?view=board");
  const columns = page.locator('section[data-testid^="board-column-"]');
  await expect(columns).toHaveCount(5, { timeout: 30_000 });

  // The busiest column; its count is the true total, not "100+".
  let column: Locator | null = null;
  let columnId: string | null = null;
  let total = 0;
  for (const candidate of await columns.all()) {
    const count = Number(
      await candidate.getByTestId("board-column-count").textContent(),
    );
    if (count > total) {
      total = count;
      column = candidate;
      columnId = await candidate.getAttribute("data-testid");
    }
  }
  test.skip(
    !column || total <= PAGE_SIZE,
    `No Board column has more than ${PAGE_SIZE} cards here; not yet proven`,
  );
  const target = column as Locator;
  const cards = target.getByTestId("board-card");
  await expect(cards).toHaveCount(PAGE_SIZE);
  await expect(page.getByText("100+")).toHaveCount(0);

  await target
    .locator('[data-slot="infinite-list-footer"]')
    .scrollIntoViewIfNeeded();
  await expect
    .poll(() => cards.count(), { timeout: 30_000 })
    .toBeGreaterThan(PAGE_SIZE);
  // The other columns did not load more.
  for (const other of await columns.all()) {
    if ((await other.getAttribute("data-testid")) === columnId) continue;
    expect(await other.getByTestId("board-card").count()).toBeLessThanOrEqual(
      PAGE_SIZE,
    );
  }
});
