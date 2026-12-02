import {
  ContentStatus,
  type ConnectedAccountId,
  type SocialPlatform,
  type UserId,
  type WorkspaceId,
} from "@postific/shared";

import type { IPublishingRepository } from "../repositories/publishing.repository";
import {
  toInstantRange,
  type AnalyzeSearchParams,
  type DateKeyRange,
} from "./analyze-range";
import type {
  AnalyzePostRow,
  AnalyzeRangeAnswer,
} from "./analyze-range.service";

/** Weekly Takeaways always look at this many days (ADR-169 decision 7). */
export const TAKEAWAYS_WINDOW_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Local port `publishing` -> its own range read model (matches `AnalyzeRangeService`). */
interface TakeawaysRangePort {
  getAnalyzeRange(
    workspaceId: WorkspaceId,
    userId: UserId,
    searchParams: AnalyzeSearchParams,
    context: {
      now: Date;
      timeZone: string;
      withInstagramExtras?: boolean;
      withFollowers?: boolean;
    },
  ): Promise<AnalyzeRangeAnswer>;
}

/** Local port `publishing` -> `engagement` (`EngagementService` matches it structurally). */
interface TakeawaysEngagementPort {
  countUnrepliedByAccount(
    workspaceId: WorkspaceId,
    userId: UserId,
    input: { connectedAccountIds: ConnectedAccountId[]; since: Date },
  ): Promise<{ connectedAccountId: ConnectedAccountId; count: number }[]>;
}

/** What one selected channel did and what is waiting on it, over the window. */
export interface AnalyzeTakeawayChannel {
  connectedAccountId: ConnectedAccountId;
  platform: SocialPlatform;
  accountHandle: string;
  /** Posts sent in the last 7 days, and in the 7 days before. */
  postsCurrent: number;
  postsPrevious: number;
  /** This channel's posts of the last 7 days, with their metrics. */
  posts: AnalyzePostRow[];
  /** Comments from the last 7 days still unread (not replied to). */
  unrepliedComments: number;
  /** Posts scheduled on this channel in the next 7 days. */
  scheduledNext7Days: number;
}

/**
 * Everything the Weekly Takeaway rules read (T-326, S-010). The rules are pure
 * functions in the Analyze page folder; this service only gathers the three
 * service results they need, so each rule can be tested without a database.
 */
export interface AnalyzeTakeawaysInput {
  window: { current: DateKeyRange; previous: DateKeyRange };
  channels: AnalyzeTakeawayChannel[];
}

/**
 * Weekly Takeaways read model: the last 7 days of the selected channels (the
 * date range of the page is ignored; the channel filter is not), from the
 * range read model, Engagement's unread counts, and the scheduled posts of
 * the next 7 days.
 */
export class AnalyzeTakeawaysService {
  constructor(
    private readonly range: TakeawaysRangePort,
    private readonly engagement: TakeawaysEngagementPort,
    private readonly schedule: Pick<IPublishingRepository, "listCalendarPosts">,
  ) {}

  async getTakeawaysInput(
    workspaceId: WorkspaceId,
    userId: UserId,
    channelIds: string[],
    context: { now: Date; timeZone: string },
  ): Promise<AnalyzeTakeawaysInput> {
    const searchParams: AnalyzeSearchParams = { dateRange: "7d" };
    if (channelIds.length > 0) searchParams["channels[]"] = channelIds;
    const week = await this.range.getAnalyzeRange(
      workspaceId,
      userId,
      searchParams,
      // The Takeaways band shows none of the Instagram-only tiles (T-332) and
      // never uses followers (T-331), so neither read runs.
      { ...context, withInstagramExtras: false, withFollowers: false },
    );

    const selectedIds = week.channels.map((row) => row.connectedAccountId);
    if (selectedIds.length === 0) {
      return { window: windowOf(week), channels: [] };
    }

    const { now } = context;
    const [unreplied, scheduled] = await Promise.all([
      this.engagement.countUnrepliedByAccount(workspaceId, userId, {
        connectedAccountIds: selectedIds,
        // Same window as the posts: the first calendar day of the week in the
        // user's time zone (ADR-146), not a rolling 7 x 24 h.
        since: toInstantRange(week.selection.current, context.timeZone).start,
      }),
      this.schedule.listCalendarPosts(
        {
          workspaceId,
          from: now,
          to: new Date(now.getTime() + TAKEAWAYS_WINDOW_DAYS * DAY_MS),
          connectedAccountIds: selectedIds,
          statuses: [ContentStatus.Scheduled],
        },
        userId,
      ),
    ]);

    const unrepliedById = new Map(
      unreplied.map((entry) => [entry.connectedAccountId, entry.count]),
    );
    // One scheduled post counts once per selected channel it targets.
    const scheduledById = new Map<ConnectedAccountId, number>();
    for (const item of scheduled) {
      for (const target of item.targets) {
        if (!selectedIds.includes(target.connectedAccountId)) continue;
        scheduledById.set(
          target.connectedAccountId,
          (scheduledById.get(target.connectedAccountId) ?? 0) + 1,
        );
      }
    }

    return {
      window: windowOf(week),
      channels: week.channels.map((row) => ({
        connectedAccountId: row.connectedAccountId,
        platform: row.platform,
        accountHandle: row.accountHandle,
        postsCurrent: row.posts.current,
        postsPrevious: row.posts.previous,
        // The range keeps only the newest rows (`postsTruncated`); a top post
        // picked from an incomplete set could be wrong, so the rule gets none.
        posts: week.postsTruncated
          ? []
          : week.posts.filter(
              (post) => post.connectedAccountId === row.connectedAccountId,
            ),
        unrepliedComments: unrepliedById.get(row.connectedAccountId) ?? 0,
        scheduledNext7Days: scheduledById.get(row.connectedAccountId) ?? 0,
      })),
    };
  }
}

function windowOf(week: AnalyzeRangeAnswer): AnalyzeTakeawaysInput["window"] {
  return {
    current: week.selection.current,
    previous: week.selection.previous,
  };
}
