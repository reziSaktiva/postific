import { describe, expect, it } from "vitest";

import {
  channelFilterLabel,
  customRangeProblem,
  dateToKey,
  formatChangeLabel,
  formatRangeText,
  keyToDate,
} from "./analyze-format";

describe("formatChangeLabel", () => {
  it("signs percent and points the way the badges show them", () => {
    expect(
      formatChangeLabel({ direction: "up", value: 33, unit: "percent" }),
    ).toBe("+33%");
    expect(
      formatChangeLabel({ direction: "down", value: -8, unit: "percent" }),
    ).toBe("-8%");
    expect(
      formatChangeLabel({ direction: "down", value: -0.6, unit: "points" }),
    ).toBe("-0.6pt");
    expect(
      formatChangeLabel({ direction: "up", value: 1, unit: "points" }),
    ).toBe("+1.0pt");
  });
});

describe("formatRangeText", () => {
  it("shows dates with the year on the end date", () => {
    expect(
      formatRangeText({ startDate: "2026-11-02", endDate: "2026-12-01" }),
    ).toBe("Nov 2 – Dec 1, 2026");
  });

  it("adds the first year when the range crosses a year and collapses one day", () => {
    expect(
      formatRangeText({ startDate: "2025-12-20", endDate: "2026-01-10" }),
    ).toBe("Dec 20, 2025 – Jan 10, 2026");
    expect(
      formatRangeText({ startDate: "2026-12-01", endDate: "2026-12-01" }),
    ).toBe("Dec 1, 2026");
  });
});

describe("channelFilterLabel", () => {
  const options = [
    { id: "ig", handle: "@ig" },
    { id: "fb", handle: "Kopi" },
    { id: "tt", handle: "@tt" },
  ];
  it("names all, one, or a count", () => {
    expect(channelFilterLabel(["ig", "fb", "tt"], options)).toBe(
      "All channels",
    );
    expect(channelFilterLabel(["fb"], options)).toBe("Kopi");
    expect(channelFilterLabel(["ig", "tt"], options)).toBe("2 channels");
  });
});

describe("customRangeProblem", () => {
  const today = "2026-12-01";
  it("accepts a normal range ending today", () => {
    expect(
      customRangeProblem({ startDate: "2026-11-01", endDate: today }, today),
    ).toBeNull();
  });

  it.each([
    [{ startDate: "2026-11-10", endDate: "2026-11-01" }, "before the start"],
    [{ startDate: "2026-11-01", endDate: "2026-12-02" }, "future"],
    [{ startDate: "1999-12-31", endDate: "2000-01-05" }, "too far back"],
    [{ startDate: "2025-11-01", endDate: "2026-11-30" }, "at most 366"],
  ])("rejects %j", (range, text) => {
    expect(customRangeProblem(range, today)).toContain(text);
  });

  it("allows exactly 366 days", () => {
    expect(
      customRangeProblem(
        { startDate: "2025-12-01", endDate: "2026-12-01" },
        today,
      ),
    ).toBeNull();
  });
});

describe("day keys and local dates", () => {
  it("round-trip without a time zone shift", () => {
    expect(dateToKey(keyToDate("2026-03-08"))).toBe("2026-03-08");
    expect(dateToKey(keyToDate("2026-11-01"))).toBe("2026-11-01");
  });
});
