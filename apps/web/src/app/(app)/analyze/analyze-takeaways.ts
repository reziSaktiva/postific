import type {
  ConnectedAccountId,
  PostId,
  SocialPlatform,
} from "@postific/shared";

import type {
  AnalyzePostRow,
  AnalyzeTakeawayChannel,
  AnalyzeTakeawaysInput,
} from "@/domains/publishing";

/**
 * Weekly Takeaway rules (T-326, S-010, ADR-169 decision 7): pure functions
 * over the service results in `AnalyzeTakeawaysInput`. No AI call, no rating.
 * Every rule looks at one channel and returns a card or nothing: a rule that
 * is not sure says nothing rather than guess.
 */

export type TakeawayKind =
  "unanswered-comments" | "top-post" | "posting-behind" | "empty-schedule";

/** Where a card's button goes. */
export type TakeawayAction =
  | { type: "engage" }
  | {
      type: "duplicate";
      postId: PostId;
      connectedAccountId: ConnectedAccountId;
      caption: string;
    }
  | { type: "schedule" };

export interface TakeawayCard {
  kind: TakeawayKind;
  connectedAccountId: ConnectedAccountId;
  platform: SocialPlatform;
  accountHandle: string;
  headline: string;
  text: string;
  action: TakeawayAction;
  /** How much the rule found (comments waiting, reactions, posts lost); ranks cards of one kind. */
  weight: number;
}

export const MAX_TAKEAWAYS = 3;

/** Order the kinds are offered in: waiting people first, a quiet schedule last. */
const KIND_PRIORITY: TakeawayKind[] = [
  "unanswered-comments",
  "top-post",
  "posting-behind",
  "empty-schedule",
];

function times(count: number): string {
  return `${count} ${count === 1 ? "time" : "times"}`;
}

/** The first line of a caption, cut to a short quote for a sentence. */
export function captionSnippet(caption: string, max = 60): string {
  const line = caption.trim().split(/\r?\n/)[0] ?? "";
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

function card(
  channel: AnalyzeTakeawayChannel,
  fields: Pick<
    TakeawayCard,
    "kind" | "headline" | "text" | "action" | "weight"
  >,
): TakeawayCard {
  return {
    connectedAccountId: channel.connectedAccountId,
    platform: channel.platform,
    accountHandle: channel.accountHandle,
    ...fields,
  };
}

/** Comments from the last 7 days that nobody replied to yet (from Engagement). */
export function unansweredCommentsRule(
  channel: AnalyzeTakeawayChannel,
): TakeawayCard | null {
  const count = channel.unrepliedComments;
  if (count <= 0) return null;
  return card(channel, {
    kind: "unanswered-comments",
    headline: "Your audience is waiting",
    text: `You have ${count} ${count === 1 ? "comment" : "comments"} without a reply. Take a moment to respond to your audience.`,
    action: { type: "engage" },
    weight: count,
  });
}

/**
 * The post of the last 7 days with the most reactions. A post with no
 * reactions, or whose metrics are not in yet, is not a top post. Ties go to
 * the newer post.
 */
export function topPostRule(
  channel: AnalyzeTakeawayChannel,
): TakeawayCard | null {
  let best: { reactions: number; post: AnalyzePostRow } | null = null;
  for (const post of channel.posts) {
    const reactions = post.reactions;
    if (reactions === null || reactions <= 0) continue;
    if (
      best === null ||
      reactions > best.reactions ||
      (reactions === best.reactions &&
        post.publishedAt.getTime() > best.post.publishedAt.getTime())
    ) {
      best = { reactions, post };
    }
  }
  if (best === null) return null;
  const snippet = captionSnippet(best.post.caption);
  return card(channel, {
    kind: "top-post",
    headline: "Build on your top post",
    text: `${snippet ? `Your post "${snippet}"` : "Your top post"} got the most reactions this week. Try posting another one.`,
    action: {
      type: "duplicate",
      postId: best.post.postId,
      connectedAccountId: best.post.connectedAccountId,
      caption: best.post.caption,
    },
    weight: best.reactions,
  });
}

/** Fewer posts in the last 7 days than in the 7 days before (a first week with no posts says nothing). */
export function postingBehindRule(
  channel: AnalyzeTakeawayChannel,
): TakeawayCard | null {
  const { postsCurrent: current, postsPrevious: previous } = channel;
  if (previous <= 0 || current >= previous) return null;
  const now =
    current === 0
      ? "You did not post in the last 7 days"
      : `You posted ${times(current)} in the last 7 days`;
  return card(channel, {
    kind: "posting-behind",
    headline: "Posting is behind",
    text: `${now}, down from ${previous} the week before. Check your schedule.`,
    action: { type: "schedule" },
    weight: previous - current,
  });
}

/**
 * Nothing scheduled for the next 7 days on a channel that posted in the last
 * 14. A channel with no recent posts is not nagged: there is no habit to keep.
 * (Publish has no paused schedule, so empty is the only state this reads.)
 */
export function emptyScheduleRule(
  channel: AnalyzeTakeawayChannel,
): TakeawayCard | null {
  if (channel.scheduledNext7Days > 0) return null;
  if (channel.postsCurrent + channel.postsPrevious === 0) return null;
  return card(channel, {
    kind: "empty-schedule",
    headline: "Your schedule is empty",
    text: "Nothing is scheduled for the next 7 days. Plan a few posts to stay visible.",
    action: { type: "schedule" },
    weight: 1,
  });
}

const RULES = [
  unansweredCommentsRule,
  topPostRule,
  postingBehindRule,
  emptyScheduleRule,
];

const priorityOf = (c: TakeawayCard) => KIND_PRIORITY.indexOf(c.kind);

function compareCards(a: TakeawayCard, b: TakeawayCard): number {
  return (
    priorityOf(a) - priorityOf(b) ||
    b.weight - a.weight ||
    a.accountHandle.localeCompare(b.accountHandle) ||
    a.connectedAccountId.localeCompare(b.connectedAccountId)
  );
}

/**
 * Keeps up to `limit` cards. Each kind gets one card before any kind gets a
 * second, so the band does not fill with one channel's comments while a top
 * post goes unmentioned. A channel that is already behind does not also get
 * the empty-schedule card: both would send the same button to the same place.
 */
export function selectTakeaways(
  cards: readonly TakeawayCard[],
  limit: number = MAX_TAKEAWAYS,
): TakeawayCard[] {
  const behind = new Set(
    cards
      .filter((c) => c.kind === "posting-behind")
      .map((c) => c.connectedAccountId),
  );
  const candidates = cards
    .filter(
      (c) => !(c.kind === "empty-schedule" && behind.has(c.connectedAccountId)),
    )
    .sort(compareCards);

  const chosen: TakeawayCard[] = [];
  for (const kind of KIND_PRIORITY) {
    const first = candidates.find((c) => c.kind === kind);
    if (first && chosen.length < limit) chosen.push(first);
  }
  for (const candidate of candidates) {
    if (chosen.length >= limit) break;
    if (!chosen.includes(candidate)) chosen.push(candidate);
  }
  return chosen.sort(compareCards);
}

/** The cards for the band: every rule over every selected channel, then the best few. */
export function buildTakeaways(input: AnalyzeTakeawaysInput): TakeawayCard[] {
  const cards = input.channels.flatMap((channel) =>
    RULES.flatMap((rule) => rule(channel) ?? []),
  );
  return selectTakeaways(cards);
}

/** Scope words for the band's subtitle: "all channels", a platform name, or a count. */
export function takeawaysScopeLabel(
  selectedCount: number,
  optionCount: number,
  onlyPlatformLabel: string | null,
): string {
  if (selectedCount === 0 || selectedCount >= optionCount)
    return "all channels";
  if (selectedCount === 1 && onlyPlatformLabel) return onlyPlatformLabel;
  return `${selectedCount} channels`;
}
