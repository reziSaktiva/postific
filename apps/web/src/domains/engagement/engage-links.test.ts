import { asPostId } from "@postific/shared";
import { describe, expect, it } from "vitest";

import { engagePostHref } from "./engage-links";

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
