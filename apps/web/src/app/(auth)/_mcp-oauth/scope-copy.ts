import { MCP_SCOPE_TITLES } from "@/lib/mcp/scope-titles";

/**
 * Teks dan aturan scope di layar persetujuan (KSP-09-F04, rancangan
 * ScreenOauthConsent). Kunci memakai nama scope di kabel OAuth (`mcp:read`,
 * ...), sama dengan yang dibaca plugin consent. `publish` dan `reply` sengaja
 * tidak ada: ditunda (ADR-138), jadi tidak pernah ditampilkan.
 */
export type ConsentScopeCopy = {
  scope: "mcp:read" | "mcp:draft" | "mcp:schedule";
  /** Nama logis (ADR-138), tampil dengan font mono. */
  code: "read" | "draft" | "schedule";
  title: string;
  description: string;
  /** Scope berdampak: tidak tercentang bawaan dan diberi penanda "High impact". */
  impactful: boolean;
};

/** Urutan tampil kanonikal. */
export const CONSENT_SCOPES: readonly ConsentScopeCopy[] = [
  {
    scope: "mcp:read",
    code: "read",
    title: MCP_SCOPE_TITLES.read,
    description:
      "See your connected accounts, media library, drafts, scheduled and published posts, analytics, and comments from your audience. Changes nothing and cannot reply to comments.",
    impactful: false,
  },
  {
    scope: "mcp:draft",
    code: "draft",
    title: MCP_SCOPE_TITLES.draft,
    description:
      "Creates new drafts and edits any draft in this workspace, including drafts in review or ready to schedule. Adds images and videos to the media library from web links. Cannot schedule, publish, or delete anything.",
    impactful: false,
  },
  {
    scope: "mcp:schedule",
    code: "schedule",
    title: MCP_SCOPE_TITLES.schedule,
    description:
      "Creates new posts and schedules them to your connected accounts (not Pinterest). They publish automatically at the set time, even if that is only minutes away. The client cannot edit or cancel them; you can cancel in Postific.",
    impactful: true,
  },
];

/**
 * Scope yang boleh dipilih pengguna: hanya yang diminta klien (plugin menolak
 * scope di luar yang diminta) dan dikenal produk, urut kanonikal.
 */
export function selectableConsentScopes(
  requestedWireScopes: readonly string[],
): ConsentScopeCopy[] {
  return CONSENT_SCOPES.filter((copy) =>
    requestedWireScopes.includes(copy.scope),
  );
}

/** Tercentang bawaan: semua yang tidak berdampak (`read`, `draft`); `schedule` harus dicentang sengaja. */
export function defaultGrantedScopes(
  selectable: readonly ConsentScopeCopy[],
): string[] {
  return selectable.filter((copy) => !copy.impactful).map((copy) => copy.scope);
}

/** Scope non-MCP yang harus ikut dikirim agar tidak dibuang dari consent (refresh token). */
export function passthroughScopes(
  requestedWireScopes: readonly string[],
): string[] {
  return requestedWireScopes.filter(
    (scope) => scope === "offline_access" || scope === "openid",
  );
}
