import { describe, expect, it } from "vitest";

import { formatCountDisplay, formatCountFull } from "./format-count";

/** ICU memakai NBSP antara angka dan satuan ringkas ("12.5k"). */
const plain = (text: string) => text.replace(/\u00a0/g, " ");

describe("formatCountDisplay (T-074)", () => {
  it("writes numbers below 10.000 in full (en-GB)", () => {
    expect(formatCountDisplay(0)).toBe("0");
    expect(formatCountDisplay(987)).toBe("987");
    expect(formatCountDisplay(1842)).toBe("1,842");
    expect(formatCountDisplay(9999)).toBe("9,999");
  });

  it("switches to compact en-GB from 10.000", () => {
    expect(plain(formatCountDisplay(10_000))).toBe("10k");
    expect(plain(formatCountDisplay(12_480))).toBe("12.5k");
    expect(plain(formatCountDisplay(1_204_000))).toBe("1.2m");
    expect(plain(formatCountDisplay(2_431_870))).toBe("2.4m");
    expect(plain(formatCountDisplay(2_500_000_000))).toBe("2.5bn");
  });
});

describe("formatCountFull", () => {
  it("always writes the full en-GB number (for screen readers)", () => {
    expect(formatCountFull(0)).toBe("0");
    expect(formatCountFull(12_480)).toBe("12,480");
    expect(formatCountFull(2_431_870)).toBe("2,431,870");
  });
});
