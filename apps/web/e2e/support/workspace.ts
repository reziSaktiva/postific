import { expect, type Page } from "@playwright/test";

/**
 * Workspace khusus E2E (T-173, S-002). Akun test juga anggota workspace
 * nyata (mis. "Cook It Real Good"), dan satu workspace hanya boleh satu Start
 * Page tanpa fitur hapus, jadi semua tes berjalan di workspace terpisah ini.
 */
export const E2E_WORKSPACE_NAME = "E2E Sandbox";

const NOT_A_MEMBER = `Akun ini bukan anggota workspace "${E2E_WORKSPACE_NAME}"; undang dulu.`;

/**
 * Pastikan workspace aktif sesi ini adalah `E2E_WORKSPACE_NAME`: dibuat bila
 * belum ada (kecuali `createIfMissing: false`, lalu gagal dengan pesan jelas),
 * dipindah bila belum aktif. Workspace aktif tersimpan di cookie, jadi dipanggil
 * sebelum `storageState` disimpan.
 */
export async function ensureE2eWorkspaceActive(
  page: Page,
  { createIfMissing = true }: { createIfMissing?: boolean } = {},
): Promise<void> {
  const createWorkspace = async () => {
    await page.getByLabel("Workspace name").fill(E2E_WORKSPACE_NAME);
    await page
      .getByRole("button", { name: "Create workspace", exact: true })
      .click();
    await expect(page).toHaveURL(/\/(publish.*)?$/, { timeout: 30_000 });
  };

  await page.goto("/settings/account/workspaces");

  // Login baru tanpa workspace aktif (akun di >1 workspace) diarahkan ke
  // halaman "Choose workspace".
  const picker = page.getByText("Choose workspace");
  await picker.or(page.getByRole("row").first()).first().waitFor();
  if (await picker.isVisible()) {
    const target = page.getByText(E2E_WORKSPACE_NAME);
    if ((await target.count()) > 0) {
      await target.click();
      await expect(page).toHaveURL(/\/(publish.*)?$/, { timeout: 30_000 });
    } else if (createIfMissing) {
      await createWorkspace();
    } else {
      throw new Error(NOT_A_MEMBER);
    }
    await page.goto("/settings/account/workspaces");
  }

  // A non-active workspace row has role="button", so match the `tr` itself:
  // missing it here would create a second "E2E Sandbox".
  const row = page.locator("tr").filter({ hasText: E2E_WORKSPACE_NAME });

  if ((await row.count()) === 0) {
    if (!createIfMissing) {
      throw new Error(NOT_A_MEMBER);
    }
    await page.getByRole("button", { name: "Create new workspace" }).click();
    await createWorkspace();
    await page.goto("/settings/account/workspaces");
  } else if ((await row.getByText("Active", { exact: true }).count()) === 0) {
    await row.click();
    await page.getByRole("button", { name: "Switch", exact: true }).click();
    await expect(page).toHaveURL(/\/(publish.*)?$/, { timeout: 30_000 });
    await page.goto("/settings/account/workspaces");
  }

  await expect(
    page
      .getByRole("row")
      .filter({ hasText: E2E_WORKSPACE_NAME })
      .getByText("Active", { exact: true }),
  ).toBeVisible();
}

/**
 * Untuk akun non-Owner (Creator, T-214) yang diundang ke `E2E_WORKSPACE_NAME`:
 * TIDAK PERNAH membuat workspace.
 */
export function activateExistingE2eWorkspace(page: Page): Promise<void> {
  return ensureE2eWorkspaceActive(page, { createIfMissing: false });
}

/**
 * Workspace nyata dengan >=2 akun terhubung untuk tes yang hanya MEMBACA
 * (T-249.2, S18): tidak menyimpan draft, tidak publish. Dapat diganti lewat
 * `E2E_MULTI_ACCOUNT_WORKSPACE`. Hanya mengubah cookie workspace aktif milik
 * konteks tes itu sendiri; tes lain tetap memakai `E2E_WORKSPACE_NAME`.
 */
export const MULTI_ACCOUNT_WORKSPACE_NAME =
  process.env.E2E_MULTI_ACCOUNT_WORKSPACE ?? "Cook It Real Good";

export async function switchToWorkspaceNamed(
  page: Page,
  name: string,
): Promise<void> {
  await page.goto("/settings/account/workspaces");
  // Workspace yang sudah aktif: baris `role=row` bertanda "Active", tanpa tombol Switch.
  const activeRow = page
    .getByRole("row")
    .filter({ hasText: name })
    .getByText("Active", { exact: true });
  if ((await activeRow.count()) > 0) return;
  // Baris workspace non-aktif bukan `role=row` (tautan ke halaman detail).
  const entry = page.getByText(name, { exact: true }).first();
  await expect(
    entry,
    `Akun E2E bukan anggota workspace "${name}"`,
  ).toBeVisible();
  await entry.click();
  const move = page.getByRole("button", { name: "Switch", exact: true });
  await expect(move).toBeVisible({ timeout: 15_000 });
  await move.click();
  await expect(page).toHaveURL(/\/(publish.*)?$/, { timeout: 30_000 });
}
