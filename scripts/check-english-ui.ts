/**
 * S-012 / T-351 guard: leftover Indonesian words in user-facing strings.
 *
 * Scans string literals, template text and JSX text in `apps/web/src` (non-test,
 * non-generated) and `apps/web/e2e`. Comments are ignored (the TypeScript scanner
 * skips them) and so are arguments of `console.*` calls.
 *
 * Legacy hits (mostly dev-facing adapter and job-handler error text, plus screens
 * still waiting for translation, such as MCP consent: T-338/T-339) are
 * recorded once in `scripts/english-ui-guard.baseline.json` as `file -> count`.
 * The guard fails when a file has MORE hits than its baseline (a new file has a
 * baseline of 0). Lower a count by translating, then run with `--update-baseline`.
 *
 * Usage: bun run guard:english-ui [--update-baseline] [--verbose]
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";

const ROOT = join(import.meta.dirname, "..");
const BASELINE_PATH = join(
  import.meta.dirname,
  "english-ui-guard.baseline.json",
);
const SCAN_DIRS = ["apps/web/src", "apps/web/e2e"];

/**
 * Indonesian words that are not English words or common names (so no "ada",
 * "hari", "aman", "salah"). Whole-word, case-insensitive.
 */
const PHRASES = ["kata sandi", "terima kasih"];
const WORDS = `
  adalah ajukan akan akhir akses aksi aktif aktifkan aktor akun alamat alasan
  analitik anda anggaran anggota angka antrean antrian aplikasi arsip arsipkan
  asal asersi asing asli atas atau awal baca bagikan balas balasan banyak baris
  baru batal batalkan batas bawaan belum beranda berarti berawalan berbadge
  berbahaya berbeda berdampak berfungsi bergabung berhasil berhenti berikutnya
  berisi berjalan berkaption berotasi bersama bersih bersihkan berstatus berubah
  berulang berupa besok bila bilangan bisa blok boleh buat buka bukan bukti
  bulat butuh cabut cari centang coba cocok daftar dahulu dalam dapat dari
  daripada dengan detik diabaikan diaktifkan dialihkan diarsipkan dibalas
  dibatalkan diberikan dibersihkan dibiarkan dibuat dibutuhkan dicabut dicoba
  dieksekusi dihapus diharapkan dihentikan diikuti diimplementasikan diisi
  diizinkan dijadwalkan dijalankan dijamin dikeluarkan dikenal dikenali
  diketahui dikirim diklaim diklik dikompensasi dikonfigurasi dilakukan
  dilanjutkan dilepas dilewati dilukis dimatikan diminta dimuat dinilai
  dinonaktifkan dipakai dipenuhi diperbarui diperiksa diperlakukan diperlukan
  dipersist dipertahankan dipetakan dipilih dipindai diproses dipulihkan
  disamarkan disapu diselesaikan disemai disembunyikan disetujui disimpan
  disuplai ditandai ditemukan diterapkan diterbitkan ditolak ditulis ditunda
  diubah diuji diunggah diupdate diverifikasi draf dua dulu efek eksekusi
  ekspektasi eksplisit eksternal elemen gagal galat gambar ganda ganti gelap
  giliran gunakan habis hak halaman hanya hapus harap harian harus hasil hilang
  hubungkan ikon ikuti impor ini integrasi investigasi izin izinkan jadi jadwal
  jadwalkan jalankan jalur jangan jaringan jatuh jendela judul jumlah kalau
  kalian kami kamu kapan karakter karena kartu kecil kedaluwarsa kedip kedipan
  kegagalan kelas keluar kemarin kembali kemungkinan keputusan kirim kita
  klasifikasi klien klik kode komentar kompensasi komposer koneksi konfirmasi
  konflik konteks konten kontrak kontrol kosong kunci kunjung kuota lagi lain
  lainnya lalu lambat lampau langkah langsung lanjut lanjutkan latar lawas
  layanan layar lebih lengkap lewat lihat lingkungan lokal lolos luar lupa maaf
  maks maksimal masih masuk melanggar melaporkan melebihi melewati melihat
  memakai memanggil memastikan membaca membalas membatalkan membawa membentuk
  membersihkan membuat membuka meminta memperbarui memproses mempublikasikan
  memuat memulihkan memutus memverifikasi menambahkan mencabut mencatat
  mendaftar mendukung menebak menemukan menerapkan menerbitkan menerima
  mengaktifkan mengalahkan mengalihkan mengandung mengarahkan mengarsipkan
  mengedit mengembalikan mengenai menggagalkan menghapus mengikuti mengirim
  mengisi mengizinkan mengosongkan mengubah mengukur mengunduh mengunggah
  menimpa menit menjadwalkan menolak menonaktifkan menulis menunggu menurut
  menutup menutupi menyala menyaring menyemai menyembunyikan menyentuh menyimpan
  menyusut merusak metrik milik muat mulai muncul mungkin naik nama nanti nilai
  nilainya nonaktif nonaktifkan nyata objek oleh operasi opsi otomatis otorisasi
  pada paham paksa panggil panggilan pasang pembaruan pembatalan pembersihan
  pembuatan pemilih pemilik pemrosesan pemulihan penandaan pencabutan pencarian
  pengaturan pengguna penghitung pengikut pengiriman penjadwalan penolakan penuh
  penyambungan peran perbaiki perbarui percobaan periksa peringatan periodik
  perlu permintaan permukaan pernah persetujuan pertama perubahan pesan pihak
  pilih pilihan pindah pisahkan pratinjau preferensi proses pulih pulihkan punya
  putuskan rapi ringkasan riwayat rusak rute saat sah saja salin sama sambungkan
  sampai sampel samping sapuan satu satunya saya sebagai sebagian sebelum
  sebelumnya secara sedang sejak sekarang selalu selanjutnya selesai selesaikan
  seluruh semai semenit sementara sempat sempit semua sendiri sengaja sesi
  sesuai setelah setiap setujui siapa silakan simpan sinkronisasi sisa sisi
  skenario soket sudah sukses sumber sungguhan supaya tabel tak tambah tampil
  tampilan tampilkan tamu tanda tandai tangan tanggal tanpa tapi tautan teks
  tempat tepat tepercaya terakhir terang terapkan terbaca terbaru terbit
  terbitkan terbuka terbukti tercapai tercipta terdaftar terdeteksi terduga
  terhapus terhenti terhidrasi terhubung terisi terjadwal terkait terkirim
  terlalu terlebih terlewati terlihat terpasang terpilih terpisah terpotong
  tersambung tersebut tersedia tersimpan tersisa tertinggal terukur tetap tetapi
  tidak tiga tinjau tolak tombol tujuan tukar tulis tutup ubah uji ukuran ulang
  ulangi undang undangan unduh unduhan unggah unggahan untuk urutan utama
  validasi variabel verifikasi wajib waktu waktunya
`
  .trim()
  .split(/\s+/)
  .concat(PHRASES);
/** Also the names Dan and Yang, so only the lowercase conjunctions match. */
const LOWERCASE_WORDS = ["dan", "yang"];
const wholeWord = (words: string[], flags: string): RegExp =>
  new RegExp(
    `(?<![\\p{L}\\p{N}_])(?:${words.join("|")})(?![\\p{L}\\p{N}_])`,
    flags,
  );
const WORD_RE = wholeWord(WORDS, "iu");
const LOWERCASE_WORD_RE = wholeWord(LOWERCASE_WORDS, "u");
const isIndonesian = (text: string): boolean =>
  WORD_RE.test(text) || LOWERCASE_WORD_RE.test(text);

const SKIP_PATH = [
  /\.test\.tsx?$/,
  /\.integration\.test\.tsx?$/,
  /\/generated\//,
  /\/node_modules\//,
];

/** Baseline keys and skip patterns use `/`; Windows paths come with `\`. */
const toForwardSlashes = (path: string): string => path.replaceAll("\\", "/");

function walk(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name === "node_modules" || name === ".next") continue;
      walk(full, out);
    } else if (
      /\.tsx?$/.test(name) &&
      !SKIP_PATH.some((re) => re.test(toForwardSlashes(full)))
    ) {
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
    if (!isIndonesian(text) || insideConsoleCall(node)) return;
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

export function scanTree(root: string, dirs: string[]): Hit[] {
  const files: string[] = [];
  for (const dir of dirs) walk(join(root, dir), files);
  return files.flatMap((f) =>
    scanSource(toForwardSlashes(relative(root, f)), readFileSync(f, "utf8")),
  );
}

function main(): void {
  const args = new Set(process.argv.slice(2));
  const hits = scanTree(ROOT, SCAN_DIRS);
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
    `English UI guard passed (${hits.length} baselined hits in ${Object.keys(counts).length} files).`,
  );
}

if (import.meta.main) main();
