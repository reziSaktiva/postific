"use client";

import { useState } from "react";
import type { DateRange } from "react-day-picker";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import {
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
} from "@/components/ui/popover";
import {
  countRangeDays,
  MIN_CUSTOM_START_DATE,
  previousRange,
  type DateKeyRange,
} from "@/domains/publishing";

import {
  customRangeProblem,
  dateToKey,
  formatDateKey,
  formatRangeText,
  keyToDate,
} from "../analyze-format";

/**
 * Content of the custom range popover (T-322): start and end day, a shadcn
 * `Calendar` in range mode that stops at today, the "Compared to" range of
 * equal length, Cancel and Apply. The popover unmounts its content when it
 * closes, so the draft starts from the applied range each time it opens.
 */
export function AnalyzeCustomRange({
  applied,
  today,
  onApply,
  onCancel,
}: {
  /** The custom range in use (or the range now on screen), to start from. */
  applied: DateKeyRange | null;
  /** Today in the user's time zone, "YYYY-MM-DD". */
  today: string;
  onApply: (range: DateKeyRange) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<DateRange | undefined>(
    applied
      ? { from: keyToDate(applied.startDate), to: keyToDate(applied.endDate) }
      : undefined,
  );

  const complete =
    draft?.from && draft.to
      ? { startDate: dateToKey(draft.from), endDate: dateToKey(draft.to) }
      : null;
  const problem = complete ? customRangeProblem(complete, today) : null;

  return (
    <section className="flex flex-col gap-3" aria-label="Custom range">
      <PopoverHeader>
        <PopoverTitle>Custom range</PopoverTitle>
        <PopoverDescription>
          Pick the first and the last day.
        </PopoverDescription>
      </PopoverHeader>
      <span className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Start date
          <Input
            readOnly
            aria-label="Start date"
            placeholder="Pick a day"
            value={
              draft?.from ? formatDateKey(dateToKey(draft.from), true) : ""
            }
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          End date
          <Input
            readOnly
            aria-label="End date"
            placeholder="Pick a day"
            value={draft?.to ? formatDateKey(dateToKey(draft.to), true) : ""}
          />
        </label>
      </span>
      <Calendar
        mode="range"
        selected={draft}
        onSelect={setDraft}
        defaultMonth={draft?.to ?? draft?.from ?? keyToDate(today)}
        disabled={{
          after: keyToDate(today),
          before: keyToDate(MIN_CUSTOM_START_DATE),
        }}
        className="mx-auto p-0"
      />
      <p
        className={
          problem ? "text-xs text-destructive" : "text-xs text-muted-foreground"
        }
        role={problem ? "alert" : undefined}
      >
        {problem ??
          (complete
            ? `Compared to ${formatRangeText(previousRange(complete))} (${countRangeDays(complete)} days each)`
            : "Pick the end day. The previous range of equal length is the comparison.")}
      </p>
      <span className="flex items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={!complete || problem !== null}
          onClick={() => complete && onApply(complete)}
        >
          Apply
        </Button>
      </span>
    </section>
  );
}
