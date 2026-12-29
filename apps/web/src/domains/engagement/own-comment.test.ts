import { describe, expect, it } from "vitest";

import { isOwnComment } from "./own-comment";

describe("isOwnComment (T-368)", () => {
  it("matches the account handle whatever the case, leading @ or spacing", () => {
    expect(isOwnComment("Insvire.Demo", "@insvire.demo")).toBe(true);
    expect(isOwnComment("@insvire.demo", "insvire.demo")).toBe(true);
    expect(isOwnComment(" insvire.demo ", "@Insvire.Demo")).toBe(true);
  });

  it("does not match someone else, including a handle that only contains it", () => {
    expect(isOwnComment("insvire.demo.fan", "@insvire.demo")).toBe(false);
    expect(isOwnComment("insvireXdemo", "@insvire_demo")).toBe(false);
  });

  it("never matches an unknown author or account", () => {
    expect(isOwnComment("", "")).toBe(false);
    expect(isOwnComment("@", "@")).toBe(false);
    expect(isOwnComment("someone", undefined)).toBe(false);
  });
});
