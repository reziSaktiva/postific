import { expect, test, type Page } from "@playwright/test";

import {
  MULTI_ACCOUNT_WORKSPACE_NAME,
  switchToWorkspaceNamed,
} from "./support/workspace";

/**
 * S-010 Analyze redesign golden path (T-329, ADR-149, ADR-169): a preset and a
 * channel filter change the URL and the selection, a refreshed URL restores the
 * view, Top 5 "Duplicate post" opens the Draft Editor, CSV downloads, and the
 * page does not overflow at 768 and 390 px.
 *
 * Read-only on Cook It Real Good's real data: no seed, nothing written. The
 * only side effect is a Draft Editor opened by "Duplicate post" and closed
 * again without saving. Follower numbers are not asserted (they need at least
 * two captured days); light and dark are checked by hand in T-329.
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);
test.use({ viewport: { width: 1440, height: 900 } });

test.beforeEach(async ({ page }) => {
  await switchToWorkspaceNamed(page, MULTI_ACCOUNT_WORKSPACE_NAME);
  await openAnalyze(page);
});

async function openAnalyze(page: Page, search = "") {
  await page.goto(`/analyze${search}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Analyze" }),
  ).toBeVisible({ timeout: 30_000 });
  // The first answer has arrived once the summary tiles replace the skeleton.
  await expect(page.getByLabel("Summary tiles")).toBeVisible({
    timeout: 30_000,
  });
}

test("a preset changes the URL and a refreshed URL restores the view", async ({
  page,
}) => {
  await page.getByRole("radio", { name: "7 days" }).click();
  await expect(page).toHaveURL(/[?&]dateRange=7d(&|$)/);
  await expect(page.getByRole("radio", { name: "7 days" })).toBeChecked();
  await expect(page.getByLabel("Summary tiles")).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL(/[?&]dateRange=7d(&|$)/);
  await expect(page.getByRole("radio", { name: "7 days" })).toBeChecked({
    timeout: 30_000,
  });

  // The default preset leaves the URL clean.
  await page.getByRole("radio", { name: "30 days" }).click();
  await expect(page).not.toHaveURL(/dateRange=/);
});

test("a channel filter changes the URL and the selection, and a refresh restores it", async ({
  page,
}) => {
  // The Accounts tile ignores the filter by design, so the filter's own
  // "N of M selected" line and trigger label are what shows the selection.
  const trigger = () => page.getByRole("button", { name: /^Channels:/ });
  await trigger().click();
  const options = page.getByRole("list", { name: "Channels" });
  const total = await options.getByRole("checkbox").count();
  test.skip(
    total < 2,
    `Only ${total} channel(s) here; the filter cannot narrow the view`,
  );
  const before = await trigger().getAttribute("aria-label");
  await options.getByRole("checkbox").first().click();
  await expect(
    page.getByText(`${total - 1} of ${total} selected`),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  await expect(page).toHaveURL(/channels(%5B%5D|\[\])=/);
  const after = await trigger().getAttribute("aria-label");
  expect(after).not.toBe(before);
  await expect(page.getByLabel("Summary tiles")).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL(/channels(%5B%5D|\[\])=/);
  await expect(trigger()).toHaveAttribute("aria-label", after as string, {
    timeout: 30_000,
  });
});

test("Top 5 Duplicate post opens the Draft Editor", async ({ page }) => {
  const top = page.locator("section, div").filter({
    has: page.getByText("Top 5 posts", { exact: true }),
  });
  const duplicate = top.getByRole("button", { name: "Duplicate post" }).first();
  test.skip(
    (await duplicate.count()) === 0,
    "No post in the last 30 days here; Duplicate post is not yet proven",
  );
  await duplicate.click();
  await expect(page.getByRole("dialog").first()).toBeVisible({
    timeout: 15_000,
  });
});

test("Export as CSV downloads a file", async ({ page }) => {
  const exportButton = page.getByRole("button", { name: "Export" });
  await expect(exportButton).toBeEnabled({ timeout: 30_000 });
  await exportButton.click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: "Export as CSV" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.csv$/i);
});

for (const width of [768, 390]) {
  test(`the page does not overflow sideways at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await openAnalyze(page);
    // Phones and narrow widths swap the preset bar for a Select.
    await expect(
      page
        .getByRole("radio", { name: "7 days" })
        .or(page.getByRole("combobox", { name: "Date range" }))
        .first(),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Export" })).toBeVisible();
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow, "horizontal overflow in px").toBeLessThanOrEqual(1);
  });
}
