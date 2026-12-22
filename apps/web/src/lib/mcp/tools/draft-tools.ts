import { ContentFormat, PostCreatedVia, asPostId } from "@postific/shared";
import {
  DRAFT_CAPTION_MAX_LENGTH,
  type ComposeDraftResult,
} from "@/domains/publishing";

import { toZonedIso } from "../format";
import {
  assertKnownArgs,
  readOptionalDraftTargets,
  readOptionalText,
  readOptionalUuidArray,
  readRequiredText,
  readRequiredUuid,
} from "../tool-input";
import type { McpJsonSchema, McpToolDefinition } from "../tool-types";

/**
 * Dua tool tulis scope `draft` (T-152): `create_draft` dan `update_draft`.
 * Handler tipis: parse bentuk argumen, satu panggilan `ComposeDraftUseCase`
 * (domain `publishing`), lalu petakan hasil. Aturan (status draft/in_review/ready_to_schedule,
 * matriks `ContentFormat`, batas media dan caption, kepemilikan akun/media)
 * hidup di use-case, bukan di sini. `workspaceId`, `userId`, dan `clientId`
 * selalu dari grant yang lolos `authorizeCall`, tidak pernah dari argumen.
 *
 * Tidak ada tool hapus, jadwal, atau publish di sini (ADR-138): `schedule`
 * ada di T-153, `publish` ditunda.
 */

const MEDIA_IDS_PROPERTY = {
  type: "array",
  items: { type: "string" },
  maxItems: 10,
  description:
    "Media ids from list_media (or upload_media), in display order. At most 10; the Reel, Story and Pin formats accept exactly 1 media item.",
  examples: [["3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b"]],
} as const;

const TARGETS_PROPERTY = {
  type: "array",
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
    "Target accounts. Each account at most once. Only accounts connected to this workspace.",
  examples: [
    [
      {
        accountId: "3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b",
        contentFormat: "post",
      },
    ],
  ],
} as const;

const CAPTION_PROPERTY = {
  type: "string",
  maxLength: DRAFT_CAPTION_MAX_LENGTH,
} as const;

const CREATE_DRAFT_SCHEMA: McpJsonSchema = {
  type: "object",
  properties: {
    caption: {
      ...CAPTION_PROPERTY,
      description: `Draft caption (may be empty). At most ${DRAFT_CAPTION_MAX_LENGTH} characters.`,
      examples: ["New autumn menu is live. Come try it this weekend."],
    },
    mediaIds: MEDIA_IDS_PROPERTY,
    targets: TARGETS_PROPERTY,
  },
  required: ["caption"],
  additionalProperties: false,
  examples: [
    { caption: "New autumn menu is live." },
    {
      caption: "New autumn menu is live.",
      mediaIds: ["3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b"],
      targets: [
        {
          accountId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
          contentFormat: "post",
        },
      ],
    },
  ],
};

const UPDATE_DRAFT_SCHEMA: McpJsonSchema = {
  type: "object",
  properties: {
    postId: {
      type: "string",
      description: "Draft id from list_drafts or create_draft.",
    },
    caption: {
      ...CAPTION_PROPERTY,
      description:
        "New caption (replaces the old one). Omit the argument to leave the caption unchanged.",
    },
    mediaIds: {
      ...MEDIA_IDS_PROPERTY,
      description: `${MEDIA_IDS_PROPERTY.description} Replaces all media of the draft; [] clears it; omitted = unchanged.`,
    },
    targets: {
      ...TARGETS_PROPERTY,
      description: `${TARGETS_PROPERTY.description} Replaces all targets of the draft; [] clears them; omitted = unchanged.`,
    },
  },
  required: ["postId"],
  additionalProperties: false,
  examples: [
    {
      postId: "9a1c7e52-3b8d-4f60-a2c4-5d6e7f8091a2",
      caption: "Updated caption.",
    },
    { postId: "9a1c7e52-3b8d-4f60-a2c4-5d6e7f8091a2", mediaIds: [] },
  ],
};

function formatResult({ post, targets }: ComposeDraftResult, timeZone: string) {
  return {
    id: post.id,
    status: post.status,
    caption: post.caption,
    mediaIds: post.mediaIds ?? [],
    targets: targets.map((target) => ({
      accountId: target.connectedAccountId,
      platform: target.platform,
      contentFormat: target.contentFormat,
    })),
    createdVia: post.createdVia ?? PostCreatedVia.App,
    createdAt: toZonedIso(post.createdAt, timeZone),
    updatedAt: toZonedIso(post.updatedAt, timeZone),
  };
}

const createDraft: McpToolDefinition = {
  name: "create_draft",
  description:
    "Creates one new draft in the workspace. Use it to prepare content for a person to review; it is NOT scheduled or published (use schedule_posts to schedule, after the user agrees). Needs the draft scope. caption is required (may be empty); mediaIds and targets are optional and can be added later with update_draft. The draft is marked as created through MCP. Returns the saved draft: id, status, caption, mediaIds, targets, createdVia, createdAt, updatedAt. Not idempotent: calling twice creates two drafts, so check list_drafts before repeating a call that returned no result. Limits: caption up to the maximum in the schema, at most 10 media, at most 50 targets. Times in the result use the user's time zone (see get_workspace) with an offset.",
  scope: "draft",
  inputSchema: CREATE_DRAFT_SCHEMA,
  async handler(context, args) {
    assertKnownArgs(args, ["caption", "mediaIds", "targets"]);
    const caption = readRequiredText(args, "caption");
    const mediaIds = readOptionalUuidArray(args, "mediaIds");
    const targets = readOptionalDraftTargets(args, "targets");

    const result = await context.services.drafts.createDraft({
      workspaceId: context.workspaceId,
      authorId: context.userId,
      caption,
      source: {
        createdVia: PostCreatedVia.Mcp,
        clientId: context.clientId,
        clientName: context.clientName,
      },
      ...(mediaIds !== undefined ? { mediaIds } : {}),
      ...(targets !== undefined ? { targets } : {}),
    });
    return {
      targetId: result.post.id,
      data: formatResult(result, context.timeZone),
    };
  },
};

const updateDraft: McpToolDefinition = {
  name: "update_draft",
  description:
    "Changes an existing draft: caption, media or target accounts; anything you omit stays as it is. Use it to revise a draft from list_drafts or create_draft. Needs the draft scope. Only posts with status draft, in_review or ready_to_schedule can be changed (the status does not change); a post that is scheduled, published, failed or imported is rejected with a conflict error. The creation source marker is not changed. Returns the saved draft in the same shape as create_draft. Times in the result use the user's time zone (see get_workspace) with an offset.",
  scope: "draft",
  inputSchema: UPDATE_DRAFT_SCHEMA,
  async handler(context, args) {
    assertKnownArgs(args, ["postId", "caption", "mediaIds", "targets"]);
    const postId = readRequiredUuid(args, "postId");
    const caption = readOptionalText(args, "caption");
    const mediaIds = readOptionalUuidArray(args, "mediaIds");
    const targets = readOptionalDraftTargets(args, "targets");

    const result = await context.services.drafts.updateDraft({
      workspaceId: context.workspaceId,
      actingUserId: context.userId,
      postId: asPostId(postId),
      ...(caption !== undefined ? { caption } : {}),
      ...(mediaIds !== undefined ? { mediaIds } : {}),
      ...(targets !== undefined ? { targets } : {}),
    });
    return {
      targetId: result.post.id,
      data: formatResult(result, context.timeZone),
    };
  },
};

export const MCP_DRAFT_TOOLS: readonly McpToolDefinition[] = [
  createDraft,
  updateDraft,
];
