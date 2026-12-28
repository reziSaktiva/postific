import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { scanSource, scanTree } from "./check-english-ui";

let root: string | undefined;
afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
  root = undefined;
});

function tree(files: Record<string, string>): string {
  root = mkdtempSync(join(tmpdir(), "english-ui-guard-"));
  for (const [path, source] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), source);
  }
  return root;
}

const copy = 'export const label = "Belum selesai";\n';

describe("scanTree", () => {
  it("names files with forward slashes, as the baseline keys do", () => {
    // The backslash is a separator on Windows and part of the file name on
    // Linux, so dropping the normalization fails this test on both.
    const hits = scanTree(tree({ "app/a\\page.ts": copy }), ["app"]);

    expect(hits.map((h) => h.file)).toEqual(["app/a/page.ts"]);
  });

  it("skips generated code, dependencies and tests", () => {
    const hits = scanTree(
      tree({
        "app/generated/client.ts": copy,
        "app/node_modules/pkg/index.ts": copy,
        "app/a.test.ts": copy,
      }),
      ["app"],
    );

    expect(hits).toEqual([]);
  });
});

describe("scanSource word list", () => {
  const isFlagged = (text: string): boolean =>
    scanSource("app/copy.ts", `const copy = ${JSON.stringify(text)};`).length >
    0;

  // Forms on the consent screen, plus common button verbs, one per string.
  it.each([
    "Izinkan",
    "diizinkan",
    "Mengizinkan",
    "Persetujuan",
    "Langkah",
    "Baca",
    "Berdampak",
    "Klien",
    "Anda",
    "Unduh",
    "Perbarui",
    "Kamu",
    "Kalian",
    "Kami",
    "Kita",
    "Tanggal",
    "Kemarin",
    "Besok",
    "Sekarang",
    "Lainnya",
    "Selanjutnya",
    "Terbaru",
    "Aktifkan",
    "Diaktifkan",
    "Nonaktifkan",
    "Dinonaktifkan",
    "Arsip",
    "Arsipkan",
    "Diarsipkan",
    "Terapkan",
    "Diterapkan",
    "Diperbarui",
    "Memperbarui",
    "Pembaruan",
    "Dijadwalkan",
    "Proses",
    "Memproses",
    "Diproses",
    "Mengunggah",
    "Diunggah",
    "Unggahan",
    "Pengikut",
    "Mengikuti",
    "Ikuti",
    "Akan",
    "Tiga",
    "Kopi dan teh",
    "Akun yang dipilih",
  ])("flags %s", (word) => {
    expect(isFlagged(word)).toBe(true);
  });

  it.each([
    "Ada Lovelace",
    "Hari Kumar",
    "Aman Resorts",
    "Mohamed Salah",
    "Dan Abramov",
    "Jerry Yang",
  ])("leaves the name in %s alone", (name) => {
    expect(isFlagged(name)).toBe(false);
  });

  it("leaves English copy alone", () => {
    expect(
      isFlagged(
        "Allow access: read your data, set the time zone, then tap Send. " +
          "Per post, a bar chart and a banner in the media portal; " +
          "minimal target segment, pun intended.",
      ),
    ).toBe(false);
  });
});
