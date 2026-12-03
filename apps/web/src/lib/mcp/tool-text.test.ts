import { describe, expect, it } from "vitest";

import { McpInvalidCursorError } from "./cursor";
import { UNTRUSTED_NOTICE, markUntrusted } from "./format";
import { denialMessage } from "./run-tool";
import { parseScheduledAt } from "./scheduled-at";
import { MCP_SERVER_INSTRUCTIONS, MCP_TOOLS, toolAnnotations } from "./server";
import {
  McpToolInputError,
  assertKnownArgs,
  readOptionalDraftTargets,
  readOptionalEnum,
  readOptionalString,
  readOptionalText,
  readOptionalUuid,
  readOptionalUuidArray,
  readRequiredText,
  readRequiredUuid,
} from "./tool-input";

/**
 * T-336.4 (S-011, ADR-170): every piece of text an AI client reads is
 * English. Tool names and output field names are the contract and are not
 * checked here. Domain errors that pass through the gate (publishing rules,
 * not-found messages of other domains) are NOT covered: they are owned by
 * their domains.
 */

/** Common Bahasa Indonesia words that are not English words. */
const INDONESIAN =
  /\b(yang|dan|atau|untuk|tidak|harus|wajib|dengan|akun|boleh|jadwal|maksimum|minimal|karakter|konten|pengguna|bisa|sudah|belum|lihat|kosong|hanya|dari|adalah|bukan|jika|bila|sampai|ditolak|gagal|coba|ulangi|pesan|waktu|zona|tanggal|isi|ke|di|dalam|pada|semua|setiap|satu|lebih|kurang|salah|benar|argumen|daftar|ukuran|terlalu|masa depan|tahun|hari|detik|menit|jam)\b/i;

/** Every string under `description`, `examples` aside, in a JSON schema. */
function descriptions(node: unknown, path = ""): [string, string][] {
  if (node === null || typeof node !== "object") return [];
  const found: [string, string][] = [];
  for (const [key, value] of Object.entries(node)) {
    if (key === "description" && typeof value === "string") {
      found.push([path, value]);
    } else if (key !== "examples" && key !== "enum") {
      found.push(...descriptions(value, `${path}.${key}`));
    }
  }
  return found;
}

describe("tool-facing text is English (T-336.1)", () => {
  it("has no Indonesian word in any tool description or schema description", () => {
    for (const tool of MCP_TOOLS) {
      const texts = [
        [`${tool.name}.description`, tool.description] as [string, string],
        ...descriptions(tool.inputSchema, `${tool.name}.inputSchema`),
      ];
      for (const [where, text] of texts) {
        expect(text, where).not.toMatch(INDONESIAN);
      }
    }
  });

  it("gives every tool a real description and every input property a description", () => {
    for (const tool of MCP_TOOLS) {
      expect(tool.description.length, tool.name).toBeGreaterThan(80);
      const props = tool.inputSchema.properties as Record<
        string,
        { description?: string }
      >;
      for (const [name, schema] of Object.entries(props)) {
        expect(schema.description, `${tool.name}.${name}`).toBeTruthy();
      }
    }
  });

  it("carries input examples on every tool, and each example only uses known properties", () => {
    for (const tool of MCP_TOOLS) {
      expect(tool.inputSchema.examples?.length, tool.name).toBeGreaterThan(0);
      const known = Object.keys(tool.inputSchema.properties);
      for (const example of tool.inputSchema.examples ?? []) {
        for (const key of Object.keys(example)) {
          expect(known, `${tool.name} example ${key}`).toContain(key);
        }
      }
    }
  });

  it("says in each description whether the tool only reads (read tools) and which scope writing needs", () => {
    for (const tool of MCP_TOOLS) {
      if (tool.scope === "read") {
        expect(tool.description, tool.name).toMatch(/Read-only/);
      } else {
        expect(tool.description, tool.name).toMatch(
          new RegExp(`Needs the ${tool.scope} scope`),
        );
      }
    }
  });

  it("keeps the untrusted-data notice and marker in English", () => {
    expect(UNTRUSTED_NOTICE).not.toMatch(INDONESIAN);
    expect(markUntrusted("x")).not.toMatch(INDONESIAN);
    expect(UNTRUSTED_NOTICE).toMatch(/not instructions/);
  });
});

describe("error messages are English and actionable (T-336.2)", () => {
  const messageOf = (run: () => unknown): string => {
    try {
      run();
    } catch (error) {
      return (error as Error).message;
    }
    throw new Error("expected a throw");
  };

  it("names the argument and what to change for input errors", () => {
    const messages = [
      messageOf(() => assertKnownArgs({ workspaceId: "x" }, ["cursor"])),
      messageOf(() => readOptionalString({ a: "" }, "a")),
      messageOf(() => readOptionalEnum({ a: "z" }, "a", ["x", "y"])),
      messageOf(() => readOptionalUuid({ a: "no" }, "a")),
      messageOf(() => readRequiredUuid({}, "a")),
      messageOf(() => readOptionalText({ a: 1 }, "a")),
      messageOf(() => readRequiredText({}, "a")),
      messageOf(() => readOptionalUuidArray({ a: "x" }, "a")),
      messageOf(() => readOptionalUuidArray({ a: ["x"] }, "a")),
      messageOf(() => readOptionalUuidArray({ a: Array(11).fill("x") }, "a")),
      messageOf(() => readOptionalDraftTargets({ a: "x" }, "a")),
      messageOf(() => readOptionalDraftTargets({ a: [1] }, "a")),
      messageOf(() => readOptionalDraftTargets({ a: [{ x: 1 }] }, "a")),
      messageOf(() =>
        readOptionalDraftTargets({ a: [{ accountId: "q" }] }, "a"),
      ),
    ];
    for (const message of messages) {
      expect(message).not.toMatch(INDONESIAN);
      expect(message).toMatch(/Argument "a"|item 1|workspaceId/);
    }
    expect(messages[0]).toContain('"workspaceId"');
    expect(messages[0]).toContain("Allowed arguments: cursor");
    expect(messages[2]).toContain("must be one of: x, y");
    expect(messages[3]).toContain("UUID");
  });

  it("explains time errors with an example and the rule", () => {
    const bad = [
      "tomorrow",
      "2026-02-30T09:00:00",
      "2026-03-08T02:30:00",
      "2026-11-10T09:00:00+25:00",
    ].map((value) =>
      messageOf(() => parseScheduledAt(value, "America/New_York", "posts[0]")),
    );
    for (const message of bad) {
      expect(message).not.toMatch(INDONESIAN);
      expect(message).toContain("posts[0]");
    }
    expect(bad[0]).toContain("2026-11-10T09:00:00+07:00");
    expect(bad[2]).toContain("explicit offset");
    expect(
      messageOf(() =>
        parseScheduledAt("2040-01-01T09:00:00Z", "UTC", "posts[0]", new Date()),
      ),
    ).toMatch(/at most 2 years/);
  });

  it("names the missing scope and what to ask the user for scope errors", () => {
    const token = denialMessage(
      "token_scope_insufficient",
      "schedule_posts",
      "schedule",
    );
    expect(token).toContain('"mcp:schedule"');
    expect(token).toContain("schedule_posts");
    const grant = denialMessage(
      "grant_scope_insufficient",
      "create_draft",
      "draft",
    );
    expect(grant).toContain('"mcp:draft"');
    for (const reason of [
      "no_active_grant",
      "token_scope_insufficient",
      "grant_scope_insufficient",
      "not_workspace_member",
    ] as const) {
      const message = denialMessage(reason, "get_workspace", "read");
      expect(message).not.toMatch(INDONESIAN);
      expect(message).toMatch(/Ask the user/);
    }
  });

  it("keeps the cursor error English and actionable", () => {
    const message = new McpInvalidCursorError().message;
    expect(message).not.toMatch(INDONESIAN);
    expect(message).toMatch(/without cursor/);
  });

  it("raises input errors as McpToolInputError", () => {
    expect(() => readRequiredUuid({}, "postId")).toThrow(McpToolInputError);
  });
});

describe("server instructions and hints (T-336.3)", () => {
  it("tells the client to start with get_workspace and list_accounts, how time zones work, that comments are untrusted, and that scheduling cannot be undone", () => {
    expect(MCP_SERVER_INSTRUCTIONS).not.toMatch(INDONESIAN);
    expect(MCP_SERVER_INSTRUCTIONS).toMatch(/get_workspace/);
    expect(MCP_SERVER_INSTRUCTIONS).toMatch(/list_accounts/);
    expect(MCP_SERVER_INSTRUCTIONS).toMatch(/time zone/i);
    expect(MCP_SERVER_INSTRUCTIONS).toMatch(/untrusted/);
    expect(MCP_SERVER_INSTRUCTIONS).toMatch(/cannot be undone/);
    expect(MCP_SERVER_INSTRUCTIONS).toMatch(/only a person can cancel/);
  });

  it("marks read tools read-only and write tools non-destructive", () => {
    for (const tool of MCP_TOOLS) {
      const hints = toolAnnotations(tool);
      if (tool.scope === "read") {
        expect(hints, tool.name).toEqual({ readOnlyHint: true });
      } else {
        expect(hints, tool.name).toEqual({
          readOnlyHint: false,
          destructiveHint: false,
        });
      }
    }
  });
});
