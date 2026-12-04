import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  ContentFormat,
  MediaType,
  MemberRole,
  SocialPlatform,
  asMcpGrantId,
  asUserId,
  asWorkspaceId,
} from "@postific/shared";
import { describe, expect, it, vi } from "vitest";

import {
  assertActorCanSchedule,
  assertContentFormatAllowed,
  assertMediaCountMeetsMinimum,
  assertMediaCountWithinLimit,
  assertReelMediaRule,
  assertScheduleSafetyCheck,
  PublishingDomainError,
  type ScheduleContentOutcome,
} from "@/domains/publishing";
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/lib/utils/errors";

import { translateDomainMessage } from "./domain-messages";
import { runMcpTool, type McpGateDeps } from "./run-tool";
import { MCP_SCHEDULE_TOOLS } from "./tools/schedule-tools";
import type { McpToolDefinition } from "./tool-types";
import { fakeIdentity } from "./test-support";

/**
 * T-336.2 (King Rezi 2026-12-03): domain errors that pass through the MCP gate
 * are English at the boundary, the domains keep their text. The mapped paths
 * named by King Rezi: schedule_posts, create_draft, upload_media, Safety Check.
 */

const INDONESIAN =
  /\b(yang|dan|atau|untuk|tidak|harus|wajib|dengan|akun|boleh|jadwal|maksimum|maksimal|minimal|karakter|konten|pengguna|bisa|sudah|belum|lihat|kosong|hanya|dari|adalah|bukan|jika|bila|sampai|ditolak|gagal|coba|ulangi|pesan|waktu|zona|tanggal|isi|dalam|pada|semua|setiap|satu|lebih|kurang|salah|argumen|daftar|ukuran|terlalu|tahun|hari|detik|menit|jam|pilih|tambahkan|ganti|dipilih|ditemukan|milik|anda|batas|format yang|tipe|berstatus)\b/i;

function messageOf(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("expected a throw: " + run.toString().slice(0, 120));
}

const NOW = new Date("2026-11-01T00:00:00Z");
const IG_POST = {
  platform: SocialPlatform.Instagram,
  contentFormat: ContentFormat.Post,
};

describe("real domain errors reach clients in English (Safety Check and format rules)", () => {
  const safety = (overrides: Record<string, unknown> = {}) =>
    messageOf(() =>
      assertScheduleSafetyCheck({
        caption: "Hello",
        mediaCount: 1,
        scheduledAt: new Date("2026-11-10T09:00:00Z"),
        targets: [IG_POST],
        now: NOW,
        ...overrides,
      } as never),
    );

  const cases: [string, string][] = [
    ["invalid time", safety({ scheduledAt: new Date("x") })],
    ["past time", safety({ scheduledAt: new Date("2026-10-01T00:00:00Z") })],
    ["too far", safety({ scheduledAt: new Date("2027-03-01T00:00:00Z") })],
    ["caption required", safety({ caption: "  " })],
    [
      "story mixed with caption",
      safety({
        targets: [
          IG_POST,
          {
            platform: SocialPlatform.Instagram,
            contentFormat: ContentFormat.Story,
          },
        ],
      }),
    ],
    ["too many media", safety({ mediaCount: 11 })],
    ["media required", safety({ mediaCount: 0 })],
    [
      "pinterest without a board (not schedulable through MCP)",
      safety({
        targets: [
          {
            platform: SocialPlatform.Pinterest,
            contentFormat: ContentFormat.Pin,
          },
        ],
      }),
    ],
    [
      "two pinterest accounts",
      safety({
        targets: [1, 2].map(() => ({
          platform: SocialPlatform.Pinterest,
          contentFormat: ContentFormat.Pin,
          platformOptions: { boardId: "b" },
        })),
      }),
    ],
    [
      "format not allowed",
      messageOf(() =>
        assertContentFormatAllowed(SocialPlatform.Twitter, ContentFormat.Reel),
      ),
    ],
    [
      "media over format max",
      messageOf(() => assertMediaCountWithinLimit(3, [ContentFormat.Reel])),
    ],
    [
      "media under minimum",
      messageOf(() => assertMediaCountMeetsMinimum(0, [IG_POST])),
    ],
    [
      "reel needs a video",
      messageOf(() =>
        assertReelMediaRule(
          [
            {
              platform: SocialPlatform.Instagram,
              contentFormat: ContentFormat.Reel,
            },
          ],
          [{ type: MediaType.Image }] as never,
        ),
      ),
    ],
    ["role", messageOf(() => assertActorCanSchedule("viewer" as MemberRole))],
  ];

  it.each(cases)("%s", (_name, original) => {
    // The domain speaks English since S-012...
    expect(original).not.toMatch(INDONESIAN);
    // ...and the boundary adds the MCP guidance and keeps the facts.
    const english = translateDomainMessage(original);
    expect(english).not.toBe(original);
    expect(english).not.toMatch(INDONESIAN);
  });

  it("keeps the facts: limits, formats and platforms", () => {
    const format = translateDomainMessage(
      messageOf(() =>
        assertContentFormatAllowed(SocialPlatform.Twitter, ContentFormat.Reel),
      ),
    );
    expect(format).toContain('"reel"');
    expect(format).toContain("list_accounts");
    expect(
      translateDomainMessage(
        messageOf(() => assertMediaCountWithinLimit(11, [ContentFormat.Post])),
      ),
    ).toMatch(/\(11\).*maximum of 10/);
    expect(translateDomainMessage(safety({ mediaCount: 0 }))).toMatch(
      /Instagram cannot be published without media\. Add at least 1/,
    );
    expect(
      translateDomainMessage(
        safety({ scheduledAt: new Date("2027-03-01T00:00:00Z") }),
      ),
    ).toMatch(/at most 30 days from now/);
  });
});

describe("literal messages of the draft, schedule and upload use-cases", () => {
  const samples: string[] = [
    "Nothing to change: provide at least one of caption, mediaIds, or targets.",
    "Draft not found.",
    "Caption is too long (5000 characters). The maximum is 2200 characters.",
    "This post is already scheduled, so it can't be changed through update_draft. Cancel its schedule in the Postific app first if you want to change it.",
    "Only posts with status draft, in_review, or ready_to_schedule can be changed through update_draft (current status: published).",
    "One of the selected media was not found or does not belong to this workspace.",
    "The same media was selected more than once. Each media can be used only once.",
    "The same account was selected more than once. Each account can be a target only once.",
    "Add at least one content item to schedule.",
    "Choose at least one destination account. Content without a target can't be scheduled.",
    "Targets (4) exceed the number of connected accounts in this workspace (3).",
    "Account @brand (instagram) is not active and needs to be reconnected. Reconnect it in Settings > Connected Accounts, then schedule again.",
    "Account @brand (instagram) is not active. Reconnect it in Settings > Connected Accounts, then schedule again.",
    "One of the selected accounts was not found among this workspace's connected accounts.",
    'Content format "xyz" is not recognized.',
    "The social provider rejected this schedule. The post was marked failed; check Publish > History or try scheduling again.",
    "Something went wrong while scheduling this content. Try again later.",
    "The post can't be scheduled — its status is not Draft, In Review, or Ready to Schedule, one of the accounts does not belong to this workspace, or the post was not found.",
    "The post can't be updated — it was not found or its status is not Draft, In Review, or Ready to Schedule.",
    "This post has media, but media storage is not connected. Publishing was canceled so the content does not go live without its media.",
    "Some media in this post was not found. Publishing was canceled so the media order and content do not change.",
    "Post not found.",
    "Post history not found.",
    "Media not found.",
    "Workspace tidak ditemukan.",
    "Unsupported file type: application/pdf.",
    "File size (60000000 bytes) exceeds the maximum of 52428800 bytes (50 MB).",
    "Anda bukan anggota aktif workspace ini.",
  ];

  it.each(samples)("%s", (original) => {
    const english = translateDomainMessage(original);
    expect(english).not.toBe(original);
    expect(english).not.toMatch(INDONESIAN);
  });

  it("returns an unmapped message unchanged, never hides it", () => {
    expect(translateDomainMessage("Pesan baru yang belum dipetakan.")).toBe(
      "Pesan baru yang belum dipetakan.",
    );
    expect(translateDomainMessage("Already English.")).toBe("Already English.");
  });
});

/**
 * Drift guard: every message literal thrown (or kept as a `*_MESSAGE`
 * constant) in the domain files the MCP write tools reach must be mapped, so
 * a new Bahasa Indonesia message fails here instead of reaching clients.
 */
describe("every message of the reachable domain files is mapped", () => {
  const root = join(__dirname, "../../domains");
  const files = [
    "publishing/content-format-matrix.ts",
    "publishing/story-caption-constraints.ts",
    "publishing/schedule-safety-check.ts",
    "publishing/schedule-time-constraints.ts",
    "publishing/pinterest-board-constraints.ts",
    "publishing/readonly-terminal-status.ts",
    "publishing/rbac.ts",
    "publishing/services/compose-draft.use-case.ts",
    "publishing/services/schedule-contents.use-case.ts",
    "publishing/services/resolve-draft-media-ids.ts",
    "publishing/services/resolve-schedule-targets.ts",
    "publishing/services/schedule-posts.use-case.ts",
    "publishing/services/resolve-outstand-post-media.ts",
    "media/services/upload-media.use-case.ts",
  ];

  function literals(source: string): string[] {
    const found: string[] = [];
    const patterns = [
      /new (?:ValidationError|NotFoundError|ConflictError|AuthorizationError|PublishingDomainError)\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g,
      /_MESSAGE\s*=\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g,
    ];
    for (const pattern of patterns) {
      for (const match of source.matchAll(pattern)) {
        // A conditional part (`${cond ? "..." : ""}`) is left out, the rest is
        // filled with a number: enough to match the pattern of the message.
        found.push(
          match[2].replace(/\$\{([^}]*)\}/g, (_all, expr: string) =>
            expr.includes("?") ? "" : "1",
          ),
        );
      }
    }
    return found;
  }

  // Messages that are English already, or are not shown to MCP clients.
  const IGNORED = /^(Content format|\d)/;

  it.each(files)("%s", (file) => {
    const found = literals(readFileSync(join(root, file), "utf8")).filter(
      (text) => INDONESIAN.test(text) && !IGNORED.test(text),
    );
    for (const original of found) {
      const english = translateDomainMessage(original);
      expect(english, `unmapped message in ${file}: ${original}`).not.toMatch(
        INDONESIAN,
      );
    }
  });
});

describe("the gate and schedule_posts apply the mapping", () => {
  const WS = asWorkspaceId("ws-1");
  const claims = {
    userId: asUserId("user-1"),
    clientId: "client-1",
    workspaceId: WS,
    scopes: ["read" as const, "draft" as const, "schedule" as const],
  };

  async function throwing(error: Error, scope: "draft" | "schedule") {
    const tool: McpToolDefinition = {
      name: scope === "draft" ? "create_draft" : "schedule_posts",
      description: "",
      scope,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      handler: vi.fn(async () => {
        throw error;
      }),
    };
    const deps = {
      access: {
        authorizeCall: vi.fn(async () => ({
          grantId: asMcpGrantId("g-1"),
          userId: claims.userId,
          workspaceId: WS,
          clientId: claims.clientId,
          clientName: "Claude",
          role: MemberRole.Creator,
          grantScopes: [scope],
        })),
        recordAudit: vi.fn(async () => ({}) as never),
        consumeQuota: vi.fn(async () => undefined),
      },
      services: { identity: fakeIdentity() },
    } as unknown as McpGateDeps;
    const result = await runMcpTool(deps, claims, tool, {});
    const text = (result.content as { text: string }[])[0].text;
    return JSON.parse(text).error as { code: string; message: string };
  }

  it.each([
    [
      new PublishingDomainError(
        "The selected time has already passed. Choose a future date or time.",
      ),
      "invalid_input",
      "schedule",
    ],
    [
      new ValidationError(
        "One of the selected media was not found or does not belong to this workspace.",
      ),
      "invalid_input",
      "draft",
    ],
    [
      new ValidationError("Unsupported file type: image/bmp."),
      "invalid_input",
      "draft",
    ],
    [new NotFoundError("Draft not found."), "not_found", "draft"],
    [
      new ConflictError(
        "This post is already scheduled, so it can't be changed through update_draft. Cancel its schedule in the Postific app first if you want to change it.",
      ),
      "conflict",
      "draft",
    ],
    [
      new AuthorizationError(
        "You do not have permission to schedule content (Schedule).",
      ),
      "not_permitted",
      "schedule",
    ],
  ] as const)("translates %s", async (error, code, scope) => {
    const result = await throwing(error, scope);
    expect(result.code).toBe(code);
    expect(result.message).not.toMatch(INDONESIAN);
    expect(result.message).not.toBe(error.message);
  });

  it("returns an unmapped domain message unchanged", async () => {
    const result = await throwing(
      new ValidationError("Pesan baru yang belum dipetakan."),
      "draft",
    );
    expect(result.message).toBe("Pesan baru yang belum dipetakan.");
  });

  it("translates the per-content failures of schedule_posts", async () => {
    const outcomes: ScheduleContentOutcome[] = [
      {
        index: 0,
        status: "failed",
        kind: "invalid",
        message:
          "Choose at least one destination account. Content without a target can't be scheduled.",
      },
      {
        index: 1,
        status: "failed",
        kind: "schedule_failed",
        message:
          "The social provider rejected this schedule. The post was marked failed; check Publish > History or try scheduling again.",
      },
      {
        index: 2,
        status: "failed",
        kind: "internal",
        message:
          "Something went wrong while scheduling this content. Try again later.",
      },
    ] as never;
    const tool = MCP_SCHEDULE_TOOLS[0];
    const output = await tool.handler(
      {
        workspaceId: WS,
        userId: claims.userId,
        actorRole: MemberRole.Creator,
        clientId: "c",
        clientName: null,
        grantScopes: ["schedule"],
        timeZone: "UTC",
        consumeQuota: async () => undefined,
        services: {
          scheduleContents: { execute: async () => outcomes },
        },
      } as never,
      {
        posts: [
          {
            caption: "x",
            scheduledAt: "2026-11-10T09:00:00",
            targets: [
              {
                accountId: "11111111-1111-4111-8111-111111111111",
                contentFormat: "post",
              },
            ],
          },
        ],
      },
    );
    const results = (
      output.data as { results: { error: { message: string } }[] }
    ).results;
    for (const result of results) {
      expect(result.error.message).not.toMatch(INDONESIAN);
    }
  });
});
