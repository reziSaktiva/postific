import { describe, expect, it } from "vitest";

import {
  ANALYZE_POSTS_TRUNCATED_NOTICE,
  type AnalyzePostRow,
  type AnalyzeRangeAnswer,
} from "@/domains/publishing";

import {
  analyzeCsvFileName,
  buildAnalyzeCsv,
  csvCell,
  CSV_BOM,
} from "./analyze-csv";

const change = (value: number, unit: "percent" | "points" = "percent") => ({
  direction: value < 0 ? ("down" as const) : ("up" as const),
  value,
  unit,
});

const metric = (
  current: number | null,
  previous: number | null = null,
  withChange: ReturnType<typeof change> | null = null,
) => ({ current, previous, change: withChange });

function post(patch: Partial<AnalyzePostRow>): AnalyzePostRow {
  return {
    postId: "p1" as AnalyzePostRow["postId"],
    connectedAccountId: "ch0",
    platform: "instagram",
    accountHandle: "@ig0",
    caption: "Hello",
    publishedAt: new Date("2026-11-20T03:00:00.000Z"),
    reach: 100,
    impressions: 150,
    reactions: 10,
    comments: 2,
    engagementRate: 0.065,
    ...patch,
  } as AnalyzePostRow;
}

function answer(patch: Partial<AnalyzeRangeAnswer> = {}): AnalyzeRangeAnswer {
  return {
    selection: {
      preset: "30d",
      current: { startDate: "2026-11-02", endDate: "2026-12-01" },
      previous: { startDate: "2026-10-03", endDate: "2026-11-01" },
      channelIds: ["ch0"],
    },
    today: "2026-12-01",
    channelOptions: [],
    summary: {
      posts: {
        current: 3,
        previous: 2,
        change: change(50),
      },
      reach: metric(9860, 7400, change(33)),
      impressions: metric(null),
      impressionsLabel: "Impressions",
      instagram: null,
      followers: metric(null),
      reactions: metric(10, 20, change(-50)),
      comments: metric(4),
      engagementRate: metric(0.065, 0.059, change(0.6, "points")),
      accounts: 2,
    },
    channels: [
      {
        connectedAccountId: "ch0",
        platform: "instagram",
        accountHandle: "@ig0",
        posts: { current: 3, previous: 2, change: null },
        reach: metric(9860),
        reactions: metric(10),
        comments: metric(null),
        engagementRate: metric(0.065),
      },
    ],
    posts: [],
    postsTruncated: false,
    ...patch,
  } as unknown as AnalyzeRangeAnswer;
}

/** The file as rows of raw lines, without the BOM and the closing break. */
const lines = (csv: string) => csv.replace(CSV_BOM, "").trimEnd().split("\r\n");

describe("csvCell", () => {
  it("leaves plain text and numbers as they are, and empties null", () => {
    expect(csvCell("Reach")).toBe("Reach");
    expect(csvCell(9860)).toBe("9860");
    expect(csvCell(0)).toBe("0");
    expect(csvCell(null)).toBe("");
  });

  it("wraps text with a comma, quote or line break and doubles the quotes (RFC 4180)", () => {
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("line1\nline2")).toBe('"line1\nline2"');
    expect(csvCell("line1\r\nline2")).toBe('"line1\r\nline2"');
  });

  it.each(["=SUM(A1:A2)", "+1+1", "-2+3", "@cmd", "\tx", "\rx"])(
    "prefixes a single quote to %j so a spreadsheet never runs it as a formula",
    (text) => {
      expect(
        csvCell(text).replace(/^"|"$/g, "").startsWith(`'${text[0]}`),
      ).toBe(true);
    },
  );

  it("guards before quoting, so a formula with a comma stays one text cell", () => {
    expect(csvCell('=HYPERLINK("http://x","y")')).toBe(
      '"\'=HYPERLINK(""http://x"",""y"")"',
    );
  });

  it("does not guard text that only contains a formula character later", () => {
    expect(csvCell("a=b")).toBe("a=b");
    expect(csvCell("Reach - Nov")).toBe("Reach - Nov");
  });

  it("writes generated text as it is, only escaped", () => {
    expect(csvCell({ trusted: "up 8%" })).toBe("up 8%");
    expect(csvCell({ trusted: "a,b" })).toBe('"a,b"');
  });
});

describe("analyzeCsvFileName", () => {
  it("carries the day keys of the current range", () => {
    expect(analyzeCsvFileName(answer())).toBe(
      "analyze-2026-11-02_2026-12-01.csv",
    );
  });
});

describe("buildAnalyzeCsv", () => {
  it("starts with a UTF-8 BOM, uses CRLF and ends with a line break", () => {
    const csv = buildAnalyzeCsv(answer());
    expect(csv.startsWith("﻿Summary,")).toBe(true);
    expect(csv.endsWith("\r\n")).toBe(true);
    expect(csv.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
  });

  it("writes the Summary with the range, values, changes and empty cells for 'No data yet'", () => {
    const out = lines(buildAnalyzeCsv(answer()));
    expect(out.slice(0, 10)).toEqual([
      "Summary,2026-11-02 to 2026-12-01,Compared to 2026-10-03 to 2026-11-01",
      "Metric,Current,Previous,Change",
      "Posts,3,2,up 50%",
      "Reach,9860,7400,up 33%",
      // No stored metric: empty, never 0.
      "Impressions,,,",
      "Reactions,10,20,down 50%",
      // Previous side has no data: only that cell is empty.
      "Comments,4,,",
      "Engagement rate,6.5%,5.9%,up 0.6 pt",
      "Followers,,,",
      "Accounts,2,,",
    ]);
  });

  it("says that the Top 5 column holds Views for Instagram posts", () => {
    expect(buildAnalyzeCsv(answer())).toContain(
      "Reach,Impressions (Views on Instagram),Reactions",
    );
  });

  it("names Impressions Views and adds Shares, Saves, Stories and Followers for a single Instagram channel", () => {
    const instagram = answer({
      summary: {
        ...answer().summary,
        impressions: metric(7897, 7000, change(13)),
        impressionsLabel: "Views",
        instagram: {
          status: "ok",
          shares: metric(64, 51, change(25)),
          saves: metric(118, 131, change(-10)),
          stories: metric(3240),
        },
        followers: metric(3972, 3840, change(3)),
      },
    });
    const out = lines(buildAnalyzeCsv(instagram));
    expect(out).toContain("Views,7897,7000,up 13%");
    expect(out).not.toContain("Impressions,7897,7000,up 13%");
    expect(out).toContain("Shares,64,51,up 25%");
    expect(out).toContain("Saves,118,131,down 10%");
    expect(out).toContain("Stories,3240,,");
    expect(out).toContain("Followers,3972,3840,up 3%");
  });

  it("writes unavailable, not an empty cell, when the live Instagram read failed", () => {
    const failed = answer({
      summary: {
        ...answer().summary,
        instagram: {
          status: "unavailable",
          shares: metric(null),
          saves: metric(null),
          stories: metric(null),
        },
      },
    });
    const out = lines(buildAnalyzeCsv(failed));
    expect(out).toContain("Shares,unavailable,unavailable,unavailable");
    expect(out).toContain("Saves,unavailable,unavailable,unavailable");
    expect(out).toContain("Stories,unavailable,unavailable,unavailable");
  });

  it("writes changes as words and never starts a cell with + or -, which a spreadsheet reads as a formula", () => {
    const withPoints = answer({
      summary: {
        ...answer().summary,
        engagementRate: metric(0.05, 0.056, change(-0.6, "points")),
      },
    });
    const csv = buildAnalyzeCsv(withPoints);
    expect(csv).toContain("Engagement rate,5.0%,5.6%,down 0.6 pt");
    // No generated cell starts with a formula character.
    expect(csv).not.toMatch(/(^|,)[=+\-]/m);
  });

  it("leaves Posts empty when neither range has a post, but keeps a real 0", () => {
    const none = answer({
      summary: {
        ...answer().summary,
        posts: { current: 0, previous: 0, change: null },
      },
    });
    expect(lines(buildAnalyzeCsv(none))).toContain("Posts,,,");

    const dropped = answer({
      summary: {
        ...answer().summary,
        posts: {
          current: 0,
          previous: 4,
          change: change(-100),
        },
      },
    });
    expect(lines(buildAnalyzeCsv(dropped))).toContain("Posts,0,4,down 100%");
  });

  it("separates the sections with exactly one blank row, in order", () => {
    const csv = buildAnalyzeCsv(answer()).replace(CSV_BOM, "");
    const titles = csv
      .split("\r\n\r\n")
      .map((block) => block.split("\r\n")[0].split(",")[0]);
    expect(titles).toEqual([
      "Summary",
      "Performance by channel",
      "Top 5 by Reactions",
      "Top 5 by Comments",
    ]);
    expect(csv).not.toContain("\r\n\r\n\r\n");
  });

  it("writes one row per channel with the platform name and empty 'No data yet' cells", () => {
    const out = lines(buildAnalyzeCsv(answer()));
    const at = out.indexOf("Performance by channel");
    expect(out[at + 1]).toBe(
      "Channel,Platform,Posts,Reach,Reactions,Comments,Engagement rate",
    );
    expect(out[at + 2]).toBe("ig0,Instagram,3,9860,10,,6.5%");
  });

  it("ranks the Top 5 by Reactions and by Comments separately, newest first on ties", () => {
    const rows = [
      post({
        postId: "a" as AnalyzePostRow["postId"],
        caption: "A",
        reactions: 5,
        comments: 9,
      }),
      post({
        postId: "b" as AnalyzePostRow["postId"],
        caption: "B",
        reactions: 8,
        comments: 1,
      }),
      post({
        postId: "c" as AnalyzePostRow["postId"],
        caption: "C",
        reactions: null,
        comments: null,
      }),
    ];
    const out = lines(buildAnalyzeCsv(answer({ posts: rows })));
    const react = out.indexOf("Top 5 by Reactions");
    const comm = out.indexOf("Top 5 by Comments");

    expect(out[react + 2]).toBe(
      "1,ig0,Instagram,2026-11-20T03:00:00.000Z,B,100,150,8,1,6.5%",
    );
    expect(out[react + 3]).toBe(
      "2,ig0,Instagram,2026-11-20T03:00:00.000Z,A,100,150,5,9,6.5%",
    );
    // Post C has no metrics yet: it has nothing to rank, so it is left out.
    expect(out.join("\n")).not.toMatch(/,C,/);
    expect(out[comm + 2]).toContain(",A,");
    expect(out[comm + 3]).toContain(",B,");
  });

  it("keeps at most 5 posts per Top 5", () => {
    const rows = Array.from({ length: 8 }, (_, i) =>
      post({
        postId: `p${i}` as AnalyzePostRow["postId"],
        caption: `c${i}`,
        reactions: i,
      }),
    );
    const out = lines(buildAnalyzeCsv(answer({ posts: rows })));
    const react = out.indexOf("Top 5 by Reactions");
    const comm = out.indexOf("Top 5 by Comments");
    // title + header, then the rows, then a blank row before the next title.
    expect(out.slice(react + 2, comm - 1)).toHaveLength(5);
  });

  it("leaves a metric empty on a ranked post when only that metric is missing", () => {
    const out = lines(
      buildAnalyzeCsv(
        answer({
          posts: [
            post({ reach: null, impressions: null, engagementRate: null }),
          ],
        }),
      ),
    );
    const react = out.indexOf("Top 5 by Reactions");
    expect(out[react + 2]).toBe(
      "1,ig0,Instagram,2026-11-20T03:00:00.000Z,Hello,,,10,2,",
    );
  });

  it("escapes user text: caption with commas, quotes and newlines, and formula-looking text", () => {
    const csv = buildAnalyzeCsv(
      answer({
        posts: [
          post({
            caption: 'Sale, "50% off"\nToday',
            accountHandle: "=cmd|' /C calc'!A0",
          }),
        ],
      }),
    );
    expect(csv).toContain('"Sale, ""50% off""\nToday"');
    // The handle is neutralised and, holding a quote-free comma-free text, stays one cell.
    expect(csv).toContain(",'=cmd|' /C calc'!A0,");
    expect(csv).not.toMatch(/,=cmd/);
  });

  it("writes a plain @handle without the @ (Excel reads a leading @ as a formula), and still guards other handle text that starts with @", () => {
    const csv = buildAnalyzeCsv(
      answer({
        posts: [
          post({ accountHandle: "@brand.official_1" }),
          post({ accountHandle: "@SUM(A1:A9)" }),
        ],
      }),
    );
    expect(csv).toContain(",brand.official_1,");
    expect(csv).not.toContain(",@brand.official_1,");
    expect(csv).toContain(",'@SUM(A1:A9),");
  });

  it.each([
    ["@0123", ",'0123,"],
    ["@12345678901234567890", ",'12345678901234567890,"],
    ["@2024.10", ",'2024.10,"],
    ["@1e5", ",'1e5,"],
    ["@true", ",'true,"],
    ["@mar1", ",'mar1,"],
    ["@1mar", ",'1mar,"],
    ["@marco", ",marco,"],
  ])(
    "keeps a handle a spreadsheet would coerce as text: %s",
    (handle, written) => {
      const csv = buildAnalyzeCsv(
        answer({ posts: [post({ accountHandle: handle })] }),
      );
      expect(csv).toContain(written);
    },
  );

  it.each([
    ["@A1", ",A1,"],
    ["@ig\n", null],
    ["@a|b!c", null],
    ["@ig handle", null],
    ["@señor", null],
  ])("plain-handle boundary: %j", (handle, written) => {
    const csv = buildAnalyzeCsv(
      answer({ posts: [post({ accountHandle: handle })] }),
    );
    if (written) {
      expect(csv).toContain(written);
    } else {
      // Guarded: a single quote in front, whatever quoting the text needs.
      expect(csv).toMatch(new RegExp(`,"?'${handle[0]}`));
      expect(csv).not.toMatch(new RegExp(`,"?${handle[0]}${handle[1]}`));
    }
  });

  it("adds the truncation note under both Top 5 sections only when the answer is truncated", () => {
    const plain = buildAnalyzeCsv(answer());
    expect(plain).not.toContain(ANALYZE_POSTS_TRUNCATED_NOTICE);

    const out = lines(buildAnalyzeCsv(answer({ postsTruncated: true })));
    expect(
      out.filter((l) => l === ANALYZE_POSTS_TRUNCATED_NOTICE),
    ).toHaveLength(2);
    const react = out.indexOf("Top 5 by Reactions");
    expect(out[react + 2]).toBe(ANALYZE_POSTS_TRUNCATED_NOTICE);
  });
});
