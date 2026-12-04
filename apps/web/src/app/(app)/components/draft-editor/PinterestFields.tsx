import { FieldDescription } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";

import type { PinterestBoardState } from "./form-shared";
import { getPinLinkHint } from "./network-blocks-state";

export interface PinterestFieldsValue {
  pinTitle: string;
  pinLink: string;
  onPinTitleChange: (value: string) => void;
  onPinLinkChange: (value: string) => void;
  /** `undefined` = fetch board belum dimulai untuk akun ini. */
  boardState: PinterestBoardState | undefined;
  boardId: string | undefined;
  onBoardChange: (boardId: string | undefined) => void;
  onRetryBoards: () => void;
}

/** Field khusus Pinterest (judul, link, board) untuk satu akun Pinterest yang dicentang. */
export function PinterestFields({
  checkboxId,
  pinTitle,
  pinLink,
  onPinTitleChange,
  onPinLinkChange,
  boardState,
  boardId,
  onBoardChange,
  onRetryBoards,
}: PinterestFieldsValue & { checkboxId: string }) {
  const linkHint = getPinLinkHint(pinLink);
  return (
    // eslint-disable-next-line no-restricted-syntax -- T-102: padanan Astryx VStack, murni Tailwind flex.
    <div className="flex flex-col gap-2">
      <Text variant="muted">Format: Pin</Text>
      <Label htmlFor={`${checkboxId}-pin-title`}>
        Pin Title <span className="text-muted-foreground">(optional)</span>
      </Label>
      <Input
        id={`${checkboxId}-pin-title`}
        value={pinTitle}
        onChange={(event) => onPinTitleChange(event.target.value)}
      />
      <Label htmlFor={`${checkboxId}-pin-link`}>
        Destination Link{" "}
        <span className="text-muted-foreground">(optional)</span>
      </Label>
      <Input
        id={`${checkboxId}-pin-link`}
        value={pinLink}
        onChange={(event) => onPinLinkChange(event.target.value)}
        aria-describedby={linkHint ? `${checkboxId}-pin-link-hint` : undefined}
      />
      {linkHint ? (
        <FieldDescription
          id={`${checkboxId}-pin-link-hint`}
          className="text-warning"
        >
          {linkHint}
        </FieldDescription>
      ) : null}
      <Label htmlFor={`${checkboxId}-board`}>Board</Label>
      <FieldDescription>
        Required. A pin can&apos;t be sent without a board.
      </FieldDescription>
      {(() => {
        if (!boardState) {
          return (
            <Select disabled value="">
              <SelectTrigger id={`${checkboxId}-board`} className="w-full">
                <SelectValue placeholder="Choose a board…" />
              </SelectTrigger>
              <SelectContent />
            </Select>
          );
        }
        if (boardState.status === "loading") {
          return (
            <Select disabled value="">
              <SelectTrigger id={`${checkboxId}-board`} className="w-full">
                <SelectValue placeholder="Loading boards..." />
              </SelectTrigger>
              <SelectContent />
            </Select>
          );
        }
        if (boardState.status === "error") {
          return (
            // eslint-disable-next-line no-restricted-syntax -- T-102: padanan Astryx HStack, murni Tailwind flex.
            <div className="flex items-center gap-2">
              <Text variant="muted" className="text-destructive">
                {boardState.message}
              </Text>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onRetryBoards}
              >
                Try again
              </Button>
            </div>
          );
        }
        return (
          <>
            {boardState.boards.length === 0 ? (
              <FieldDescription>
                This account has no boards yet, so the pin can&apos;t be
                scheduled.
              </FieldDescription>
            ) : null}
            <Select
              value={boardId ?? ""}
              onValueChange={(value) => onBoardChange(value || undefined)}
            >
              <SelectTrigger id={`${checkboxId}-board`} className="w-full">
                <SelectValue placeholder="Choose a board…" />
              </SelectTrigger>
              <SelectContent>
                {boardState.boards.map((board) => (
                  <SelectItem key={board.id} value={board.id}>
                    {board.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        );
      })()}
    </div>
  );
}
