/**
 * S-012 / T-351 guard: leftover Indonesian words in user-facing strings.
 *
 * Scans string literals, template text and JSX text in `apps/web/src` (non-test,
 * non-generated) and `apps/web/e2e`. Comments are ignored (the TypeScript scanner
 * skips them) and so are arguments of `console.*` calls.
 *
 * Dev-facing legacy hits (adapter and job-handler error text, ops logs) are
 * recorded once in `scripts/english-ui-guard.baseline.json` as `file -> count`.
 * The guard fails when a file has MORE hits than its baseline (a new file has a
 * baseline of 0). Lower a count by translating, then run with `--update-baseline`.
 *
 * Usage: bun run guard:english-ui [--update-baseline] [--verbose]
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";

const ROOT = join(import.meta.dir, "..");
const BASELINE_PATH = join(import.meta.dir, "english-ui-guard.baseline.json");
const SCAN_DIRS = ["apps/web/src", "apps/web/e2e"];

/** Indonesian words that are not English words. Whole-word, case-insensitive. */
const WORDS = [
  "tidak",
  "belum",
  "sudah",
  "gagal",
  "berhasil",
  "simpan",
  "hapus",
  "batal",
  "kirim",
  "silakan",
  "harap",
  "pengaturan",
  "akun",
  "undangan",
  "anggota",
  "dengan",
  "untuk",
  "yang",
  "atau",
  "dan",
  "dari",
  "pada",
  "bisa",
  "tapi",
  "wajib",
  "coba",
  "gunakan",
  "terhubung",
  "tersambung",
  "terjadwal",
  "diterbitkan",
  "jadwal",
  "ubah",
  "tambah",
  "kembali",
  "lanjut",
  "selesai",
  "memuat",
  "kosong",
  "ditemukan",
  "sedang",
  "kata sandi",
  "maaf",
  "ulangi",
  "terima kasih",
  "izin",
  "antrean",
  "buat",
  "halaman",
  "tautan",
  "tolak",
  "keluar",
  "riwayat",
  "beranda",
  "unggah",
  "balas",
  "tutup",
  "buka",
  "pilih",
  "cari",
  "semua",
  "lupa",
  "undang",
  "masuk",
  "daftar",
  "baru",
  "jadwalkan",
  "terbitkan",
];
const WORD_RE = new RegExp(
  `(?<![\\p{L}\\p{N}_])(?:${WORDS.join("|")})(?![\\p{L}\\p{N}_])`,
  "iu",
);

const SKIP_PATH = [
  /\.test\.tsx?$/,
  /\.integration\.test\.tsx?$/,
  /\/generated\//,
  /\/node_modules\//,
];

function walk(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name === "node_modules" || name === ".next") continue;
      walk(full, out);
    } else if (/\.tsx?$/.test(name) && !SKIP_PATH.some((re) => re.test(full))) {
      out.push(full);
    }
  }
}

function insideConsoleCall(node: ts.Node): boolean {
  for (let n: ts.Node | undefined = node.parent; n; n = n.parent) {
    if (ts.isCallExpression(n)) {
      const callee = n.expression;
      if (
        ts.isPropertyAccessExpression(callee) &&
        ts.isIdentifier(callee.expression) &&
        callee.expression.text === "console"
      ) {
        return true;
      }
    }
    if (ts.isFunctionLike(n) || ts.isSourceFile(n)) return false;
  }
  return false;
}

export type Hit = { file: string; line: number; text: string };

export function scanSource(file: string, source: string): Hit[] {
  const sf = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const hits: Hit[] = [];
  const check = (node: ts.Node, text: string): void => {
    if (!WORD_RE.test(text) || insideConsoleCall(node)) return;
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    hits.push({
      file,
      line: line + 1,
      text: text.trim().replace(/\s+/g, " ").slice(0, 100),
    });
  };
  const visit = (node: ts.Node): void => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      // Import/export module specifiers are code, not copy.
      if (
        !ts.isImportDeclaration(node.parent) &&
        !ts.isExportDeclaration(node.parent)
      ) {
        check(node, node.text);
      }
    } else if (
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      check(node, node.text);
    } else if (ts.isJsxText(node)) {
      check(node, node.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return hits;
}

function main(): void {
  const args = new Set(process.argv.slice(2));
  const files: string[] = [];
  for (const dir of SCAN_DIRS) walk(join(ROOT, dir), files);

  const hits = files.flatMap((f) =>
    scanSource(relative(ROOT, f), readFileSync(f, "utf8")),
  );
  const counts: Record<string, number> = {};
  for (const h of hits) counts[h.file] = (counts[h.file] ?? 0) + 1;

  if (args.has("--update-baseline")) {
    const sorted = Object.fromEntries(
      Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)),
    );
    writeFileSync(BASELINE_PATH, `${JSON.stringify(sorted, null, 2)}\n`);
    console.log(
      `Baseline written: ${Object.keys(sorted).length} files, ${hits.length} hits.`,
    );
    return;
  }

  let baseline: Record<string, number> = {};
  try {
    baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8")) as Record<
      string,
      number
    >;
  } catch {
    // no baseline yet: every hit is new
  }

  const failing = Object.keys(counts).filter(
    (f) => counts[f]! > (baseline[f] ?? 0),
  );
  const shrunk = Object.keys(baseline).filter(
    (f) => (counts[f] ?? 0) < baseline[f]!,
  );

  if (args.has("--verbose")) {
    for (const h of hits) console.log(`${h.file}:${h.line}  ${h.text}`);
  }
  for (const f of shrunk) {
    console.log(
      `note: ${f} improved (${baseline[f]} -> ${counts[f] ?? 0}); run --update-baseline`,
    );
  }
  if (failing.length > 0) {
    console.error(
      "Indonesian words found in user-facing strings (S-012 guard):",
    );
    for (const f of failing) {
      const extra = counts[f]! - (baseline[f] ?? 0);
      console.error(`\n${f}  (+${extra} over baseline)`);
      for (const h of hits.filter((x) => x.file === f).slice(0, 8)) {
        console.error(`  ${h.line}: ${h.text}`);
      }
    }
    console.error(
      "\nTranslate the string to English. Dev-facing logs: use console.*.",
    );
    process.exit(1);
  }
  console.log(
    `English UI guard passed (${hits.length} baselined dev-facing hits in ${Object.keys(counts).length} files).`,
  );
}

if (import.meta.main) main();
