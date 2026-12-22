import { ContentFormat, PostCreatedVia } from "@postific/shared";
import { McpInvalidRateLimitInputError } from "@/domains/mcp-access";
import {
  DRAFT_CAPTION_MAX_LENGTH,
  maxMediaCountForFormat,
  minMediaCountForFormat,
  platformLabel,
  platformsWhosePostRequiresMedia,
  SCHEDULE_MAX_DAYS_AHEAD,
  type ScheduleContentFailureKind,
  type ScheduleContentInput,
  type ScheduleContentOutcome,
} from "@/domains/publishing";

import { MCP_SCHEDULE_MAX_CONTENTS } from "../config";
import { translateDomainMessage } from "../domain-messages";
import { toZonedIso } from "../format";
import { parseScheduledAt } from "../scheduled-at";
import {
  McpToolInputError,
  assertKnownArgs,
  readOptionalDraftTargets,
  readOptionalUuidArray,
  readRequiredText,
} from "../tool-input";
import type { McpJsonSchema, McpToolDefinition } from "../tool-types";

/**
 * Tool tulis scope `schedule` (T-153): `schedule_posts`, batch sampai
 * `MCP_SCHEDULE_MAX_CONTENTS` konten. Handler tipis: parse bentuk argumen
 * (termasuk tafsir `scheduledAt` di zona pengguna), satu panggilan
 * `ScheduleContentsUseCase` (domain `publishing`), lalu petakan hasil per
 * konten. Aturan (matriks `ContentFormat`, Safety Check, kuota, penjadwalan)
 * hidup di use-case dan `McpAccessService`, bukan di sini. `workspaceId`,
 * `userId`, dan klien selalu dari grant, tidak pernah dari argumen.
 *
 * Tidak ada tool batal, hapus, atau publish langsung (ADR-138).
 */

const FAILURE_CODE: Record<ScheduleContentFailureKind, string> = {
  invalid: "invalid_input",
  conflict: "conflict",
  not_found: "not_found",
  schedule_failed: "schedule_failed",
  internal: "internal_error",
};

const CONTENT_KEYS = ["caption", "mediaIds", "scheduledAt", "targets"] as const;

/**
 * Angka dan teks aturan media diturunkan dari matriks domain
 * (`content-format-matrix.ts`), bukan ditulis manual (T-192.4): format yang
 * batas min dan maks-nya sama dikelompokkan ("Reel, Story, dan Pin wajib tepat
 * 1 media"), sisanya ditulis sebagai rentang ("Post boleh 0 sampai 10").
 */
const MEDIA_MAX_ITEMS = Math.max(
  ...Object.values(ContentFormat).map(maxMediaCountForFormat),
);
const POST_REQUIRES_MEDIA_NAMES = joinNames(
  platformsWhosePostRequiresMedia().map(platformLabel),
);
const MEDIA_RULE_TEXT = describeMediaRules();

function joinNames(names: string[]): string {
  return names.length > 1
    ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
    : (names[0] ?? "");
}

function describeMediaRules(): string {
  const groups = new Map<string, ContentFormat[]>();
  for (const format of Object.values(ContentFormat)) {
    const key = `${minMediaCountForFormat(format)}-${maxMediaCountForFormat(format)}`;
    groups.set(key, [...(groups.get(key) ?? []), format]);
  }
  const sentences = [...groups.entries()].map(([key, formats]) => {
    const [min, max] = key.split("-");
    const names = formats.map(
      (format) => format.charAt(0).toUpperCase() + format.slice(1),
    );
    const list = joinNames(names);
    const many = names.length > 1;
    return min === max
      ? `${list} ${many ? "require" : "requires"} exactly ${min} media`
      : `${list} ${many ? "allow" : "allows"} ${min} to ${max} media`;
  });
  return `${sentences.join("; ")}. For Post (ADR-154), ${POST_REQUIRES_MEDIA_NAMES} require at least 1 media; other accounts may have none. For Reel on Facebook and Instagram the media must be one video (an image, a GIF, or more than one media item is rejected)`;
}

const SCHEDULE_POSTS_SCHEMA: McpJsonSchema = {
  type: "object",
  properties: {
    posts: {
      type: "array",
      minItems: 1,
      maxItems: MCP_SCHEDULE_MAX_CONTENTS,
      description: `The contents to schedule; at most ${MCP_SCHEDULE_MAX_CONTENTS} per call. Each content becomes one new post marked as created through MCP.`,
      items: {
        type: "object",
        properties: {
          caption: {
            type: "string",
            maxLength: DRAFT_CAPTION_MAX_LENGTH,
            description: `Caption. Must not be empty unless every target uses the story format. At most ${DRAFT_CAPTION_MAX_LENGTH} characters.`,
            examples: ["New autumn menu is live. Come try it this weekend."],
          },
          mediaIds: {
            type: "array",
            items: { type: "string" },
            maxItems: MEDIA_MAX_ITEMS,
            description: `Media ids from list_media (or upload_media), in display order. ${MEDIA_RULE_TEXT}.`,
            examples: [["3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b"]],
          },
          scheduledAt: {
            type: "string",
            description: `Publish time, ISO 8601. Must be in the future and at most ${SCHEDULE_MAX_DAYS_AHEAD} days from now. Without an offset (e.g. 2026-11-10T09:00:00) it is read as wall-clock time in the user's time zone (see get_workspace); with an offset (e.g. 2026-11-10T09:00:00+07:00) it is used as given.`,
            examples: ["2026-11-10T09:00:00", "2026-11-10T09:00:00+07:00"],
          },
          targets: {
            type: "array",
            minItems: 1,
            items: {
              type: "object",
              properties: {
                accountId: {
                  type: "string",
                  description: "Account id from list_accounts.",
                },
                contentFormat: {
                  type: "string",
                  enum: Object.values(ContentFormat),
                  description:
                    "Content format; must be one of the account's supportedContentFormats in list_accounts.",
                },
              },
              required: ["accountId", "contentFormat"],
              additionalProperties: false,
            },
            description:
              "Target accounts. Each account at most once; at most as many as there are connected accounts in the workspace.",
            examples: [
              [
                {
                  accountId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
                  contentFormat: "post",
                },
              ],
            ],
          },
        },
        required: ["caption", "scheduledAt", "targets"],
        additionalProperties: false,
      },
    },
  },
  required: ["posts"],
  additionalProperties: false,
  examples: [
    {
      posts: [
        {
          caption: "New autumn menu is live.",
          scheduledAt: "2026-11-10T09:00:00",
          mediaIds: ["3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b"],
          targets: [
            {
              accountId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
              contentFormat: "post",
            },
          ],
        },
      ],
    },
  ],
};

function parseContent(
  item: unknown,
  index: number,
  timeZone: string,
): ScheduleContentInput {
  const label = `posts[${index}]`;
  if (item === null || typeof item !== "object" || Array.isArray(item)) {
    throw new McpToolInputError(
      `${label} must be an object with caption, scheduledAt, targets and optional mediaIds.`,
    );
  }
  const record = item as Record<string, unknown>;
  try {
    assertKnownArgs(record, CONTENT_KEYS);
    const caption = readRequiredText(record, "caption");
    const mediaIds = readOptionalUuidArray(record, "mediaIds");
    const targets = readOptionalDraftTargets(record, "targets");
    if (targets === undefined) {
      throw new McpToolInputError(
        'Argument "targets" is required: a list of { accountId, contentFormat } with at least 1 item.',
      );
    }
    return {
      caption,
      scheduledAt: parseScheduledAt(record.scheduledAt, timeZone, label),
      targets,
      ...(mediaIds !== undefined ? { mediaIds } : {}),
    };
  } catch (error) {
    // Sebut konten mana yang salah; pesan parse waktu sudah memuat labelnya.
    if (
      error instanceof McpToolInputError &&
      !error.message.startsWith(label)
    ) {
      throw new McpToolInputError(`${label}: ${error.message}`);
    }
    throw error;
  }
}

function formatOutcome(outcome: ScheduleContentOutcome, timeZone: string) {
  if (outcome.status === "scheduled") {
    return {
      index: outcome.index,
      status: "scheduled" as const,
      postId: outcome.postId,
      caption: outcome.caption,
      mediaIds: outcome.mediaIds,
      scheduledAt: toZonedIso(outcome.scheduledAt, timeZone),
      targets: outcome.targets.map((target) => ({
        accountId: target.connectedAccountId,
        platform: target.platform,
        contentFormat: target.contentFormat,
      })),
    };
  }
  return {
    index: outcome.index,
    status: "failed" as const,
    error: {
      code: FAILURE_CODE[outcome.kind],
      message: translateDomainMessage(outcome.message),
    },
    ...(outcome.postId !== undefined ? { postId: outcome.postId } : {}),
  };
}

const schedulePosts: McpToolDefinition = {
  name: "schedule_posts",
  description:
    `Schedules up to ${MCP_SCHEDULE_MAX_CONTENTS} contents at once; each content becomes one new post (marked as created through MCP) for one or more connected accounts. ` +
    "Needs the schedule scope. This really schedules posts for publishing: confirm content, accounts, formats and times with the user first, and show them a summary afterwards (caption, accounts, format, time). " +
    "Results are reported per content: some may succeed and others fail, so check results[].status and summary. " +
    "The same rules as the Draft Editor apply on the server: accounts must be active, formats must be supported per account, caption is required (except Story), a Story is not combined with other targets when a caption is set, media counts per format, and the time must be in the future and at most " +
    `${SCHEDULE_MAX_DAYS_AHEAD} days from now (Outstand rejects later schedules). ` +
    `${POST_REQUIRES_MEDIA_NAMES} posts cannot be scheduled without media. ` +
    "A Reel on Facebook or Instagram needs exactly one video. " +
    "Pinterest accounts cannot be scheduled through MCP because no board can be chosen; ask the user to schedule Pinterest in the Postific app. " +
    "Quota: a content rejected by the checks above is not scheduled and does not use quota. A content that fails AFTER its draft was created (the provider rejects it, an internal error, a conflict) still uses quota and leaves an unscheduled post: status Failed when the provider rejects it, or still Draft for other errors (the result includes its postId); quota is not refunded. " +
    "A single malformed or impossible scheduledAt (e.g. 30 February) fails the WHOLE call as invalid_input and names the content index (e.g. posts[2]); nothing is processed. " +
    "WARNING, no idempotency key: if a call is cut off or times out without a result, check list_scheduled_posts before repeating it; repeating blindly creates duplicate posts. " +
    "Scheduling cannot be cancelled or edited through MCP; only a person can cancel it in the Postific app. " +
    "Times without an offset are read in the user's time zone and results use the same zone with an offset. Fractions of a second in scheduledAt are dropped (rounded down); a wall-clock time that does not exist because of a daylight saving change is rejected (send an explicit offset); times more than 2 years ahead are rejected.",
  scope: "schedule",
  inputSchema: SCHEDULE_POSTS_SCHEMA,
  async handler(context, args) {
    assertKnownArgs(args, ["posts"]);
    const posts = args.posts;
    if (!Array.isArray(posts)) {
      throw new McpToolInputError(
        'Argument "posts" must be a list of contents, e.g. [{"caption":"...","scheduledAt":"2026-11-10T09:00:00","targets":[{"accountId":"<id>","contentFormat":"post"}]}].',
      );
    }
    if (posts.length === 0) {
      throw new McpToolInputError(
        'Argument "posts" needs at least 1 content. Add one to schedule.',
      );
    }
    if (posts.length > MCP_SCHEDULE_MAX_CONTENTS) {
      throw new McpToolInputError(
        `Argument "posts" allows at most ${MCP_SCHEDULE_MAX_CONTENTS} contents per call (got ${posts.length}). Split them over several calls.`,
      );
    }
    const contents = posts.map((item, index) =>
      parseContent(item, index, context.timeZone),
    );

    const outcomes = await context.services.scheduleContents.execute({
      workspaceId: context.workspaceId,
      actingUserId: context.userId,
      actorRole: context.actorRole,
      contents,
      source: {
        createdVia: PostCreatedVia.Mcp,
        clientId: context.clientId,
        clientName: context.clientName,
      },
      reserveQuota: async (count) => {
        try {
          await context.consumeQuota("scheduled_contents", count);
        } catch (error) {
          // Batas harian yang dikonfigurasi lebih kecil dari ukuran batch
          // bukan galat internal: klien perlu tahu harus mengecilkan batch.
          if (error instanceof McpInvalidRateLimitInputError) {
            throw new McpToolInputError(
              `The daily scheduling quota is smaller than the ${count} contents in this call, so the call can never succeed. Send fewer contents per call.`,
            );
          }
          throw error;
        }
      },
    });

    const scheduled = outcomes.filter(
      (outcome) => outcome.status === "scheduled",
    );
    const only = scheduled.length === 1 ? scheduled[0] : undefined;
    return {
      ...(only?.status === "scheduled" ? { targetId: only.postId } : {}),
      data: {
        timezone: context.timeZone,
        summary: {
          requested: outcomes.length,
          scheduled: scheduled.length,
          failed: outcomes.length - scheduled.length,
        },
        results: outcomes.map((outcome) =>
          formatOutcome(outcome, context.timeZone),
        ),
      },
    };
  },
};

export const MCP_SCHEDULE_TOOLS: readonly McpToolDefinition[] = [schedulePosts];
