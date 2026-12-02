"use client";

import { useState } from "react";

import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDown01Icon,
  FilterHorizontalIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import type { AnalyzeChannelOption } from "@/domains/publishing";

import { channelFilterLabel } from "../analyze-format";
import {
  effectiveChannelIds,
  toggleChannel,
  type AnalyzeSelection,
} from "../analyze-url-state";
import { PLATFORM_ICON } from "../../components/platform-icons";
import { AnalyzeChannelName } from "./AnalyzeChannelName";

/**
 * Channel filter, the only filter (T-322, ADR-169 decision 3): multi-select
 * with search and Select all, in a shadcn `Popover`. A change applies at
 * once and lands in the URL. At least one channel stays selected, because an
 * empty selection means "every channel" on the server.
 */
export function AnalyzeChannelFilter({
  options,
  selection,
  onChange,
}: {
  options: AnalyzeChannelOption[];
  selection: AnalyzeSelection;
  onChange: (next: AnalyzeSelection) => void;
}) {
  const [query, setQuery] = useState("");
  const allIds = options.map((option) => option.connectedAccountId);
  const selectedIds = effectiveChannelIds(selection, allIds);
  const everySelected =
    allIds.length > 0 && selectedIds.length === allIds.length;
  const label = channelFilterLabel(
    selectedIds,
    options.map((o) => ({ id: o.connectedAccountId, handle: o.accountHandle })),
  );
  const needle = query.trim().toLowerCase();
  const visible = options.filter((option) => {
    const platform = PLATFORM_ICON[option.platform]?.label ?? option.platform;
    return `${option.accountHandle} ${platform}`.toLowerCase().includes(needle);
  });

  return (
    <Popover onOpenChange={(open) => !open && setQuery("")}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={options.length === 0}
          aria-label={`Channels: ${label}`}
        >
          <HugeiconsIcon icon={FilterHorizontalIcon} size={16} aria-hidden />
          <span className="max-w-28 truncate sm:max-w-48">
            {options.length === 0 ? "No channels" : label}
          </span>
          <HugeiconsIcon icon={ArrowDown01Icon} size={14} aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex w-72 flex-col gap-2.5">
        <InputGroup>
          <InputGroupAddon>
            <HugeiconsIcon icon={Search01Icon} size={16} aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            placeholder="Search channels"
            aria-label="Search channels"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </InputGroup>
        <label
          htmlFor="analyze-channel-all"
          className="flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-1.5 text-sm font-medium hover:bg-muted"
        >
          <Checkbox
            id="analyze-channel-all"
            checked={everySelected}
            disabled={everySelected}
            onCheckedChange={() => onChange({ ...selection, channelIds: [] })}
          />
          Select all
        </label>
        <Separator />
        <ul
          className="flex max-h-60 flex-col gap-0.5 overflow-y-auto"
          aria-label="Channels"
        >
          {visible.length === 0 ? (
            <li className="px-1.5 py-2 text-sm text-muted-foreground">
              No channel matches &quot;{query}&quot;
            </li>
          ) : (
            visible.map((option) => {
              const id = `analyze-channel-${option.connectedAccountId}`;
              const checked = selectedIds.includes(option.connectedAccountId);
              return (
                <li key={option.connectedAccountId}>
                  <label
                    htmlFor={id}
                    className="flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-1.5 hover:bg-muted"
                  >
                    <Checkbox
                      id={id}
                      checked={checked}
                      disabled={checked && selectedIds.length === 1}
                      onCheckedChange={() =>
                        onChange(
                          toggleChannel(
                            selection,
                            option.connectedAccountId,
                            allIds,
                          ),
                        )
                      }
                    />
                    <AnalyzeChannelName
                      platform={option.platform}
                      handle={option.accountHandle}
                      showPlatform
                    />
                  </label>
                </li>
              );
            })
          )}
        </ul>
        <p className="flex justify-between text-xs text-muted-foreground">
          <span>
            {selectedIds.length} of {allIds.length} selected
          </span>
          <span>Updates the page and the URL</span>
        </p>
      </PopoverContent>
    </Popover>
  );
}
