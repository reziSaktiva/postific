"use client";

import { useState } from "react";

import { HugeiconsIcon } from "@hugeicons/react";
import { Calendar03Icon } from "@hugeicons/core-free-icons";

import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { AnalyzePreset, DateKeyRange } from "@/domains/publishing";
import { useIsMobile } from "@/hooks/use-mobile";

import type { AnalyzeSelection } from "../analyze-url-state";
import { AnalyzeCustomRange } from "./AnalyzeCustomRange";

const PRESET_LABELS: { value: AnalyzePreset; label: string }[] = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "mtd", label: "Month to date" },
  { value: "last-month", label: "Last month" },
  { value: "custom", label: "Custom" },
];

/**
 * Date presets (T-322, ADR-169 decision 2): a shadcn `ToggleGroup` on
 * desktop, a `Select` on a phone (King Rezi, design answer 7). "Custom" opens
 * a popover with a calendar; the preset only changes when Apply is pressed,
 * and the bar goes back to the applied preset if the popover is dismissed.
 */
export function AnalyzePresetBar({
  selection,
  today,
  fallbackRange,
  onChange,
}: {
  selection: AnalyzeSelection;
  today: string;
  /** Range on screen now, offered as the starting point of a first custom range. */
  fallbackRange: DateKeyRange | null;
  onChange: (next: AnalyzeSelection) => void;
}) {
  const isMobile = useIsMobile();
  const [customOpen, setCustomOpen] = useState(false);
  const shown = customOpen ? "custom" : selection.preset;

  function choose(value: string) {
    // The toggle group sends "" when the active item is clicked again. For
    // Custom that means "edit the range": reopen the calendar, which starts
    // from the range in use.
    if (!value) {
      if (shown === "custom") setCustomOpen(true);
      return;
    }
    if (value === "custom") {
      setCustomOpen(true);
      return;
    }
    setCustomOpen(false);
    if (value !== selection.preset) {
      onChange({
        ...selection,
        preset: value as AnalyzePreset,
        custom: null,
      });
    }
  }

  const picker = isMobile ? (
    // An applied Custom range uses a value no item has, so choosing Custom
    // again still fires `onValueChange` (Radix ignores the same value) and
    // reopens the calendar; the trigger text is set by hand.
    <Select
      value={shown === "custom" ? "custom-applied" : shown}
      onValueChange={choose}
    >
      <SelectTrigger aria-label="Date range" className="w-full">
        <HugeiconsIcon icon={Calendar03Icon} size={16} aria-hidden />
        <SelectValue>
          {PRESET_LABELS.find((item) => item.value === shown)?.label}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {PRESET_LABELS.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  ) : (
    <ToggleGroup
      type="single"
      variant="outline"
      value={shown}
      onValueChange={choose}
      aria-label="Date range"
    >
      {PRESET_LABELS.map((item) => (
        <ToggleGroupItem key={item.value} value={item.value}>
          {item.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );

  return (
    <Popover open={customOpen} onOpenChange={setCustomOpen}>
      <PopoverAnchor asChild>
        <span className="min-w-0 flex-1 sm:flex-none">{picker}</span>
      </PopoverAnchor>
      <PopoverContent align="start" className="w-80">
        <AnalyzeCustomRange
          applied={selection.custom ?? fallbackRange}
          today={today}
          onCancel={() => setCustomOpen(false)}
          onApply={(range) => {
            setCustomOpen(false);
            onChange({ ...selection, preset: "custom", custom: range });
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
