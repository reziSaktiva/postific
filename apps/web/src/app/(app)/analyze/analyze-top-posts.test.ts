import {
  asConnectedAccountId,
  asPostId,
  SocialPlatform,
} from "@postific/shared";
import { describe, expect, it } from "vitest";

import type { AnalyzePostRow } from "@/domains/publishing";

import { rankTopPosts, topPostsCreateButton } from "./analyze-top-posts";

function row(
  id: string,
  reactions: number | null,
  comments: number | null,
  day = 1,
): AnalyzePostRow {
  return {
    postId: asPostId(id),
    connectedAccountId: asConnectedAccountId("ig"),
    platform: SocialPlatform.Instagram,
    accountHandle: "@ig",
    postType: "Post",
    caption: id,
    publishedAt: new Date(Date.UTC(2026, 10, day)),
    reach: null,
    impressions: null,
    reactions,
    comments,
    engagementRate: null,
  };
}

const ids = (rows: ReturnType<typeof rankTopPosts>) =>
  rows.map((entry) => entry.row.postId);

describe("rankTopPosts", () => {
  const rows = [
    row("a", 10, 1),
    row("b", 30, 0),
    row("c", 20, 9),
    row("d", 5, 4),
    row("e", 1, 2),
    row("f", 40, 3),
    row("g", 0, 8),
  ];

  it("keeps the best five by Reactions, highest first, with rank and count", () => {
    const top = rankTopPosts(rows, "reactions");

    expect(ids(top)).toEqual(["f", "b", "c", "a", "d"]);
    expect(top.map((entry) => entry.rank)).toEqual([1, 2, 3, 4, 5]);
    expect(top.map((entry) => entry.count)).toEqual([40, 30, 20, 10, 5]);
  });

  it("ranks by Comments when asked", () => {
    expect(ids(rankTopPosts(rows, "comments"))).toEqual([
      "c",
      "g",
      "d",
      "f",
      "e",
    ]);
  });

  it("breaks a tie with the newer post first, then the post id", () => {
    const tied = [
      row("old", 7, 0, 1),
      row("new", 7, 0, 9),
      row("b", 7, 0, 5),
      row("a", 7, 0, 5),
    ];

    expect(ids(rankTopPosts(tied, "reactions"))).toEqual([
      "new",
      "a",
      "b",
      "old",
    ]);
  });

  it("lists fewer than five posts as they are", () => {
    expect(
      ids(rankTopPosts([row("a", 2, 0), row("b", 3, 0)], "reactions")),
    ).toEqual(["b", "a"]);
  });

  it("gives an empty list for no posts", () => {
    expect(rankTopPosts([], "reactions")).toEqual([]);
  });

  it("leaves out a post whose metric is not in yet, but keeps a real zero", () => {
    const list = rankTopPosts(
      [row("none", null, null), row("zero", 0, 0), row("some", 2, 0)],
      "reactions",
    );

    expect(ids(list)).toEqual(["some", "zero"]);
  });

  it("does not change the rows it is given", () => {
    const input = [row("a", 1, 0), row("b", 2, 0)];
    rankTopPosts(input, "reactions");
    expect(input.map((r) => r.postId)).toEqual(["a", "b"]);
  });
});

describe("topPostsCreateButton", () => {
  const summary = (current: number, previous: number) => ({
    posts: { current, previous, change: null },
  });

  it("offers 'Create your first post' when no range has a post", () => {
    expect(topPostsCreateButton(summary(0, 0), true)).toBe("first");
  });

  it("offers a plain 'Create a post' when only older posts exist", () => {
    expect(topPostsCreateButton(summary(0, 4), true)).toBe("plain");
    expect(topPostsCreateButton(summary(3, 0), true)).toBe("plain");
  });

  it("offers nothing without a connected channel, or before the answer is in", () => {
    expect(topPostsCreateButton(summary(0, 0), false)).toBeNull();
    expect(topPostsCreateButton(null, true)).toBeNull();
  });
});
