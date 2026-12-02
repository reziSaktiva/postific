import type { SocialPlatform } from "@postific/shared";

import { PLATFORM_ICON } from "../../components/platform-icons";

/** Platform glyph plus the channel handle, with the platform name under it when asked. */
export function AnalyzeChannelName({
  platform,
  handle,
  showPlatform = false,
  iconSize = 16,
}: {
  platform: SocialPlatform;
  handle: string;
  showPlatform?: boolean;
  iconSize?: number;
}) {
  const entry = PLATFORM_ICON[platform];
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      {entry ? (
        <entry.Icon size={iconSize} color={entry.color} aria-hidden />
      ) : null}
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium" title={handle}>
          {handle}
        </span>
        {showPlatform ? (
          <span className="block text-xs text-muted-foreground">
            {entry?.label ?? platform}
          </span>
        ) : null}
      </span>
    </span>
  );
}
