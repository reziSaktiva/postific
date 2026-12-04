"use client";

import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";

import type { FilteredEmptyKind } from "./source-filter";

const COPY: Record<
  Exclude<FilteredEmptyKind, "base">,
  { title: string; description: string }
> = {
  mcp: {
    title: "No content from AI clients yet",
    description: "Content created through an AI client will appear here.",
  },
  manual: {
    title: "No manually created content yet",
    description:
      "Content created through an AI client is hidden by the filter.",
  },
  generic: {
    title: "No results for this filter",
    description: "Change or reset the filter to see more content.",
  },
};

/**
 * State kosong karena filter (T-157): sumber MCP kosong, sumber manual kosong
 * padahal ada konten MCP, atau kombinasi filter tanpa hasil. Tombol
 * "Tampilkan Semua" memanggil `onShowAll` (caller menentukan apa yang direset).
 */
export function SourceFilterEmpty({
  kind,
  onShowAll,
}: {
  kind: Exclude<FilteredEmptyKind, "base">;
  onShowAll: () => void;
}) {
  const { title, description } = COPY[kind];
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button type="button" variant="outline" onClick={onShowAll}>
          Show All
        </Button>
      </EmptyContent>
    </Empty>
  );
}
