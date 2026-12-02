import {
  asConnectedAccountId,
  asPostId,
  asUserId,
  asWorkspaceId,
  ContentStatus,
  SocialPlatform,
} from "@postific/shared";
import { describe, expect, it } from "vitest";

import type { IPublishingRepository } from "../repositories/publishing.repository";
import type { AnalyzeSearchParams } from "./analyze-range";
import type {
  AnalyzePostRow,
  AnalyzeRangeAnswer,
} from "./analyze-range.service";
import { AnalyzeTakeawaysService } from "./analyze-takeaways.service";

const WS = asWorkspaceId("ws-1");
const USER = asUserId("user-1");
const IG = asConnectedAccountId("ig");
const FB = asConnectedAccountId("fb");
const NOW = new Date("2026-12-01T10:00:00.000Z");
const CONTEXT = { now: NOW, timeZone: "Asia/Jakarta" };
const DAY = 24 * 60 * 60 * 1000;

const post = (
  id: string,
  account: typeof IG | typeof FB,
  reactions: number | null,
): AnalyzePostRow => ({
  postId: asPostId(id),
  connectedAccountId: account,
  platform: SocialPlatform.Instagram,
  accountHandle: "@x",
  postType: "Post",
  caption: id,
  publishedAt: NOW,
  reach: null,
  impressions: null,
  reactions,
  comments: null,
  engagementRate: null,
});

function weekAnswer(
  channelIds: (typeof IG)[],
  postsTruncated = false,
): AnalyzeRangeAnswer {
  const row = (id: typeof IG, current: number, previous: number) => ({
    connectedAccountId: id,
    platform: SocialPlatform.Instagram,
    accountHandle: `@${id}`,
    posts: { current, previous, change: null },
  });
  return {
    selection: {
      preset: "7d",
      current: { startDate: "2026-11-25", endDate: "2026-12-01" },
      previous: { startDate: "2026-11-18", endDate: "2026-11-24" },
      channelIds,
    },
    channels: channelIds.map((id, index) => row(id, 2 + index, 5)),
    posts: [post("p1", IG, 9), post("p2", FB, 3), post("p3", IG, null)],
    postsTruncated,
  } as unknown as AnalyzeRangeAnswer;
}

function setup(channelIds: (typeof IG)[] = [IG, FB], postsTruncated = false) {
  const rangeCalls: AnalyzeSearchParams[] = [];
  const rangeContexts: object[] = [];
  const unrepliedCalls: { ids: string[]; since: Date }[] = [];
  const scheduleCalls: Parameters<
    IPublishingRepository["listCalendarPosts"]
  >[0][] = [];
  const service = new AnalyzeTakeawaysService(
    {
      getAnalyzeRange: async (_ws, _user, params, context) => {
        rangeCalls.push(params);
        rangeContexts.push(context);
        return weekAnswer(channelIds, postsTruncated);
      },
    },
    {
      countUnrepliedByAccount: async (_ws, _user, input) => {
        unrepliedCalls.push({
          ids: input.connectedAccountIds,
          since: input.since,
        });
        return input.connectedAccountIds.map((id) => ({
          connectedAccountId: id,
          count: id === IG ? 7 : 0,
        }));
      },
    },
    {
      listCalendarPosts: async (input) => {
        scheduleCalls.push(input);
        return [
          { targets: [{ connectedAccountId: IG }, { connectedAccountId: FB }] },
          { targets: [{ connectedAccountId: IG }] },
        ] as never;
      },
    },
  );
  return { service, rangeCalls, rangeContexts, unrepliedCalls, scheduleCalls };
}

describe("AnalyzeTakeawaysService.getTakeawaysInput", () => {
  it("reads the last 7 days of the chosen channels, whatever range the page shows", async () => {
    const { service, rangeCalls } = setup();

    await service.getTakeawaysInput(WS, USER, ["ig", "fb"], CONTEXT);

    expect(rangeCalls).toEqual([
      { dateRange: "7d", "channels[]": ["ig", "fb"] },
    ]);
  });

  it("asks the range read model to skip the live Instagram read and the follower read", async () => {
    const { service, rangeContexts } = setup();

    await service.getTakeawaysInput(WS, USER, [], CONTEXT);

    expect(rangeContexts[0]).toMatchObject({
      withInstagramExtras: false,
      withFollowers: false,
    });
  });

  it("leaves the channel list out when no channel is chosen, so every channel is read", async () => {
    const { service, rangeCalls } = setup();

    await service.getTakeawaysInput(WS, USER, [], CONTEXT);

    expect(rangeCalls).toEqual([{ dateRange: "7d" }]);
  });

  it("joins posts, unread comments and next-week schedule per channel", async () => {
    const { service, unrepliedCalls, scheduleCalls } = setup();

    const input = await service.getTakeawaysInput(WS, USER, [], CONTEXT);

    expect(input.window.current.endDate).toBe("2026-12-01");
    const [ig, fb] = input.channels;
    expect(ig).toMatchObject({
      connectedAccountId: IG,
      postsCurrent: 2,
      postsPrevious: 5,
      unrepliedComments: 7,
      // Two scheduled posts target IG; one of them also targets FB.
      scheduledNext7Days: 2,
    });
    expect(ig.posts.map((p) => p.postId)).toEqual(["p1", "p3"]);
    expect(fb).toMatchObject({ unrepliedComments: 0, scheduledNext7Days: 1 });
    expect(fb.posts.map((p) => p.postId)).toEqual(["p2"]);
    // 2026-11-25 00:00 in Asia/Jakarta (UTC+7), the first day of the week.
    expect(unrepliedCalls[0].since).toEqual(
      new Date("2026-11-24T17:00:00.000Z"),
    );
    expect(scheduleCalls[0]).toMatchObject({
      from: NOW,
      to: new Date(NOW.getTime() + 7 * DAY),
      statuses: [ContentStatus.Scheduled],
    });
  });

  it("gives the rules no posts when the range kept only the newest rows", async () => {
    const { service } = setup([IG, FB], true);

    const input = await service.getTakeawaysInput(WS, USER, [], CONTEXT);

    expect(input.channels.map((c) => c.posts)).toEqual([[], []]);
    expect(input.channels[0].postsCurrent).toBe(2);
  });

  it("asks Engagement and Publish nothing when no channel is selected", async () => {
    const { service, unrepliedCalls, scheduleCalls } = setup([]);

    const input = await service.getTakeawaysInput(WS, USER, [], CONTEXT);

    expect(input.channels).toEqual([]);
    expect(unrepliedCalls).toEqual([]);
    expect(scheduleCalls).toEqual([]);
  });
});
