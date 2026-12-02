"use client";

import Link from "next/link";

import { useState } from "react";

import { HugeiconsIcon } from "@hugeicons/react";
import { Clock01Icon } from "@hugeicons/core-free-icons";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

import { PLATFORM_ICON } from "../../components/platform-icons";
import { getAnalyzeTakeawaysAction } from "../analyze-actions";
import { formatRangeText } from "../analyze-format";
import type { AnalyzeSectionProps } from "../analyze-section-props";
import {
  buildTakeaways,
  takeawaysScopeLabel,
  type TakeawayCard,
} from "../analyze-takeaways";
import { useAnalyzeTakeaways } from "../hooks/useAnalyzeTakeaways";
import { AnalyzePartAlert } from "./AnalyzePartAlert";
import {
  DuplicatePostButton,
  ViewCommentsButton,
} from "./AnalyzeTopPostActions";

const ITEM = "weekly-takeaways";

/** A card's button: it goes to the place to act. */
function TakeawayButton({ card }: { card: TakeawayCard }) {
  const { action } = card;
  if (action.type === "engage") return <ViewCommentsButton label="Engage" />;
  if (action.type === "duplicate") {
    return (
      <DuplicatePostButton
        connectedAccountId={action.connectedAccountId}
        caption={action.caption}
      />
    );
  }
  return (
    <Button asChild variant="outline" size="sm">
      <Link href="/publish">
        <HugeiconsIcon icon={Clock01Icon} size={14} aria-hidden />
        Publish schedule
      </Link>
    </Button>
  );
}

function TakeawayCardView({ card }: { card: TakeawayCard }) {
  const entry = PLATFORM_ICON[card.platform];
  return (
    <li className="h-full">
      <Card className="h-full">
        <CardContent className="flex flex-1 flex-col items-start gap-1.5">
          <span className="flex max-w-full min-w-0 items-center gap-2 text-xs text-muted-foreground">
            <span
              aria-hidden
              className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted"
            >
              {entry ? <entry.Icon size={16} color={entry.color} /> : null}
            </span>
            <span className="truncate">{card.accountHandle}</span>
          </span>
          <h3 className="mt-1 text-base leading-snug font-semibold">
            {card.headline}
          </h3>
          <p className="mb-1.5 text-muted-foreground">{card.text}</p>
          <span className="mt-auto">
            <TakeawayButton card={card} />
          </span>
        </CardContent>
      </Card>
    </li>
  );
}

function TakeawaySkeletons() {
  return (
    <ul
      className="flex flex-col gap-2.5 sm:grid sm:grid-cols-2 xl:grid-cols-3"
      role="status"
      aria-label="Loading takeaways"
    >
      {Array.from({ length: 3 }, (_, index) => (
        <li key={index}>
          <Card>
            <CardContent className="flex flex-col items-start gap-1.5">
              <Skeleton className="size-7 rounded-md" />
              <Skeleton className="h-4 w-7/12" />
              <Skeleton className="h-3.5 w-full" />
              <Skeleton className="h-3.5 w-5/6" />
              <Skeleton className="h-8 w-24 rounded-full" />
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  );
}

/**
 * Weekly Takeaways band above the filters (T-326, S-010, ADR-169 decision 7):
 * up to 3 rule-based cards about the last 7 days, in a collapsible shadcn
 * Accordion. The cards follow the channel filter and ignore the date range;
 * the subtitle says so. Rules are pure functions (`analyze-takeaways.ts`);
 * there is no AI call and no rating. On phone the cards are a swipe row.
 */
export function AnalyzeTakeaways({
  answer,
  selection,
  hasChannels,
}: AnalyzeSectionProps) {
  const [open, setOpen] = useState(true);
  const { status, input, retry } = useAnalyzeTakeaways({
    channelIds: selection.channelIds,
    enabled: hasChannels,
    load: getAnalyzeTakeawaysAction,
  });

  if (!hasChannels) return null;

  const options = answer?.channelOptions ?? [];
  const onlyOption =
    selection.channelIds.length === 1
      ? options.find((o) => o.connectedAccountId === selection.channelIds[0])
      : undefined;
  const scope = takeawaysScopeLabel(
    selection.channelIds.length,
    options.length,
    onlyOption ? (PLATFORM_ICON[onlyOption.platform]?.label ?? null) : null,
  );
  const cards = input ? buildTakeaways(input) : [];

  let body;
  if (status === "error") {
    body = <AnalyzePartAlert title="Couldn't load takeaways" onRetry={retry} />;
  } else if (status !== "ready") {
    body = <TakeawaySkeletons />;
  } else if (cards.length === 0) {
    body = (
      <p className="text-sm text-muted-foreground">
        Nothing to flag for {scope} in the last 7 days.
      </p>
    );
  } else {
    body = (
      <ul className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1 *:shrink-0 *:basis-5/6 *:snap-start sm:grid sm:grid-cols-2 sm:gap-2.5 sm:overflow-visible sm:*:basis-auto xl:grid-cols-3">
        {cards.map((card) => (
          <TakeawayCardView
            key={`${card.kind}-${card.connectedAccountId}`}
            card={card}
          />
        ))}
      </ul>
    );
  }

  const count =
    cards.length === 0
      ? "No takeaways"
      : `${cards.length} ${cards.length === 1 ? "takeaway" : "takeaways"}`;

  return (
    <section aria-label="Weekly Takeaways">
      <Accordion
        type="single"
        collapsible
        value={open ? ITEM : ""}
        onValueChange={(value) => setOpen(value === ITEM)}
      >
        <AccordionItem value={ITEM}>
          <AccordionTrigger>
            <span className="flex min-w-0 flex-col gap-1">
              <span className="flex flex-wrap items-center gap-2">
                <span>Weekly Takeaways</span>
                {!open && status === "ready" ? (
                  <Badge variant="secondary">{count}</Badge>
                ) : null}
              </span>
              <span className="text-xs font-normal text-muted-foreground">
                Always the last 7 days
                {input ? ` (${formatRangeText(input.window.current)})` : ""},
                for {scope}. Follows the channel filter, ignores the date range.
              </span>
            </span>
          </AccordionTrigger>
          {/* h-auto: the wrapper's fixed height was measured on the skeletons and clipped the loaded cards */}
          <AccordionContent className="h-auto">{body}</AccordionContent>
        </AccordionItem>
      </Accordion>
    </section>
  );
}
