// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ClientHeader } from "./ClientHeader";

describe("ClientHeader", () => {
  afterEach(cleanup);

  it("lets a long title wrap instead of cutting it off", () => {
    const title = `${"long-client-name-".repeat(4)} is requesting access`;
    render(
      <ClientHeader
        client={{ name: "Claude", hosts: ["claude.ai"], isUnusual: false }}
        title={title}
        description="Self-registered"
      />,
    );

    // jsdom has no layout: the wrapping classes are the observable contract.
    const classes = screen.getByText(title).className.split(" ");
    expect(classes).toContain("break-words");
    expect(classes).not.toContain("truncate");
  });
});
