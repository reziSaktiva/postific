"use client";

// Export menu of the Analyze header (T-327, S-010, ADR-169 decision 8, design
// `ScreenAnalyzeRedesign`): "Export as CSV" builds the file in the browser
// from the answer on the page; "Export as PDF" is shown disabled as "Later".
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, Download01Icon } from "@hugeicons/core-free-icons";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { AnalyzeRangeAnswer } from "@/domains/publishing";

import { analyzeCsvFileName, buildAnalyzeCsv } from "../analyze-csv";

/** Hands `content` to the browser as a file download. */
function downloadCsv(fileName: string, content: string) {
  const url = URL.createObjectURL(
    new Blob([content], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function AnalyzeExport({
  answer,
}: {
  /** `null` while there is nothing to export (the first load failed). */
  answer: AnalyzeRangeAnswer | null;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={!answer}>
        <Button type="button" variant="outline" aria-label="Export">
          <HugeiconsIcon icon={Download01Icon} strokeWidth={2} />
          <span className="hidden sm:inline">Export</span>
          <HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={2} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuItem
          onSelect={() => {
            if (answer) {
              downloadCsv(analyzeCsvFileName(answer), buildAnalyzeCsv(answer));
            }
          }}
        >
          Export as CSV
        </DropdownMenuItem>
        <DropdownMenuItem disabled>
          Export as PDF
          <span className="ml-auto text-xs text-muted-foreground">Later</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
