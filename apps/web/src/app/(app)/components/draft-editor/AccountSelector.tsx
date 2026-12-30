import { Text } from "@/components/ui/text";

import { ChannelRow } from "./ChannelRow";
import type { ConnectedAccount } from "./form-shared";

/**
 * Bagian "Destination accounts" di atas editor: judul dan baris channel (T-201). Blok
 * pengaturan per jaringan dirender terpisah di bawah editor oleh
 * `NetworkBlocks` (T-202.2).
 */
export function AccountSelector({
  accounts,
  isLoadingAccounts,
  selectedAccountIds,
  lastUsedAccountIds,
  activeAccountId,
  onActivateAccount,
  onToggleAccount,
  onSetSelection,
}: {
  accounts: ConnectedAccount[];
  isLoadingAccounts: boolean;
  selectedAccountIds: string[];
  /** Akun yang dipakai sebelumnya (pintasan "Terakhir dipakai"); sumber datanya belum diputuskan (T-201.2). */
  lastUsedAccountIds?: string[];
  activeAccountId: string | undefined;
  onActivateAccount: (accountId: string) => void;
  onToggleAccount: (account: ConnectedAccount, checked: boolean) => void;
  onSetSelection: (nextAccountIds: string[]) => void;
}) {
  return (
    // eslint-disable-next-line no-restricted-syntax -- T-102: padanan Astryx VStack, murni Tailwind flex.
    <div className="flex flex-col gap-3">
      <Text variant="h4" as="h3">
        Destination accounts
      </Text>
      {isLoadingAccounts ? (
        <Text variant="muted">Loading connected accounts…</Text>
      ) : accounts.length === 0 ? (
        <Text variant="muted">
          No connected accounts for this workspace yet.
        </Text>
      ) : (
        <ChannelRow
          accounts={accounts}
          selectedAccountIds={selectedAccountIds}
          lastUsedAccountIds={lastUsedAccountIds}
          activeAccountId={activeAccountId}
          onActivateAccount={onActivateAccount}
          onToggleAccount={onToggleAccount}
          onSetSelection={onSetSelection}
        />
      )}
    </div>
  );
}
