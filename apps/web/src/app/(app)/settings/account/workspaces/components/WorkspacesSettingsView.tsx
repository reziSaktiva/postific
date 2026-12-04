"use client";

import { useState, useTransition } from "react";

import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight01Icon, PlusSignIcon } from "@hugeicons/core-free-icons";

import { Alert, AlertTitle } from "@/components/ui/alert";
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
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableRow,
} from "@/components/ui/table";
import { Text } from "@/components/ui/text";

import { cn, formatRoleLabel, getInitials } from "@/lib/utils";

import {
  SETTINGS_BREADCRUMB_GROUP,
  SettingsPageHead,
} from "../../../components/SettingsPageHead";
import { createWorkspaceAction, switchWorkspaceAction } from "../actions";

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  role: string;
  isActive: boolean;
}

interface Props {
  workspaces: WorkspaceSummary[];
}

/**
 * Baris "Aktif" — non-interactive, Badge status dengan dot indikator
 * (spek: "Chip/Badge Aktif dengan dot indicator"). `Badge` shadcn tidak
 * punya varian "success" (KI-041, Stone theme belum punya token
 * `--success`) — dipetakan ke "secondary" (netral, bukan mengarang warna
 * hijau baru), dot indikatornya cukup `bg-foreground/60` (turunan token
 * netral yang sudah ada, bukan token warna baru).
 */
function ActiveBadge() {
  return (
    <Badge variant="secondary">
      <span aria-hidden className="size-1.5 rounded-full bg-foreground/60" />
      Active
    </Badge>
  );
}

/**
 * KI-055 (poin 3): sama alasan seperti `DraftsList` (poin 1) — pola
 * `Card` + `Table` shadcn tanpa header kolom, keputusan King Rezi yang
 * menyimpang sengaja dari `.ws-pick-item` yang masih terdokumentasi di
 * Claude Design (`templates/settings-workspaces.html`, belum diresync).
 * `WorkspacePickableRow` (dipakai bareng `WorkspacePicker` onboarding)
 * sengaja TIDAK diubah/dipakai lagi di sini — baris di-inline langsung
 * pakai `TableRow`/`TableCell` supaya `WorkspacePicker` onboarding, yang
 * di luar scope KI-055, tidak ikut berubah.
 */
function WorkspaceRow({
  workspace,
  isSwitchPending,
  onRequestSwitch,
}: {
  workspace: WorkspaceSummary;
  isSwitchPending: boolean;
  onRequestSwitch: (workspace: WorkspaceSummary) => void;
}) {
  const rowBody = (
    // eslint-disable-next-line no-restricted-syntax -- T-099.3: file ini sudah dimigrasi ke komposisi Tailwind shadcn (ADR-097)
    <div className="flex items-center gap-3">
      <Avatar>
        <AvatarFallback>{getInitials(workspace.name)}</AvatarFallback>
      </Avatar>
      {/* eslint-disable-next-line no-restricted-syntax -- T-099.3, sama seperti di atas */}
      <div className="flex flex-col">
        <Text variant="small">{workspace.name}</Text>
        <Text variant="muted">
          {isSwitchPending
            ? "Switching to this workspace..."
            : formatRoleLabel(workspace.role)}
        </Text>
      </div>
    </div>
  );

  if (workspace.isActive) {
    return (
      <TableRow>
        <TableCell className="whitespace-normal">{rowBody}</TableCell>
        <TableCell className="text-right">
          <ActiveBadge />
        </TableCell>
      </TableRow>
    );
  }

  return (
    <TableRow
      className={cn(
        "cursor-pointer",
        isSwitchPending && "pointer-events-none opacity-50",
      )}
      role="button"
      tabIndex={isSwitchPending ? -1 : 0}
      onClick={() => onRequestSwitch(workspace)}
      onKeyDown={(event) => {
        if (isSwitchPending) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onRequestSwitch(workspace);
        }
      }}
    >
      <TableCell className="whitespace-normal">{rowBody}</TableCell>
      <TableCell className="text-right">
        <HugeiconsIcon
          icon={ArrowRight01Icon}
          strokeWidth={2}
          className="inline-block size-4 text-muted-foreground"
        />
      </TableCell>
    </TableRow>
  );
}

/**
 * View Settings → Account → Workspaces (T-089.3/.4, ADR-088, migrasi
 * shadcn/ui T-099.3). Client Component murni presentasi + orkestrasi
 * Server Action — semua validasi membership/role tetap di
 * `WorkspaceService` (dipanggil lewat `switchWorkspaceAction`/
 * `createWorkspaceAction` di `../actions`).
 *
 * List di-render sebagai `Card` + `Table` shadcn tanpa header kolom
 * (KI-055 poin 3, 2026-09-10) — lihat docstring `WorkspaceRow` di atas
 * untuk kenapa `WorkspacePickableRow` (masih dipakai `WorkspacePicker`
 * onboarding) sengaja tidak dipakai lagi di sini. Seluruh baris tetap
 * jadi target klik penuh lewat `onClick` di `TableRow`.
 */
export function WorkspacesSettingsView({ workspaces }: Props) {
  const [isSwitchPending, startSwitchTransition] = useTransition();
  const [switchingWorkspaceId, setSwitchingWorkspaceId] = useState<
    string | null
  >(null);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [pendingSwitchWorkspace, setPendingSwitchWorkspace] =
    useState<WorkspaceSummary | null>(null);
  const [lastSwitchTargetName, setLastSwitchTargetName] = useState("");

  function handleRequestSwitch(workspace: WorkspaceSummary) {
    setPendingSwitchWorkspace(workspace);
    setLastSwitchTargetName(workspace.name);
  }

  const [isDialogOpen, setDialogOpen] = useState(false);
  const [newWorkspaceName, setNewWorkspaceName] = useState("");
  const [isCreatePending, startCreateTransition] = useTransition();
  const [createError, setCreateError] = useState<string | null>(null);

  function handleSwitch(targetWorkspaceId: string) {
    setSwitchError(null);
    setSwitchingWorkspaceId(targetWorkspaceId);
    startSwitchTransition(async () => {
      const result = await switchWorkspaceAction(targetWorkspaceId);
      if (result?.error) {
        setSwitchError(result.error);
        setSwitchingWorkspaceId(null);
        setPendingSwitchWorkspace(null);
      }
      // Kalau sukses: Server Action redirect("/") di server, komponen ini
      // akan unmount — tidak perlu reset state manual.
    });
  }

  function resetDialogState() {
    setNewWorkspaceName("");
    setCreateError(null);
  }

  function handleCloseDialog() {
    setDialogOpen(false);
    resetDialogState();
  }

  function handleCreate() {
    const name = newWorkspaceName.trim();
    if (!name) return;
    setCreateError(null);
    startCreateTransition(async () => {
      const result = await createWorkspaceAction(name);
      if (result?.error) {
        setCreateError(result.error);
      }
      // Sukses: Server Action redirect("/") di server.
    });
  }

  return (
    /* eslint-disable-next-line no-restricted-syntax -- T-099.3: file ini
       sudah dimigrasi ke komposisi Tailwind shadcn (ADR-097), bukan lagi
       VStack Astryx. */
    <div className="flex flex-col gap-4 p-4">
      <SettingsPageHead
        pageName="Workspaces"
        breadcrumb={`${SETTINGS_BREADCRUMB_GROUP.account} / Workspaces`}
        action={
          <Button type="button" onClick={() => setDialogOpen(true)}>
            <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} />
            Create new workspace
          </Button>
        }
      />

      {switchError ? (
        <Alert variant="destructive">
          <AlertTitle>{switchError}</AlertTitle>
        </Alert>
      ) : null}

      {/* KI-055 (poin 3, revisi): King Rezi minta versi tanpa `Card` —
          judul "Workspace Anda" (sebelumnya `CardTitle`) dipindah jadi
          `TableCaption` shadcn, diposisikan di atas (`caption-top`,
          default shadcn `caption-bottom`) supaya tetap berfungsi sebagai
          judul section, bukan footnote di bawah tabel. `Table` (table.tsx)
          tidak meneruskan className ke div pembungkus `data-slot="table-
          container"`, jadi border/rounded/padding "milik tabel" ditaruh di
          div pembungkus manual ini, bukan di prop `className` Table. */}
      {/* eslint-disable-next-line no-restricted-syntax -- T-099.3: file ini sudah dimigrasi ke komposisi Tailwind shadcn (ADR-097) */}
      <div className="rounded-xl border border-border py-2">
        <Table className="caption-top">
          <TableCaption className="mx-3 mt-0 mb-3 text-left font-heading text-base font-medium text-foreground">
            Your workspaces
          </TableCaption>
          <TableBody>
            {workspaces.map((workspace) => (
              <WorkspaceRow
                key={workspace.id}
                workspace={workspace}
                isSwitchPending={
                  isSwitchPending && switchingWorkspaceId === workspace.id
                }
                onRequestSwitch={handleRequestSwitch}
              />
            ))}
          </TableBody>
        </Table>
      </div>

      <AlertDialog
        open={pendingSwitchWorkspace !== null}
        onOpenChange={(open) => {
          if (!open && !isSwitchPending) setPendingSwitchWorkspace(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {`Switch to workspace ${
                pendingSwitchWorkspace?.name ?? lastSwitchTargetName
              }?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              You will leave the current workspace and switch your working
              context.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={
                isSwitchPending &&
                switchingWorkspaceId === pendingSwitchWorkspace?.id
              }
              onClick={(e) => {
                e.preventDefault();
                if (pendingSwitchWorkspace)
                  handleSwitch(pendingSwitchWorkspace.id);
              }}
            >
              {isSwitchPending &&
              switchingWorkspaceId === pendingSwitchWorkspace?.id ? (
                <Spinner />
              ) : null}
              Switch
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={isDialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) resetDialogState();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create new workspace</DialogTitle>
            <DialogDescription>
              The new workspace becomes active right away and you switch to it
              once it is created.
            </DialogDescription>
          </DialogHeader>

          <FieldGroup>
            {createError ? (
              <Alert variant="destructive">
                <AlertTitle>{createError}</AlertTitle>
              </Alert>
            ) : null}

            <Field>
              <FieldLabel htmlFor="new-workspace-name">
                Workspace name
              </FieldLabel>
              <Input
                id="new-workspace-name"
                value={newWorkspaceName}
                onChange={(e) => setNewWorkspaceName(e.target.value)}
                placeholder="Selasar Bakery"
                required
                disabled={isCreatePending}
              />
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={handleCloseDialog}
              disabled={isCreatePending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!newWorkspaceName.trim() || isCreatePending}
              onClick={handleCreate}
            >
              {isCreatePending ? <Spinner /> : null}
              Create workspace
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
