// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { AnalyzeRangeAnswer } from "@/domains/publishing";

import { AnalyzeExport } from "./AnalyzeExport";

const answer = {
  selection: {
    preset: "30d",
    current: { startDate: "2026-11-02", endDate: "2026-12-01" },
    previous: { startDate: "2026-10-03", endDate: "2026-11-01" },
    channelIds: ["ch0"],
  },
  summary: {
    posts: { current: 3, previous: 2, change: null },
    reach: { current: 9860, previous: null, change: null },
    impressions: { current: null, previous: null, change: null },
    reactions: { current: 10, previous: null, change: null },
    comments: { current: 4, previous: null, change: null },
    engagementRate: { current: 0.05, previous: null, change: null },
    accounts: 1,
  },
  channels: [],
  posts: [],
  postsTruncated: false,
} as unknown as AnalyzeRangeAnswer;

let blobs: Blob[] = [];
let downloads: string[] = [];

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  // jsdom has no object URLs and does not navigate on a download click.
  URL.createObjectURL = (blob: Blob | MediaSource) => {
    blobs.push(blob as Blob);
    return "blob:analyze";
  };
  URL.revokeObjectURL = () => {};
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push(this.download);
  });
});

afterEach(() => {
  cleanup();
  blobs = [];
  downloads = [];
});

function readText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

describe("AnalyzeExport", () => {
  it("downloads the CSV of the view, named after the range", async () => {
    const user = userEvent.setup();
    render(<AnalyzeExport answer={answer} />);

    await user.click(screen.getByRole("button", { name: "Export" }));
    await user.click(screen.getByRole("menuitem", { name: "Export as CSV" }));

    expect(downloads).toEqual(["analyze-2026-11-02_2026-12-01.csv"]);
    expect(blobs).toHaveLength(1);
    expect(blobs[0].type).toBe("text/csv;charset=utf-8");
    const text = await readText(blobs[0]);
    expect(text).toContain("Summary,2026-11-02 to 2026-12-01");
    expect(text).toContain("Reach,9860,,");
    // Nothing stored for Impressions: empty, never 0.
    expect(text).toContain("Impressions,,,");
  });

  it("shows PDF disabled as Later and does nothing when it is clicked", async () => {
    const user = userEvent.setup();
    render(<AnalyzeExport answer={answer} />);

    await user.click(screen.getByRole("button", { name: "Export" }));
    const pdf = screen.getByRole("menuitem", { name: /Export as PDF/ });

    expect(pdf.getAttribute("aria-disabled")).toBe("true");
    expect(pdf.textContent).toContain("Later");
    await user.click(pdf);
    expect(downloads).toEqual([]);
    expect(blobs).toEqual([]);
    // The menu stays open on a disabled item; close it before the next test.
    await user.keyboard("{Escape}");
  });

  it("has nothing to export while there is no answer", async () => {
    const user = userEvent.setup();
    render(<AnalyzeExport answer={null} />);

    const trigger = screen.getByRole("button", { name: "Export" });
    expect((trigger as HTMLButtonElement).disabled).toBe(true);
    await user.click(trigger);
    expect(screen.queryByRole("menuitem")).toBeNull();
  });
});
