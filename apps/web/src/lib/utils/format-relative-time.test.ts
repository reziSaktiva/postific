import { describe, expect, it } from "vitest";

import { formatRelativeTime } from "./format-relative-time";

describe("formatRelativeTime — tanggal absolut mengikuti zona (T-147)", () => {
  const now = new Date("2026-10-28T12:00:00Z");
  // 2026-10-01T02:00Z: 1 Oct in WIB (09:00), 30 Sep di New_York (22:00 EDT)
  const old = new Date("2026-10-01T02:00:00Z");

  it("WIB: 1 Oct 2026", () => {
    expect(formatRelativeTime(old, "Asia/Jakarta", now)).toContain("1 Oct");
  });

  it("New_York: 30 Sep 2026", () => {
    expect(formatRelativeTime(old, "America/New_York", now)).toContain(
      "30 Sep",
    );
  });

  it("relatif tidak bergantung zona", () => {
    const recent = new Date("2026-10-28T10:00:00Z");
    expect(formatRelativeTime(recent, "America/New_York", now)).toBe(
      "2 hours ago",
    );
    expect(formatRelativeTime(recent, "Asia/Jakarta", now)).toBe("2 hours ago");
  });
});
