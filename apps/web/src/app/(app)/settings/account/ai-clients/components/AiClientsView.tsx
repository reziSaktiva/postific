"use client";

import { useState, useTransition } from "react";

import { HugeiconsIcon } from "@hugeicons/react";
import { Copy01Icon } from "@hugeicons/core-free-icons";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { Text } from "@/components/ui/text";
import { MCP_SCOPE_TITLES } from "@/lib/mcp/scope-titles";
import { formatShortDate } from "@/lib/utils/format-date";
import { formatRelativeTime } from "@/lib/utils/format-relative-time";
import { useUserTimeZone } from "@/lib/time/user-time-zone-context";

import {
  SETTINGS_BREADCRUMB_GROUP,
  SettingsPageHead,
} from "../../../components/SettingsPageHead";
import { revokeAiClientAction } from "../actions";

export interface AiClientItem {
  id: string;
  /** Salinan nama klien saat persetujuan; null untuk grant lama. */
  clientName: string | null;
  /** Null bila pengguna tidak lagi member workspace itu. */
  workspaceName: string | null;
  scopes: readonly string[];
  connectedAt: string;
  lastUsedAt: string | null;
}

interface Props {
  clients: AiClientItem[];
  /** Null bila base URL belum dikonfigurasi (URL relatif tidak berguna). */
  mcpUrl: string | null;
}

const FALLBACK_CLIENT_NAME = "AI client";
const FALLBACK_WORKSPACE_NAME = "Workspace unavailable";

function displayName(client: AiClientItem): string {
  return client.clientName?.trim() || FALLBACK_CLIENT_NAME;
}

/** Plain-language title of a granted scope; an unknown code is shown as is. */
function scopeTitle(scope: string): string {
  return Object.hasOwn(MCP_SCOPE_TITLES, scope)
    ? MCP_SCOPE_TITLES[scope as keyof typeof MCP_SCOPE_TITLES]
    : scope;
}

function ClientRow({
  client,
  timeZone,
  onRequestRevoke,
}: {
  client: AiClientItem;
  timeZone: string;
  onRequestRevoke: (client: AiClientItem) => void;
}) {
  const name = displayName(client);
  const lastUsed = client.lastUsedAt
    ? `Last used ${formatRelativeTime(new Date(client.lastUsedAt), timeZone)}`
    : "Never used";
  const meta = [
    client.workspaceName ?? FALLBACK_WORKSPACE_NAME,
    `Connected ${formatShortDate(new Date(client.connectedAt), timeZone)}`,
    lastUsed,
  ].join(" · ");

  return (
    <TableRow>
      <TableCell className="whitespace-normal">
        {/* eslint-disable-next-line no-restricted-syntax -- file ini komposisi Tailwind shadcn (ADR-097) */}
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-sm font-bold"
          >
            {name.charAt(0).toUpperCase()}
          </span>
          {/* eslint-disable-next-line no-restricted-syntax -- sama seperti di atas */}
          <div className="flex min-w-0 flex-col gap-1">
            <Text variant="small">{name}</Text>
            <Text variant="muted">{meta}</Text>
            {/* eslint-disable-next-line no-restricted-syntax -- sama seperti di atas */}
            <div className="flex flex-wrap gap-1.5">
              {client.scopes.map((scope) => (
                <Badge
                  key={scope}
                  variant="outline"
                  className="h-auto max-w-full shrink text-left whitespace-normal"
                >
                  {scopeTitle(scope)}
                </Badge>
              ))}
            </div>
          </div>
        </div>
      </TableCell>
      <TableCell className="text-right whitespace-nowrap">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onRequestRevoke(client)}
        >
          Revoke
        </Button>
      </TableCell>
    </TableRow>
  );
}

function EmptyState({ mcpUrl }: { mcpUrl: string | null }) {
  async function handleCopy() {
    if (!mcpUrl) return;
    try {
      await navigator.clipboard.writeText(mcpUrl);
      toast("MCP URL copied");
    } catch {
      toast("Could not copy. Copy the URL manually.");
    }
  }

  return (
    <Empty className="rounded-xl border border-border">
      <EmptyHeader>
        <EmptyTitle>No AI clients connected yet</EmptyTitle>
        <EmptyDescription>
          Connect an AI client such as Claude, ChatGPT, or Cursor so it can read
          data and prepare drafts for you.
        </EmptyDescription>
      </EmptyHeader>
      <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-left text-sm text-muted-foreground">
        <li>Open the connector / MCP settings in your AI client.</li>
        <li>Add a new MCP server with the URL below.</li>
        <li>
          Log in to Postific when asked, then choose the workspace and
          permissions on the approval screen.
        </li>
      </ol>
      {mcpUrl ? (
        <>
          {/* eslint-disable-next-line no-restricted-syntax -- file ini komposisi Tailwind shadcn (ADR-097) */}
          <div className="flex w-full max-w-md gap-2">
            <Input
              readOnly
              value={mcpUrl}
              aria-label="Postific MCP URL"
              className="font-mono text-sm"
            />
            <Button type="button" variant="outline" onClick={handleCopy}>
              <HugeiconsIcon icon={Copy01Icon} strokeWidth={2} />
              Copy
            </Button>
          </div>
        </>
      ) : (
        <Text variant="muted">
          The MCP URL is not configured on this server. Contact an admin.
        </Text>
      )}
    </Empty>
  );
}

/**
 * View Settings → Account → AI clients (T-156, ADR-139). Presentasi +
 * orkestrasi Server Action; kepemilikan grant ditegakkan
 * `McpAccessService.revokeGrant` lewat `revokeAiClientAction`. Rancangan:
 * artifact Postific `ScreenSettingsAiClients` (dikonfirmasi 2026-10-26):
 * baris KSP-08 tanpa header kolom, Cabut membuka AlertDialog Tier 2.
 */
export function AiClientsView({ clients, mcpUrl }: Props) {
  const timeZone = useUserTimeZone();
  const [isPending, startTransition] = useTransition();
  const [target, setTarget] = useState<AiClientItem | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function requestRevoke(client: AiClientItem) {
    setError(null);
    setTarget(client);
    setOpen(true);
  }

  function handleRevoke() {
    if (!target) return;
    const grantId = target.id;
    startTransition(async () => {
      const result = await revokeAiClientAction(grantId);
      if (!result.ok) {
        setError(result.error);
      } else {
        toast("AI client access revoked");
      }
      setOpen(false);
    });
  }

  const dialogName = target ? displayName(target) : "";
  const dialogWorkspaceText = target?.workspaceName
    ? `the ${target.workspaceName} workspace`
    : "this workspace";

  return (
    // eslint-disable-next-line no-restricted-syntax -- file ini komposisi Tailwind shadcn (ADR-097)
    <div className="flex flex-col gap-4 p-4">
      <SettingsPageHead
        pageName="AI clients"
        breadcrumb={`${SETTINGS_BREADCRUMB_GROUP.account} / AI clients`}
      />
      <Text variant="muted">
        AI clients you have allowed to access Postific through MCP. Revoking
        access stops that client immediately — posts already created or
        scheduled stay.
      </Text>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>{error}</AlertTitle>
        </Alert>
      ) : null}

      {clients.length === 0 ? (
        <EmptyState mcpUrl={mcpUrl} />
      ) : (
        <>
          {/* eslint-disable-next-line no-restricted-syntax -- file ini komposisi Tailwind shadcn (ADR-097) */}
          <div className="rounded-xl border border-border py-2">
            <Table>
              <TableBody>
                {clients.map((client) => (
                  <ClientRow
                    key={client.id}
                    client={client}
                    timeZone={timeZone}
                    onRequestRevoke={requestRevoke}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
          <Text variant="muted">
            One approval applies to one workspace. The same client in another
            workspace appears as a separate row.
          </Text>
        </>
      )}

      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (!next && !isPending) setOpen(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{`Revoke ${dialogName}'s access?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {`${dialogName} can no longer read or change data in ${dialogWorkspaceText}. Drafts and posts already created or scheduled through ${dialogName} stay. You can connect again at any time.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isPending}
              onClick={(e) => {
                e.preventDefault();
                handleRevoke();
              }}
            >
              {isPending ? <Spinner /> : null}
              Revoke Access
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
