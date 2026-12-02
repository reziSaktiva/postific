import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon, Refresh01Icon } from "@hugeicons/core-free-icons";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

/** Inline alert with Retry for one part of the page that failed to load (T-322). */
export function AnalyzePartAlert({
  title,
  onRetry,
  className,
}: {
  title: string;
  onRetry: () => void;
  className?: string;
}) {
  return (
    <Alert variant="destructive" className={className}>
      <HugeiconsIcon icon={Alert02Icon} size={16} aria-hidden />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <span>Check your connection, then try again.</span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-2.5 w-fit"
          onClick={onRetry}
        >
          <HugeiconsIcon icon={Refresh01Icon} size={14} aria-hidden />
          Retry
        </Button>
      </AlertDescription>
    </Alert>
  );
}
