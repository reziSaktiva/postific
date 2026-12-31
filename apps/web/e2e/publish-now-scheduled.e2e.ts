import { createServer, type Server } from "node:http";

import { expect, test, type Page } from "@playwright/test";

import {
  cleanupSeedFixtures,
  SEED_CAPTION_PREFIX,
  SEED_HANDLE_PREFIX,
  seedDbSkipReason,
  withTx,
} from "./support/seed-db";

/**
 * Publish Now on a `Scheduled` post from the Queue (#434).
 *
 * Publish Now writes to Outstand, so this spec answers as Outstand itself: it
 * needs a local `next dev` started with `OUTSTAND_API_BASE_URL` equal to
 * `E2E_OUTSTAND_STUB_URL` (e.g. `http://127.0.0.1:4599`), and is skipped
 * without it. The account and post ids are made up, so a server that still
 * points at the real Outstand publishes nothing and the test fails.
 *
 *   E2E_OUTSTAND_STUB_URL=http://127.0.0.1:4599 \
 *   OUTSTAND_API_BASE_URL=http://127.0.0.1:4599 \
 *   bun run test:e2e publish-now-scheduled
 */
const stubUrl = process.env.E2E_OUTSTAND_STUB_URL;
const skip = stubUrl ? seedDbSkipReason() : "E2E_OUTSTAND_STUB_URL is not set";
test.skip(skip !== null, skip ?? "");

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const stamp = Date.now().toString(36);
const accountId = `${SEED_HANDLE_PREFIX}fb-${stamp}`;

/** Calls the app made to the stand-in Outstand, as `METHOD /path`. */
let calls: string[] = [];
let cancelFails = false;
let server: Server;

test.beforeAll(async () => {
  server = createServer((request, response) => {
    const call = `${request.method} ${request.url}`;
    calls.push(call);
    const reply = (status: number, body: unknown) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(body));
    };
    if (request.method === "DELETE") {
      return cancelFails
        ? reply(500, { success: false, error: "stub failure" })
        : reply(200, { success: true });
    }
    if (call === "POST /v1/posts") {
      return reply(200, {
        success: true,
        post: { id: `e2e-new-${stamp}` },
      });
    }
    if (call === `GET /v1/posts/e2e-new-${stamp}`) {
      return reply(200, {
        post: { socialAccounts: [{ id: accountId, status: "published" }] },
      });
    }
    return reply(404, { success: false });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(Number(new URL(stubUrl!).port), "127.0.0.1", resolve);
  });
});

test.afterAll(async () => {
  await cleanupSeedFixtures({ stamp });
  server?.close();
});

test.beforeEach(() => {
  calls = [];
  cancelFails = false;
});

/** A text-only Facebook post scheduled for tomorrow, on a made-up account. */
async function seedScheduledPost(label: string) {
  const caption = `${SEED_CAPTION_PREFIX}${stamp} ${label}`;
  const outstandPostId = `e2e-old-${stamp}-${label}`;
  const postId = await withTx(async (client, { workspaceId, actorId }) => {
    const existing = await client.query<{ id: string }>(
      "SELECT id FROM workspace_connected_accounts WHERE workspace_id = $1 AND handle = $2",
      [workspaceId, accountId],
    );
    const account =
      existing.rows[0] ??
      (
        await client.query<{ id: string }>(
          `INSERT INTO workspace_connected_accounts
             (workspace_id, platform, outstand_account_id, handle, status, updated_at)
           VALUES ($1, 'facebook', $2, $2, 'active', now()) RETURNING id`,
          [workspaceId, accountId],
        )
      ).rows[0];
    const post = await client.query<{ id: string }>(
      `INSERT INTO publishing_posts
         (workspace_id, author_id, status, caption, scheduled_at, outstand_post_id, updated_at)
       VALUES ($1, $2, 'scheduled', $3, now() + interval '1 day', $4, now()) RETURNING id`,
      [workspaceId, actorId, caption, outstandPostId],
    );
    await client.query(
      `INSERT INTO publishing_post_targets
         (post_id, connected_account_id, platform, status, content_format, updated_at)
       VALUES ($1, $2, 'facebook', 'pending', 'post', now())`,
      [post.rows[0].id, account.id],
    );
    return post.rows[0].id;
  });
  return { postId, caption, outstandPostId };
}

async function readPost(postId: string) {
  return withTx(async (client) => {
    const result = await client.query<{
      status: string;
      scheduled: boolean;
      outstand_post_id: string | null;
    }>(
      `SELECT status, scheduled_at IS NOT NULL AS scheduled, outstand_post_id
       FROM publishing_posts WHERE id = $1`,
      [postId],
    );
    return result.rows[0];
  });
}

async function publishNowFromQueue(page: Page, caption: string) {
  await page.goto("/publish?view=list&tab=queue");
  const card = page
    .locator("div")
    .filter({ hasText: caption })
    .filter({ has: page.getByRole("button", { name: "Publish Now" }) })
    .last();
  await card.getByRole("button", { name: "Publish Now" }).click();
  const editor = page.getByRole("dialog").filter({ hasText: caption });
  await editor.getByRole("button", { name: "Confirm & Publish" }).click();
  return editor;
}

test("Publish Now cancels the schedule, then publishes", async ({ page }) => {
  const post = await seedScheduledPost("published");

  await publishNowFromQueue(page, post.caption);

  await expect
    .poll(async () => (await readPost(post.postId)).status, { timeout: 30_000 })
    .toBe("published");
  expect((await readPost(post.postId)).outstand_post_id).toBe(
    `e2e-new-${stamp}`,
  );
  expect(calls.slice(0, 2)).toEqual([
    `DELETE /v1/posts/${post.outstandPostId}`,
    "POST /v1/posts",
  ]);
});

test("a failed cancel publishes nothing and keeps the schedule", async ({
  page,
}) => {
  const post = await seedScheduledPost("kept");
  cancelFails = true;

  const editor = await publishNowFromQueue(page, post.caption);

  await expect(
    editor.getByText("The scheduled post couldn't be canceled"),
  ).toBeVisible({ timeout: 30_000 });
  expect(await readPost(post.postId)).toEqual({
    status: "scheduled",
    scheduled: true,
    outstand_post_id: post.outstandPostId,
  });
  expect(calls).not.toContain("POST /v1/posts");
});
