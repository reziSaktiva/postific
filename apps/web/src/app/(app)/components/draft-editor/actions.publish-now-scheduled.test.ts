import {
  asConnectedAccountId,
  asPostId,
  asUserId,
  asWorkspaceId,
  ContentStatus,
  MemberRole,
  SocialPlatform,
} from "@postific/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Issue #434: the Queue offers Publish Now on `Scheduled` posts. The action
 * drops the schedule first, then publishes, so the post goes out once.
 */

const { adapter, repository } = vi.hoisted(() => ({
  adapter: {
    cancelScheduledPost: vi.fn(),
    publishNow: vi.fn(),
    fetchPostOutcome: vi.fn(),
  },
  repository: {} as Record<string, unknown>,
}));

vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/better-auth/session", () => ({
  getCachedSession: vi.fn(async () => ({ user: { id: "user-1" } })),
}));
vi.mock("@/lib/workspace/workspace-context", () => ({
  getWorkspaceContext: vi.fn(async () => ({
    workspaceId: asWorkspaceId("workspace-1"),
    role: MemberRole.Owner,
  })),
}));
vi.mock("@/lib/repositories/publishing", () => ({
  publishingRepository: repository,
}));
vi.mock("@/lib/repositories/media", () => ({ mediaRepository: {} }));
vi.mock("@/lib/repositories/workspace", () => ({ workspaceRepository: {} }));
vi.mock("@/lib/adapters/outstand", () => ({
  getOutstandAdapter: vi.fn(() => adapter),
}));
vi.mock("@/lib/adapters/media-storage/supabase-media-storage-adapter", () => ({
  supabaseMediaStorageAdapter: {},
}));
vi.mock("@/lib/jobs/job-scheduler", () => ({
  backgroundJobScheduler: { scheduleJob: vi.fn(async () => undefined) },
}));

import {
  SAVE_AND_DELETE_STATUSES,
  SCHEDULE_AND_PUBLISH_SOURCE_STATUSES,
} from "@/domains/publishing";
import { WorkspaceService } from "@/domains/workspace";

import { publishNowAction } from "./actions";

const POST_ID = asPostId("post-1");
const ACCOUNT_ID = asConnectedAccountId("account-1");

let post: {
  status: ContentStatus;
  scheduledAt: Date | null;
  outstandPostId: string | null;
};

function record() {
  return {
    id: POST_ID,
    workspaceId: asWorkspaceId("workspace-1"),
    authorId: asUserId("user-1"),
    caption: "hello",
    status: post.status,
    mediaIds: [],
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
}

// The status filters mirror the Prisma repository.
Object.assign(repository, {
  findPostStatusById: async () => ({ ...post }),
  findDraftById: async () => record(),
  updateDraftCaption: async () =>
    SAVE_AND_DELETE_STATUSES.includes(post.status) ? record() : null,
  cancelSchedule: async () => {
    if (post.status !== ContentStatus.Scheduled) return null;
    post = { ...post, status: ContentStatus.Draft, scheduledAt: null };
    return { ...record(), outstandPostId: post.outstandPostId };
  },
  publishNow: async () => {
    if (!SCHEDULE_AND_PUBLISH_SOURCE_STATUSES.includes(post.status)) {
      return null;
    }
    post = { ...post, status: ContentStatus.Published };
    return {
      ...record(),
      targets: [{ id: "target-1", connectedAccountId: ACCOUNT_ID }],
    };
  },
  setOutstandPostId: async (input: { outstandPostId: string }) => {
    post = { ...post, outstandPostId: input.outstandPostId };
  },
  updateTargetOutcome: async () => undefined,
  markPostFailed: async () => undefined,
});

function publishNow() {
  return publishNowAction({
    postId: POST_ID,
    caption: "hello",
    targets: [{ connectedAccountId: ACCOUNT_ID, contentFormat: "post" }],
  });
}

describe("publishNowAction on a scheduled post (#434)", () => {
  beforeEach(() => {
    post = {
      status: ContentStatus.Scheduled,
      scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
      outstandPostId: "outstand-scheduled",
    };
    adapter.cancelScheduledPost.mockReset().mockResolvedValue(undefined);
    adapter.publishNow
      .mockReset()
      .mockResolvedValue({ outstandPostId: "outstand-now" });
    adapter.fetchPostOutcome.mockReset().mockResolvedValue([]);
    vi.spyOn(
      WorkspaceService.prototype,
      "listConnectedAccounts",
    ).mockResolvedValue([
      {
        id: ACCOUNT_ID,
        platform: SocialPlatform.LinkedIn,
        outstandAccountId: "outstand-account-1",
      },
    ] as never);
  });

  it("cancels the scheduled Outstand post, then publishes once", async () => {
    const result = await publishNow();

    expect(result).toEqual({ postId: POST_ID });
    expect(adapter.cancelScheduledPost).toHaveBeenCalledExactlyOnceWith(
      "outstand-scheduled",
    );
    expect(adapter.publishNow).toHaveBeenCalledOnce();
    expect(
      adapter.cancelScheduledPost.mock.invocationCallOrder[0],
    ).toBeLessThan(adapter.publishNow.mock.invocationCallOrder[0]);
    expect(post.status).toBe(ContentStatus.Published);
  });

  it("keeps the schedule and publishes nothing when the cancel fails", async () => {
    adapter.cancelScheduledPost.mockRejectedValue(
      new Error("Outstand is down"),
    );

    const result = await publishNow();

    expect(result).toHaveProperty("error");
    expect(adapter.publishNow).not.toHaveBeenCalled();
    expect(post.status).toBe(ContentStatus.Scheduled);
  });

  it("refuses a post whose scheduled time has passed", async () => {
    post.scheduledAt = new Date(Date.now() - 1000);

    const result = await publishNow();

    expect(result).toEqual({
      error: expect.stringMatching(/scheduled time has passed/),
    });
    expect(adapter.cancelScheduledPost).not.toHaveBeenCalled();
    expect(adapter.publishNow).not.toHaveBeenCalled();
  });

  it("keeps the schedule when the new targets are not valid", async () => {
    vi.mocked(
      WorkspaceService.prototype.listConnectedAccounts,
    ).mockResolvedValue([
      {
        id: ACCOUNT_ID,
        platform: SocialPlatform.Pinterest,
        outstandAccountId: "outstand-account-1",
      },
    ] as never);

    const result = await publishNow();

    expect(result).toHaveProperty("error");
    expect(adapter.cancelScheduledPost).not.toHaveBeenCalled();
    expect(post.status).toBe(ContentStatus.Scheduled);
  });

  it("does not cancel anything for a post that is not scheduled", async () => {
    post = {
      status: ContentStatus.Draft,
      scheduledAt: null,
      outstandPostId: null,
    };

    const result = await publishNow();

    expect(result).toEqual({ postId: POST_ID });
    expect(adapter.cancelScheduledPost).not.toHaveBeenCalled();
    expect(adapter.publishNow).toHaveBeenCalledOnce();
  });
});
