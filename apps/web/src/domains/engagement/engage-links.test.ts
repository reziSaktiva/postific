import { asPostId } from "@postific/shared";
import { describe, expect, it } from "vitest";

import { engagePostHref, parseEngagePostId } from "./engage-links";

describe("engagePostHref", () => {
  it("links to the whole inbox when no post is named", () => {
    expect(engagePostHref()).toBe("/engage");
  });

  it("names the post in the query string", () => {
    expect(engagePostHref(asPostId("0f6c-1"))).toBe("/engage?postId=0f6c-1");
  });

  it("encodes characters that would break the query", () => {
    expect(engagePostHref(asPostId("a&b=c"))).toBe("/engage?postId=a%26b%3Dc");
  });
});

describe("parseEngagePostId", () => {
  const ID = "0f6c2d1e-8a3b-4c5d-9e7f-1a2b3c4d5e6f";

  it("returns the post id when the param is one UUID", () => {
    expect(parseEngagePostId(ID)).toBe(ID);
  });

  it("reads back what engagePostHref wrote", () => {
    const href = engagePostHref(asPostId(ID));
    const param = new URL(href, "http://localhost").searchParams.get("postId");
    expect(parseEngagePostId(param ?? undefined)).toBe(ID);
  });

  it("falls back to null for a missing, repeated, empty or malformed param", () => {
    expect(parseEngagePostId(undefined)).toBeNull();
    expect(parseEngagePostId([ID, ID])).toBeNull();
    expect(parseEngagePostId("")).toBeNull();
    expect(parseEngagePostId("   ")).toBeNull();
    expect(parseEngagePostId("not-a-uuid")).toBeNull();
    expect(parseEngagePostId(`${ID}'; DROP TABLE posts`)).toBeNull();
  });
});
