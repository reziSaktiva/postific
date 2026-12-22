import {
  asConnectedAccountId,
  asUserId,
  asWorkspaceId,
  type IOutstandAdapter,
} from "@postific/shared";
import { describe, expect, it } from "vitest";

import type { IEngagementRepository } from "../repositories/engagement.repository";
import type { InboxItemFilter } from "../types";
import { EngagementService } from "./engagement.service";

const WS = asWorkspaceId("ws-1");
const USER = asUserId("user-1");
const IG = asConnectedAccountId("ig");
const FB = asConnectedAccountId("fb");
const SINCE = new Date("2026-11-25T00:00:00.000Z");

function makeService(unreadByAccount: Record<string, number>) {
  const asked: InboxItemFilter[] = [];
  const repository = {
    countInboxItems: async (filter: InboxItemFilter) => {
      asked.push(filter);
      const unread = unreadByAccount[filter.connectedAccountId ?? ""] ?? 0;
      // `total` is deliberately larger: only the unread count may be used.
      return { total: unread + 10, unread };
    },
  } as unknown as IEngagementRepository;
  const service = new EngagementService(
    repository,
    {} as IOutstandAdapter,
    {} as never,
    {} as never,
  );
  return { service, asked };
}

describe("EngagementService.countUnrepliedByAccount", () => {
  it("returns the unread count of each requested account since the cutoff", async () => {
    const { service, asked } = makeService({ ig: 7, fb: 0 });

    const result = await service.countUnrepliedByAccount(WS, USER, {
      connectedAccountIds: [IG, FB],
      since: SINCE,
    });

    expect(result).toEqual([
      { connectedAccountId: IG, count: 7 },
      { connectedAccountId: FB, count: 0 },
    ]);
    expect(asked).toEqual([
      { workspaceId: WS, connectedAccountId: IG, receivedSince: SINCE },
      { workspaceId: WS, connectedAccountId: FB, receivedSince: SINCE },
    ]);
  });

  it("asks nothing when no account is requested", async () => {
    const { service, asked } = makeService({});

    const result = await service.countUnrepliedByAccount(WS, USER, {
      connectedAccountIds: [],
      since: SINCE,
    });

    expect(result).toEqual([]);
    expect(asked).toEqual([]);
  });
});
