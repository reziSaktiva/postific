import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, ArrowUp01Icon } from "@hugeicons/core-free-icons";

import { Badge } from "@/components/ui/badge";
import type { MetricChange } from "@/domains/publishing";

import { formatChangeLabel } from "../analyze-format";

/**
 * Change against the previous range (T-322): green up arrow or red down
 * arrow with "+33%" or "-0.6pt". Nothing is drawn when there is no change to
 * show (`null`: no data on a side, previous 0, or it rounds to 0).
 */
export function AnalyzeChangeBadge({
  change,
}: {
  change: MetricChange | null;
}) {
  if (!change) return null;
  return (
    <Badge variant={change.direction === "up" ? "success" : "destructive"}>
      <HugeiconsIcon
        icon={change.direction === "up" ? ArrowUp01Icon : ArrowDown01Icon}
        size={12}
        aria-hidden
      />
      {formatChangeLabel(change)}
    </Badge>
  );
}
