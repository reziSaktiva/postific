# Tiket dari Known Issue

> Rumah tiket yang lahir sebagai pelacak Known Issue, bukan sebagai kerja rilis. ADR-134. Antrian yang belum selesai tetap di [`../AVAILABLE_TICKETS.md`](../AVAILABLE_TICKETS.md).

Tiket fitur yang kebetulan memuat atau menutup satu KI tetap di file rilisnya. Contoh yang sengaja tidak dipindah: T-008 (KI-027) di `v01-foundation.md`, T-088 (KI-028) di `v10-public-launch.md`.

---

### T-137 · Adapter SMTP sementara untuk email staging (KI-097, ADR-137)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done |
| **Domain** | notification |
| **Spec** | tidak ada — muat satu sesi |
| **Docs** | KI-097, ADR-137, ADR-126 |
| **Depends** | — (sunset: dicabut begitu domain Resend terverifikasi, lihat T-119 sebagai pola env) |

**What to build:** Khusus environment staging, email transactional (reset
password, verifikasi email Better Auth, kode verifikasi accept-invite,
undangan anggota workspace) dikirim lewat SMTP langsung (`rezi@insvire.com`)
alih-alih Resend, karena akun Resend terkunci mode testing (domain pengirim
`onboarding@resend.dev` tidak bisa diverifikasi — bukan domain sendiri) dan
hanya bisa kirim ke `rezi@insvire.com`, memblokir QA flow multi-akun. Scope
**hanya staging** — production tetap Resend (ADR-126 tidak diamendemen untuk
production).

- [x] Adapter baru `createSmtpAuthEmailSender`/`createSmtpInviteEmailSender`
      (`nodemailer`) sebagai sibling dari adapter Resend yang sudah ada —
      bukan mengganti/menghapus kode Resend
- [x] Factory `getAuthEmailSender()`/`getInviteEmailSender()`
      (`apps/web/src/lib/adapters/email/index.ts`) memilih adapter
      berdasarkan env `EMAIL_PROVIDER` (`"smtp"` → SMTP, default/`"resend"`
      → Resend seperti sekarang)
- [x] Env baru didokumentasikan: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
      `SMTP_PASSWORD`, `SMTP_FROM_EMAIL` — King Rezi yang mengisi nilainya
      langsung di Railway staging (agent tidak pernah memegang kredensial,
      pola sama T-119)
- [x] `EMAIL_PROVIDER=smtp` di-set di Railway staging oleh King Rezi;
      production tidak diisi (tetap fallback Resend)
- [x] Diverifikasi: undangan member/kode accept-invite terkirim ke email
      selain `rezi@insvire.com` di staging
- [ ] **Syarat selesai/sunset**: setelah domain pengirim Resend
      terverifikasi, `EMAIL_PROVIDER` dihapus dari staging (balik ke Resend
      penuh) — dicatat sebagai follow-up, bukan bagian wajib tiket ini

**Progress:** Implementasi + review (Ridwan, tidak ada pelanggaran arsitektur)

- QA (Najwa, PASS — 17 test, typecheck & lint bersih) selesai di branch
  `feature/t137-smtp-staging-email`. King Rezi mengonfirmasi (2026-10-22)
  env `EMAIL_PROVIDER=smtp`/`SMTP_*` sudah diisi di Railway staging dan
  verifikasi e2e (undangan/kode accept-invite terkirim ke email selain
  `rezi@insvire.com` di staging) sudah PASS — tiket ditutup **✅ Done**.
  Syarat sunset (hapus `EMAIL_PROVIDER` dari staging setelah domain pengirim
  Resend terverifikasi) dicatat sebagai follow-up terpisah, bukan bagian
  wajib tiket ini.

### T-138 · Escape HTML hilang di email kode verifikasi accept-invite (KI-098)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done |
| **Domain** | notification |
| **Spec** | tidak ada — muat satu sesi |
| **Docs** | KI-098 |
| **Depends** | — |

**What to build:** Ditemukan Najwa (QA Engineer) saat QA T-137, sebagai bug
pre-existing — bukan bagian T-137. Di
`apps/web/src/lib/adapters/email/resend-invite-email-sender.ts`, fungsi
`renderVerificationEmailHtml()` (baris ~47-64) menempel `input.workspaceName`
dan `input.code` langsung ke template HTML tanpa melalui `escapeHtml()` —
berbeda dengan `renderMemberInvitationHtml()` di file yang sama (baris
~66-86) yang sudah benar membungkus semua input (`workspaceName`,
`invitedByName`, `roleLabel`, `inviteLink`) dengan `escapeHtml()`. Risiko:
kalau `workspaceName` (input user bebas saat membuat workspace) mengandung
karakter HTML (`<`, `>`, `"`, `&`), karakter itu diinterpretasikan sebagai
markup oleh email client penerima saat email kode verifikasi accept-invite
dikirim — berpotensi HTML injection di body email. `code` sendiri risikonya
lebih kecil (digenerate sistem), tapi tetap tidak konsisten dengan pola
escape di fungsi sebelahnya. Bug ini ikut ter-duplikasi secara identik ke
adapter SMTP baru (`apps/web/src/lib/adapters/email/smtp-invite-email-sender.ts`,
fungsi sejenis) karena T-137 memang didesain untuk mengkopi behavior Resend
1:1 — jadi kedua adapter (Resend & SMTP) punya bug yang sama, perbaikannya
harus di keduanya sekaligus.

Fix yang diusulkan: tambahkan `escapeHtml(input.workspaceName)` dan
`escapeHtml(input.code)` di `renderVerificationEmailHtml()` pada kedua file,
mengikuti pola yang sudah ada di `renderMemberInvitationHtml()`.

- [x] Escape `workspaceName` dan `code` di `renderVerificationEmailHtml()`,
      `resend-invite-email-sender.ts`
- [x] Escape yang sama di fungsi sejenis,
      `smtp-invite-email-sender.ts`
- [x] Tambah/update test yang memverifikasi escaping di kode verifikasi,
      sejenis test escape yang sudah ada untuk `renderMemberInvitationHtml`

**Hasil:** Fix diimplementasikan Elon (Backend Engineer) di kedua adapter,
mengikuti pola `escapeHtml()` yang sudah ada di `renderMemberInvitationHtml()`.
Direview Ridwan (Architecture Reviewer) — tidak ada pelanggaran arsitektur.
QA Najwa (QA Engineer) — PASS, 19 test lulus di folder email (termasuk test
escaping baru yang memverifikasi payload berbahaya `<script>`, `&`, `"` benar-benar
ter-escape di output), typecheck & lint bersih, tidak ada regresi. Perubahan ada
di branch `feature/t137-smtp-staging-email`, akan masuk PR #189.

### T-119 · Isi env Google OAuth (KI-015)

> **Tracker:** GitHub issue #425 (ADR-176). Update status there.

| Field | Value |
| --- | --- |
| **Status** | 🚫 Blocked |
| **Domain** | identity |
| **Spec** | tidak ada — muat satu sesi setelah rahasia ada |
| **Docs** | KI-015, `product-discovery/06-engineering/environment-management.md` |
| **Depends** | — |

**What to build:** "Sign in with Google" aktif karena `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET` terisi di environment yang dipakai. Kode OAuth sudah ada. Yang kurang adalah nilainya.

- [ ] King Rezi mengisi kedua env var. Agent tidak mengarang nilainya
- [ ] Sign in with Google tidak lagi jatuh ke placeholder

**Blocked by:** rahasia Google OAuth dari King Rezi

### T-120 · Hapus dua workspace sisa QA (KI-033)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done |
| **Domain** | workspace |
| **Spec** | tidak ada — muat satu sesi |
| **Docs** | KI-033, T-089 |
| **Depends** | — |

**What to build:** Dua workspace uji tidak lagi ada di database: "Najwa QA Test Workspace" dan "QA Queue Test".

- [x] King Rezi mengonfirmasi (via `AskUserQuestion`) kedua nama itu boleh dihapus
- [x] Keduanya terhapus — "Najwa QA Test Workspace" (`57f91193-17df-444b-b734-064b748d1d58`) dan "QA Queue Test" (`46b1941a-e991-43eb-88ba-6b198fda0d71`) — diverifikasi via query SQL (hasil kosong setelah `DELETE`), tidak ada workspace lain yang ikut terhapus

### T-121 · Putuskan meta penulis di detail History (KI-050)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done |
| **Domain** | publishing · UI |
| **Spec** | tidak ada — muat satu sesi setelah keputusan |
| **Docs** | KI-050, T-034 |
| **Depends** | T-034 ✅ |

**What to build:** Halaman detail History menampilkan penulis post, atau keputusan tertulis bahwa penulis memang tidak ditampilkan.

- [x] King Rezi memutuskan (via `AskUserQuestion`, dengan info effort dari investigasi): penulis **ditampilkan**
- [x] Detail History menunjukkan siapa yang membuat post — `authorId` ditambahkan ke `HistoryItemRecord`, `AuthorPort` baru di `PublishingService` disuplai lewat `IdentityService` (cross-domain yang benar, diperbaiki setelah review Ridwan Architecture Reviewer — sebelumnya disuplai `identityRepository` mentah), render "Dibuat oleh &lt;nama&gt;" di `HistoryDetail.tsx` dengan fallback "Diimpor dari platform" untuk post `authorId` null
- [x] n/a — opsi "disembunyikan" tidak dipilih

**Catatan QA (Najwa):** PASS — golden path Published & Failed terverifikasi browser nyata, regresi aman, 832 test pass / 7 skip / 0 fail. Fallback "Diimpor dari platform" belum ada bukti visual karena data test tidak punya post berstatus Imported — keterbatasan data, bukan bug.

### T-122 · Buktikan invite Copy Link tidak bisa diambil email lain (KI-053)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done |
| **Domain** | workspace |
| **Spec** | tidak ada — muat satu sesi |
| **Docs** | KI-053, T-110, ADR-080 |
| **Depends** | T-110 ✅ |

**What to build:** Ada bukti browser bahwa invite Copy Link untuk email A tidak bisa diselesaikan oleh email B sebagai orang lain.

- [x] Email B tidak berhasil membuat akun atas nama undangan email A
- [x] Bukti skenario itu tercatat di tiket ini secukupnya, tanpa cerita sesi panjang

**Catatan penutupan (2026-10-23):** Selesai atas pernyataan King Rezi setelah uji manual sendiri (email A vs email B). Tidak ada bukti otomatis yang diverifikasi agen. KI-053 ditutup.

**Blocked by:** tidak ada

### T-123 · Konfirmasi lebar sidebar (KI-089, KI-084)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done |
| **Domain** | platform · UI |
| **Spec** | tidak ada — muat satu sesi setelah angka dikunci |
| **Docs** | KI-089, KI-084 |
| **Depends** | — |

**What to build:** Lebar sidebar di kode sama dengan angka yang King Rezi kunci (kode sekarang `18rem`; acuan yang disebut sebelumnya 260px).

- [x] King Rezi memilih (via `AskUserQuestion`): lebar sidebar dikunci **`18rem`** — nilai ini sudah ada di kode, jadi tidak ada kode yang diubah
- [x] n/a — angka sama dengan kode, tidak ada perubahan yang perlu mengikuti

### T-124 · Import sync gagal mendeserialisasi kolom void pada advisory lock (KI-091)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done |
| **Domain** | platform · jobs |
| **Spec** | tidak ada — muat satu sesi |
| **Docs** | KI-091 |
| **Depends** | — (ditemukan saat verifikasi staging T-115.5) |

**What to build:** `lockOutstandPostIds` memakai `$executeRaw` untuk `pg_advisory_xact_lock` (kolom `void`). Patch `@prisma/adapter-pg@7.8.0` tetap terpasang sebagai jaring pengaman untuk query yang bersamaan pada satu koneksi (`prisma/orm#29979`). `runPendingJobs` tetap paralel. Retest staging lulus 2026-10-19.

Ditemukan 2026-10-19 saat verifikasi end-to-end staging T-115.5 (wiring cron
Import Posts periodik). `POST /api/jobs/run?type=import` memicu error
intermiten `Invalid prisma.$queryRaw() invocation: Failed to deserialize
column of type 'void'` pada sebagian job `import.sync` — job yang sama untuk
akun yang sama kadang sukses kadang gagal pada percobaan berurutan.

Penyebab yang menutup retest lokal: `lockOutstandPostIds` memakai
`$queryRaw` pada `SELECT pg_advisory_xact_lock(...)`. Fungsi itu
mengembalikan `void`, dan `$queryRaw` gagal mendeserialisasi kolom itu.
Lock per `outstandPostId` sekarang memakai `$executeRaw`.

Batch `runPendingJobs` tetap paralel. Dua isu upstream di
`@prisma/adapter-pg@7.8.0` tetap terbuka dan dicatat terpisah:

- [`prisma/orm#30374`](https://github.com/prisma/orm/issues/30374) — setelah
  error Postgres di dalam interactive transaction, query berikutnya pada
  client yang sama bisa menerima payload query lain.
- [`prisma/orm#29979`](https://github.com/prisma/orm/pull/29979) — query
  bersamaan pada satu koneksi `pg`. Belum merge per 2026-10-19. Isinya
  dipasang sebagai patch lokal. Retest dengan patch itu saja tetap gagal;
  patch tetap ikut sebagai jaring pengaman.

**Kenapa baru muncul sekarang:** jalur import (T-115) mengunci
`outstandPostId` lewat `lockOutstandPostIds`. Query itu `SELECT
pg_advisory_xact_lock(...)` dan semula memakai `$queryRaw`. Fungsi Postgres
itu mengembalikan `void`, lalu Prisma gagal mendeserialisasi kolomnya.
Lock workspace untuk fungsi yang sama sudah memakai `$executeRaw`. Ini
BUKAN bug logic T-115 — enqueue, watermark, dan guard concurrent sudah
diverifikasi benar.

- [x] King Rezi memilih opsi naik/turun versi Prisma (2026-10-19). Tidak ada
      rilis yang memuat perbaikan, jadi dependency tidak diubah:
  - [`prisma/orm#30374`](https://github.com/prisma/orm/issues/30374) masih
    open.
  - [`prisma/orm#29979`](https://github.com/prisma/orm/pull/29979) masih
    open, belum merge. Empat commit-nya ada di depan tag `7.10.1`, bukan di
    dalam tag itu.
  - `@prisma/adapter-pg` stabil terbaru adalah `7.10.1` (project ini
    `7.8.0`). Tidak memuat perbaikan. Paket `prisma` di tag `latest` adalah
    prarilis `8.0.0-rc.23`, tetapi `@prisma/adapter-pg` tidak punya rilis 8
    yang memuat perbaikan itu.
- [x] King Rezi memilih serialize `runPendingJobs` (2026-10-19). Dicabut
      hari yang sama setelah code review. `claimPending` mengisi `startedAt`
      seluruh batch sekaligus, dan BG-D04 mengklaim ulang job `running`
      yang usianya lewat 30 detik. Job yang masih mengantri di batch serial
      ikut terambil cron berikutnya dan bisa jalan dua kali.
      `runPendingJobs` kembali paralel (`Promise.all`). Tes unit memastikan
      job kedua sudah mulai sebelum job pertama selesai.
- [x] Retest `?type=import` dari cabang ini (2026-10-19, server lokal, env yang sama). Dua job `import.sync` diantrikan ulang lalu dijalankan. Keduanya `outcome: done`, status `done`, `last_error` kosong:
  - `07b435ac-a08a-4f13-ba2d-2ac6c5e7df66` — akun `4a48b968-c6ef-4b97-a7a2-7c61bd68c089` / `eH82r`
  - `633eacfd-e796-42e5-9020-455f5486162c` — akun `d17e38ce-fbae-434c-ab27-e417fca384ab` / `Kav29`

**Yang menutup error ini:** `lockOutstandPostIds` memakai `$queryRaw` pada `SELECT pg_advisory_xact_lock(...)`. Fungsi itu mengembalikan `void`, dan `$queryRaw` gagal mendeserialisasi kolom `void`. Lock workspace sudah memakai `$executeRaw` untuk fungsi yang sama. Lock per `outstandPostId` sekarang ikut `$executeRaw` (`outstand-post-id-locks.ts`). Tes unit upsert dan backfill tetap lulus (21).

Workaround sebelumnya tidak cukup, dan dicatat supaya tidak diulang:

- Job satu per satu: job pertama di batch sudah gagal dengan error yang sama. Antrian itu juga dicabut dari `runPendingJobs` karena menabrak reclaim 30 detik (BG-D04).
- Patch lokal `@prisma/adapter-pg@7.8.0` (isi `prisma/orm#29979`, query di satu koneksi diantrikan) terpasang dan ter-compile di server lokal. Retest dengan patch itu saja tetap `dead_lettered` untuk kedua job. Patch ikut commit ini sebagai jaring pengaman, bukan penyebab retest lulus.

**Retest staging (2026-10-19):** service `web` staging menjalankan revisi `d7ef246`. Perbaikan lock ada di PR 180, yang sudah menjadi leluhur revisi itu: `36248f7` (`$executeRaw` untuk lock `outstandPostId`) dan `ae4770d` (`runPendingJobs` kembali paralel), lewat merge `f0e5393`. Pesan `d7ef246` sendiri milik T-121 dan T-008. `POST /api/jobs/run?type=import` mengklaim 2 job `import.sync` dan keduanya `outcome: done` pada percobaan pertama (`attempts: 0`, `last_error` kosong), jalan paralel (waktu mulai sama):

- `a3ae1107-882c-4f8f-b2bb-ecdeb85fc9c8` — akun `4a48b968-c6ef-4b97-a7a2-7c61bd68c089` / `eH82r` (Instagram)
- `cf39b675-7aa8-4ad4-b523-ef464eceef40` — akun `d17e38ce-fbae-434c-ab27-e417fca384ab` / `Kav29` (Facebook)

Watermark kedua akun ter-update ke `2026-10-19 07:49:04` UTC. Error `Failed to deserialize column of type 'void'` tidak muncul. Service `cron` tetap image lama (2026-10-12); perannya hanya memanggil endpoint di `web`, dan kode lock jalan di `web`.

### T-127 · Caption panjang bikin seluruh halaman scroll ke samping (KI-092)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (2026-10-19) |
| **Domain** | UI |
| **Spec** | tidak ada — muat satu sesi, bug CSS |
| **Docs** | KI-092 |
| **Depends** | — |

**Ditemukan (KI-092, King Rezi, via code-review PR #183):** caption post di
kartu Publish → History yang berisi URL panjang tanpa spasi (mis.
`https://www.cookitrealgood.com/homemade-pumpkin-recipes/`) membuat
**seluruh halaman** (bukan cuma satu kartu) bisa di-scroll ke samping —
`document.body.scrollWidth` jauh melebihi `clientWidth` (diverifikasi
browser: 6352px vs 753px pada viewport tablet).

**Root cause:** `<div className="relative flex min-h-0 flex-1 flex-col">`
di `apps/web/src/app/(app)/layout.tsx` (kolom konten, sibling dari sidebar
di flex row `SidebarProvider`) sudah punya `min-h-0` untuk sumbu vertikal,
tapi **tidak punya `min-w-0`** untuk sumbu horizontal. Classic flexbox trap:
flex item tanpa `min-width:0` eksplisit defaultnya `min-width:auto`
(ukuran minimum = konten), jadi begitu ADA satu teks tak terputus yang
cukup panjang di dalam pohon flex yang dalam (caption → `ItemTitle`
`truncate` → `ItemContent` → `Item`/`<a>` → `ItemGroup` → ... → kolom
konten ini), ukuran minimumnya ikut menggelembung dan merambat ke ATAS
sampai ke kolom konten ini — yang karena tidak dibatasi `min-w-0`, ikut
melebar dan mendorong `<body>` jadi scroll horizontal. `truncate`
(`overflow:hidden`+`text-overflow:ellipsis`) di `ItemTitle` MEMANG sudah
benar dan tidak menjadi penyebab — `overflow:hidden` di situ sudah
menjadikan ukuran minimum `ItemTitle` sendiri 0, tapi itu tidak menolong
kalau ANCESTOR lain di jalur flex (di luar `apps/web/src/app/(app)/publish/history/`,
yakni di shared layout) tidak diberi `min-w-0` juga — satu link di rantai
flex yang kebobolan sudah cukup membuat semuanya melebar.

- [x] Tambah `min-w-0` ke kolom konten `(app)/layout.tsx` (satu class,
      simetris dengan `min-h-0` yang sudah ada).
- [x] Diverifikasi browser: `/publish/history` (yang melahirkan laporan ini),
      `/publish/calendar`, `/publish/drafts`, `/settings/profile` — di
      desktop (1957px), tablet (768px), dan mobile (375px) —
      `document.body.scrollWidth === document.documentElement.clientWidth`
      di semuanya, tidak ada elemen yang overflow (`getBoundingClientRect().width`
      dicek programatik, bukan cuma visual). Caption panjang sekarang
      terpotong dengan "…" di desktop/tablet (`sm:truncate`) dan wrap
      multi-baris di mobile (`whitespace-normal`), tanpa mendorong layout.
- [x] `tsc --noEmit`/`eslint .` (apps/web) bersih, `bun run vitest run` 835
      passed/7 skipped/0 failed — tidak ada regresi dari satu class CSS ini.

**Catatan teknik untuk kasus serupa di masa depan:** kalau ada laporan
"halaman bisa di-scroll ke samping" lagi, teknik diagnosis yang dipakai di
sini — jalankan di browser console: `document.body.scrollWidth` vs
`document.documentElement.clientWidth` (beda = ada overflow), lalu walk
`children` dari `document.body` rekursif cari elemen pertama yang
`getBoundingClientRect().width > viewportWidth` — ini akar masalahnya,
JANGAN hanya fix elemen yang "paling mencurigakan" (biasanya kartu/teks di
lokasi laporan) karena propagasi flexbox sering membuat akarnya ada di
layout bersama (shared layout/shell), bukan di komponen yang dilaporkan.
Fix idealnya tetap SATU `min-w-0` di titik akar (bukan menambal `truncate`/
`break-words` di tiap komponen anak satu-satu), karena masalahnya adalah
rantai flex yang gagal men-declare minimum-width:0, bukan teks yang tidak
di-wrap.

### T-130 · `totalPosts` Home tidak akurat untuk akun yang `posts_count`-nya `null` di Outstand (KI-093)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done — fix + review + QA PASS, verifikasi nonzero PASS dengan data real (2026-10-23) |
| **Domain** | analytics |
| **Spec** | tidak ada — single-issue, dampak kecil |
| **Docs** | KI-093, T-129 (Analyze — sudah fixed di T-129.1) |
| **Depends** | — |

**Ditemukan (KI-093, King Rezi, 2026-10-19):** setelah T-129.1 (Imported
posts ikut dihitung di Analyze), King Rezi bertanya kenapa post Imported
"Cook It Real Good" (15 post Facebook) tidak ikut menaikkan angka "Post
terpublikasi" di Home. Awalnya diduga exclude status sama seperti Analyze
sebelum T-129.1 — **ternyata root cause berbeda dan lebih sempit.**

**Investigasi (MCP `outstand`, live read-only, 2026-10-19):**

1. `AnalyticsService.getDashboardSummary` → `totalPosts` Home dibaca dari
   `AnalyticsWorkspaceSnapshot`, diisi `AnalyticsIngestionUseCase.syncWorkspaceSnapshot`
   dari `IOutstandAdapter.fetchWorkspaceMetrics` (`GET /v1/social-accounts/{id}/metrics`,
   field `data.posts_count`) — bukan dari query Prisma status internal sama
   sekali, beda mekanisme dari Analyze.
2. Tes live `get_account_metrics` akun "turanilkerl" (Instagram, `eH82r`):
   `posts_count: 3` — akurat, cocok angka Home.
3. Tes live `get_account_metrics` akun "Cook It Real Good" (Facebook Page,
   `Kav29`): `posts_count: null` — **field ini kosong untuk Facebook Page**,
   padahal `engagement.reach`/`engagement.likes` dkk di response yang SAMA
   tetap terisi valid (reach 4812, engagement 97). `toNumber(null)` di
   `real-outstand-adapter.ts:1255` menjadikannya 0, jadi 15 post Facebook
   akun ini tidak menambah `totalPosts` Home sama sekali.
4. King Rezi minta dicek dokumentasi `GET /v1/posts/{id}/analytics`
   (per-post analytics) — dikonfirmasi **tidak ada pembedaan sumber post**
   (Imported vs native) di endpoint itu. Dibuktikan live: `get_post_analytics`
   untuk post Imported `LGyF6` ("Watermelon Salad", Cook It Real Good)
   mengembalikan metrik lengkap (likes 2, comments 0, shares 1,
   impressions 383) — Outstand **bisa** kasih analytics detail per post
   Imported, tidak ada keterbatasan di situ.

**Kesimpulan:** bukan "Outstand tidak mendukung analytics Imported" dan
bukan exclude status seperti Analyze — gapnya spesifik di satu field
(`posts_count`) dari satu endpoint agregat level-akun
(`fetchWorkspaceMetrics`), untuk platform Facebook Page. Berlaku untuk
SEMUA post di akun itu (Imported maupun bukan), bukan cuma yang Imported.

**Opsi perbaikan (didiskusikan, belum dieksekusi):** hitung `totalPosts`
Home dari DB internal (status `Published`/`Failed`/`Imported`, reuse
`HISTORY_TERMINAL_STATUSES` — pola sama T-129.1) lewat port cross-domain
baru `analytics` → `publishing` (pola sama `ActiveAccountsPort`), alih-alih
`posts_count` Outstand yang terbukti tidak reliable untuk Facebook.
`totalReach`/`totalEngagements` Home tetap dari Outstand (field itu sudah
terbukti valid). King Rezi memilih menunda eksekusi — dicatat di sini
sebagai Known Issue terbuka, bukan dikerjakan di sesi ini.

- [x] Tambah port `analytics` → `publishing` untuk hitung jumlah post
      terminal-status per workspace/periode (pola `ActiveAccountsPort`).
- [x] `AnalyticsIngestionUseCase.syncWorkspaceSnapshot` pakai hasil port itu
      untuk `totalPosts`, bukan jumlah `metrics.totalPosts` per akun dari
      Outstand.
- [x] Test unit untuk kasus `posts_count: null`/platform tanpa dukungan
      field itu.
- [x] Keputusan produk granularitas Home vs Analyze (King Rezi, 2026-10-21):
      boleh BEDA — Home menghitung jumlah post (distinct `PublishingPost`),
      Analyze menghitung post × akun-target (`getAnalyzeSummary.totalPosts`)
      — TIDAK perlu dipaksa sama. **Ditutup sebagai keputusan final
      "accepted as different"**, bukan lagi item terbuka — lihat catatan
      granularitas di "Implementasi" di bawah untuk detail teknis.
- [x] Verifikasi browser dengan data real (angka Home akurat, tidak error,
      sesuai definisi sumber data baru) — **selesai 2026-10-23** dengan akun
      real "Cook It Real Good": Home menampilkan 12 post Oktober sesuai DB
      (sebelumnya tertunda karena workspace King Rezi kosong sejak
      pembersihan data T-134, 2026-10-21).

**Prioritas dinaikkan (King Rezi, 2026-10-21):** bagian dari batch investigasi
ketidaksesuaian data Supabase vs Outstand — dikerjakan bersamaan dengan
**T-134, T-135, T-136** (gap #1, #3, #4 baru dari investigasi yang sama).
Tiket ini juga jadi salah satu syarat pembuka blocker **T-133** (lihat
catatan blocking di `v02-publishing-mvp.md` § T-133).

**Implementasi (Prabowo Feature Engineer, 2026-10-21):**

- Port baru `TerminalPostsCountPort` (interface lokal, structural typing —
  pola sama `ActiveAccountsPort`) didefinisikan di
  `apps/web/src/domains/analytics/services/analytics-ingestion.use-case.ts`,
  method `countTerminalPosts({ workspaceId, since, until }, userId): Promise<number>`.
  Jadi constructor param WAJIB ke-3 `AnalyticsIngestionUseCase` (bukan
  optional) — `syncPostMetrics` tidak memakainya, tapi satu Use Case satu
  constructor, pola sama `IOutstandAdapter`.
- Implementasi: method baru `IPublishingRepository.countTerminalPosts`
  (`apps/web/src/domains/publishing/repositories/publishing.repository.ts`)
  - implementasi Prisma di
    `apps/web/src/lib/repositories/publishing/publishing.repository.ts`
    (`tx.publishingPost.count`, `withCurrentUser`). `where` clause diekstrak
    jadi fungsi murni `countTerminalPostsWhere`
    (`apps/web/src/lib/repositories/publishing/count-terminal-posts.ts`, pola
    sama `manualImportSyncCapWhere`) supaya bisa dites tanpa DB nyata — filter
    `status: { in: HISTORY_TERMINAL_STATUSES }`, `publishedAt` half-open
    `[since, until)`, konsisten `listHistory`/`getPostPerformance`.
- `syncWorkspaceSnapshot` (`analytics-ingestion.use-case.ts`) sekarang
  memanggil port ini untuk `totalPosts`, bukan menjumlahkan
  `metrics.totalPosts` dari `fetchWorkspaceMetrics` Outstand sama sekali.
  `totalReach`/`totalEngagements` TIDAK diubah, tetap dari Outstand.
  Di-wire di composition root `apps/web/src/app/api/jobs/run/route.ts`
  (`publishingRepository` dipassing langsung sebagai port — structural
  typing, sama pola `publishingRepository` dipakai sebagai
  `AnalyticsSyncPostsPort` di handler yang sama).
- **Catatan granularitas (dicatat, bukan diputuskan sendiri):** port ini
  menghitung baris `PublishingPost` (distinct post) sesuai teks checklist
  tiket ini ("jumlah post"), BUKAN baris post × target seperti
  `PublishingService.getAnalyzeSummary.totalPosts` (Analyze menghitung
  target berstatus `published` per post). Untuk post single-platform kedua
  angka akan sama; untuk post yang dipublish ke >1 akun di periode yang
  sama, angka Home (jumlah post) akan LEBIH KECIL dari angka Analyze
  (jumlah post × akun). Checklist item terakhir (verifikasi browser Home
  vs Analyze) belum dieksekusi — kalau King Rezi menginginkan Home dan
  Analyze match PERSIS di semua skenario (bukan cuma kasus single-platform),
  ini butuh keputusan produk tambahan (ganti granularitas port, atau
  terima bedanya sebagai definisi "post" vs "slot publish" yang memang
  beda). Post `Failed` (yang `publishedAt`-nya di-null-kan, KI-081)
  otomatis tidak pernah masuk rentang periode manapun — efektif hanya
  `Published`+`Imported` yang terhitung, SAMA perilaku yang sudah ada di
  `getPostPerformance`, bukan regresi baru.
- Test: `apps/web/src/domains/analytics/services/analytics-ingestion.use-case.test.ts`
  (3 test baru/diperbarui — kasus akun `posts_count: 0`/null ala Facebook
  Page tapi `totalReach`/`totalEngagements` tetap valid, kasus normal
  dengan `totalPosts` dari port beda dari jumlah Outstand untuk membuktikan
  independensi, dan kasus workspace tanpa post sama sekali → `totalPosts: 0`)
  - `apps/web/src/lib/repositories/publishing/count-terminal-posts.test.ts`
    (bentuk `where` Prisma). Fake `IPublishingRepository` di 7 test file lain
    (`publishing.service.test.ts`, `publish-now`/`cancel-schedule`/
    `retry-failed-target`/`schedule-posts.use-case.test.ts`,
    `outstand-webhook-processor.test.ts`,
    `resolve-scheduled-post-outcome-job-handler.test.ts`) diperbarui pakai
    stub baru `noopTerminalPostsRepositoryStub`
    (`apps/web/src/lib/testing/outstand-post-id-backfill-stubs.ts`, pola sama
    `noopBackfillRepositoryStubs`/`noopClassifyRepositoryStub`) supaya
    compile tetap lulus. **Hasil test: 898 passed, 7 skipped, 0 gagal**
    (full suite `bunx vitest run`); `tsc --noEmit` bersih; `eslint .` bersih
    (exit 0).

**Keputusan final (King Rezi, 2026-10-21):** eksekusi opsi "DB internal" di
atas. Dicek dulu dokumentasi resmi Outstand `GET /v1/social-accounts/{id}/metrics`
(raw HTML halaman docs, bukan ringkasan) — baris penjelasan per-platform
eksplisit menyebut `posts_count` untuk Pinterest ("includes both created and
saved pins") dan BlueSky ("posts count - current snapshot only"), tapi baris
Facebook hanya menyebut "page followers/fans, engagement (impressions, reach,
post_engagements)" — **`posts_count` tidak disebut sama sekali untuk
Facebook**. Contoh JSON di docs yang menunjukkan `posts_count: 150` memakai
`"network": "tiktok"`, bukan Facebook. Kesimpulan: null untuk Facebook Page
bukan bug kebetulan, field itu memang tidak didukung/didokumentasikan
Outstand untuk platform ini — tidak ada alasan menunggu konfirmasi Outstand
sebelum eksekusi fix di sisi kita.

**QA (Najwa QA Engineer, 2026-10-21):** test suite ulang —
`bunx vitest run` dari root: **898 passed, 7 skipped, 0 fail**. `bun run
typecheck` (`apps/web`): bersih. `bun run lint` (`apps/web`): exit 0 (hanya
warning non-fatal "Pages directory cannot be found", tidak terkait
perubahan ini). `DashboardHome.tsx:157` dicek langsung — label "Post
terpublikasi" memang tidak berubah, hanya `value={summary.totalPosts}` yang
sumbernya sudah diganti di backend — klaim T-136.2 "tanpa perubahan kode
UI" terkonfirmasi akurat. item verifikasi browser T-130 (Home vs Analyze)
dan T-136.3 **tetap belum bisa dieksekusi** — Outstand workspace King Rezi
kosong (0 akun, 0 post) di sesi ini, jadi tidak ada data post real untuk
dibandingkan; browser testing yang bisa dilakukan (Home render dengan 0
post, tanpa error) PASS — lihat § T-134 untuk detail checklist browser.

**Keputusan produk granularitas Home vs Analyze (King Rezi, via
`AskUserQuestion`, 2026-10-21):** beda granularitas yang dicatat di
"Implementasi" (Home = jumlah post distinct, Analyze = jumlah post × akun
target) **diterima sebagai definisi yang memang berbeda** — bukan bug, bukan
item yang menunggu keputusan produk lagi. Home dan Analyze **tidak** perlu
menampilkan angka yang identik persis untuk periode yang sama; keduanya sudah
benar untuk makna masing-masing ("jumlah post" vs "jumlah slot publish").
Satu-satunya sisa pekerjaan adalah verifikasi browser dengan data nyata
(lihat checklist di atas), bukan penyesuaian granularitas lebih lanjut.
Didokumentasikan sebagai ADR-136 (bersama keputusan window kalender bulan
T-135 dan sumber `totalPosts` DB internal).

**Status final (Gibran Project Manager, 2026-10-21):** implementasi, test
otomatis, review Ridwan, dan QA Najwa semua PASS. Tiket ini **belum** ✅ Done
penuh — satu item tersisa (verifikasi browser dengan data real) murni
terhambat ketiadaan akun test Outstand baru, bukan bug/pekerjaan kode yang
belum selesai. Status diset 🚫 (menunggu dependency eksternal), bukan ✅,
sampai verifikasi itu bisa dilakukan.

**Progress sesi verifikasi E2E 2026-10-22 (King Rezi + AI, akun real "Cook It
Real Good", read-only — tidak ada posting ke channel real):** akun test
Outstand baru akhirnya tersedia (4 channel real: Facebook, TikTok, Instagram,
YouTube, dihubungkan 21-22 Oktober 2026), tapi item terakhir tiket ini
**masih belum bisa ditutup penuh**:

- Dikonfirmasi live (`get_account_metrics`) `posts_count` Outstand untuk
  akun Facebook "Cook It Real Good" (`NgJwa`) tetap `null` — root cause
  T-130 masih valid/reproducible persis dengan akun real, bukan cuma
  fixture lama.
- Dikonfirmasi tabel `publishing_posts` tetap 0 baris di seluruh database,
  dan Home menampilkan "Post terpublikasi: 0" — konsisten dengan sumber
  data baru (DB internal), tapi ini belum bukti kuat karena belum ada kasus
  nonzero riil untuk dibandingkan (kebetulan sama dengan behavior lama yang
  juga akan menampilkan 0 untuk Facebook yang `posts_count`-nya null).
- Untuk dapat kasus nonzero, dicoba import akun Instagram real
  `cookitrealgood` (account id `M4oPC`, 1503 post) via "Sync Now" lalu
  manual job trigger `/api/jobs/run?type=import` berkali-kali — TAPI
  Outstand butuh waktu sangat lama memproses import akun besar ini (retry
  berkali-kali dengan pesan "Import masih diproses di Outstand setelah
  menunggu 25 detik", backoff makin panjang sampai ~1 jam di attempt
  ke-3/4), BELUM selesai sampai sesi berakhir.
- Saat proses TikTok (`vs7ig`, akun besar juga) sempat lolos ke tahap
  insert DB, ditemukan bug baru yang menggagalkan insert-nya — lihat
  **T-139/KI-099** (Prisma interactive transaction timeout saat import
  batch besar). Bug ini ikut menghambat penutupan item verifikasi browser
  tiket ini untuk kasus akun bervolume besar.
- Status tetap 🚫, BELUM Done — perlu akun test dengan volume post lebih
  kecil (agar import selesai dalam waktu wajar) ATAU T-139 diperbaiki dulu,
  supaya kasus nonzero bisa benar-benar diverifikasi di browser.

### T-134 · Snapshot analytics tidak di-recompute saat disconnect (KI-094)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (2026-10-22) — verifikasi E2E browser (T-134.4) PASS dengan akun real, lihat catatan verifikasi di bawah |
| **Domain** | workspace · analytics |
| **ADR** | **Tidak perlu ADR baru** (direvisi) — tidak ada kontrak Outstand baru, tidak mengubah perilaku `WorkspaceService.disconnectAccount` yang sengaja tidak memanggil Outstand (T-013, ADR-048/ADR-049 tetap berlaku apa adanya) |
| **Spec** | tidak ada — single-issue |
| **Docs** | T-013, ADR-048, ADR-049 (tetap valid, tidak disentuh revisi ini), T-048 (`analytics_list_active_connected_accounts`) |
| **Terkait** | KI-093/T-130 (gap #2, sama-sama bikin metrics Home tidak akurat, root cause beda), T-133 (blocker) |
| **Depends** | — |

**Keputusan revisi scope (King Rezi, 2026-10-21):** investigasi lanjutan di
sesi ini membuktikan judul dan root-cause awal tiket ini **keliru**. Dicek
lewat OpenAPI spec resmi Outstand (`https://api.outstand.so/v1/social-accounts/openapi.json`,
live-fetched): satu-satunya endpoint untuk "memutus" akun adalah
`DELETE /v1/social-accounts/{id}`, dan sifatnya **irreversible** — "Cannot be
undone... revokes access entirely... to reconnect, you will need to complete
the full OAuth flow again." Ini **konflik langsung** dengan flow reaktivasi
ADR-127 (`createConnectedAccounts` di
[workspace.repository.ts:1136](../../apps/web/src/lib/repositories/workspace/workspace.repository.ts#L1136))
yang menghidupkan kembali row `disconnected`/`reconnect-required` TANPA OAuth
ulang, dengan asumsi `outstandAccountId` lama masih valid di Outstand.

Lebih jauh, dicek via subagent read-only ke kode nyata: job sync harian
(`AnalyticsSyncJobHandler` → `listActiveConnectedAccountsForSync` → SQL
function `analytics_list_active_connected_accounts()`, migration T-048)
**sudah** memfilter `status = 'active' AND reconnect_required = false`
sebelum memanggil `fetchWorkspaceMetrics` — begitu akun di-disconnect di app
kita, job itu **tidak pernah lagi** memanggil Outstand untuk akun itu. Jadi
dugaan awal ("Outstand terus-menerus dihitung karena belum di-disconnect di
sisi Outstand") **salah**. Penyebab sebenarnya: `AnalyticsWorkspaceSnapshot`
adalah cache yang ditulis SAAT akun masih `active`; begitu disconnect, baris
cache lama itu tidak langsung di-recompute, sehingga angka Home/Analyze
"nyangkut" sampai siklus sync berikutnya menimpanya.

**Scope baru, jauh lebih kecil:** `WorkspaceService.disconnectAccount`
memicu recompute `AnalyticsWorkspaceSnapshot` untuk workspace terkait segera
setelah update status DB (reuse `AnalyticsIngestionUseCase.syncWorkspaceSnapshot`
yang sudah ada, bukan tunggu cron harian) — **tidak ada** panggilan Outstand
API, **tidak ada** kontrak baru di `IOutstandAdapter`, **tidak ada** ADR baru.
Opsi "panggil `DELETE` Outstand di tombol Disconnect" ditolak eksplisit oleh
King Rezi karena merusak reaktivasi ADR-127 dan tidak dibutuhkan untuk
memperbaiki gejala yang dilaporkan.

**Pembersihan data terkait (sudah dieksekusi manual, bukan oleh kode T-134):**
King Rezi menghapus 2 akun sosial tersisa langsung lewat dashboard Outstand,
lalu AI menghapus 49 post record yang jadi orphan (`DELETE /v1/posts/{id}`
via tool `delete_post`, org-wide, tidak menyentuh konten live di platform)
pada 2026-10-21 — menutup kebutuhan T-134.4 versi lama (cleanup 3 post test
QA akun `turanilkerl`) secara langsung, bukan lewat kode.

**Ditemukan (investigasi King Rezi, 2026-10-21):** saat user disconnect akun
sosial lewat UI kita, yang terjadi hanya `UPDATE status='disconnected'` di
tabel `WorkspaceConnectedAccount`
(`apps/web/src/lib/repositories/workspace/workspace.repository.ts:1034-1049`).
Tidak ada pemanggilan ke Outstand API sama sekali — `IOutstandAdapter`
(`packages/shared/src/contracts/outstand-adapter.ts:641`) tidak punya method
`deleteSocialAccount`/`revoke`, dan `RealOutstandAdapter` juga tidak
mengimplementasikannya.

**Alur lengkap:** UI `ConnectedAccountsList.tsx:426` → Server Action
`actions.ts:65` (`disconnectAccountAction`) → `WorkspaceService.disconnectAccount`
(`workspace.service.ts:1566` — docstring eksplisit bilang "TIDAK memanggil
OutstandAdapter") → repository port (`workspace.repository.ts:615-641`
domain) → implementasi Prisma di atas.

**Dampak (direvisi):** angka Home/Analyze sempat menampilkan data akun yang
sudah disconnect sampai siklus recompute berikutnya jalan — bukan "Outstand
menghitung selamanya" seperti dugaan awal. Data residu 49 post (termasuk 3
post test QA `turanilkerl`) sudah dibersihkan manual di luar kode (lihat
Keputusan revisi scope di atas) — bukan lagi bukti bug yang masih terbuka.

- [x] **T-134.1** Tambah entry point public di domain `analytics` (kalau
      belum ada) untuk trigger recompute `AnalyticsWorkspaceSnapshot` satu
      workspace sesuai periode aktif, reuse `AnalyticsIngestionUseCase.syncWorkspaceSnapshot`
      yang sudah dipakai job cron — jangan duplikasi logic
- [x] **T-134.2** `WorkspaceService.disconnectAccount` memanggil entry point
      itu setelah `UPDATE status='disconnected'` sukses; tidak mengubah
      docstring "TIDAK memanggil OutstandAdapter" (masih akurat — ini
      memanggil domain `analytics` internal, bukan Outstand)
- [x] **T-134.3** Test unit: disconnect satu akun memicu recompute snapshot
      workspace itu, dan `totalPosts`/metrics lain tidak lagi menghitung
      kontribusi akun yang baru disconnect pada response berikutnya

**Temuan #1 review Ridwan Architecture Reviewer (2026-10-21) — sudah
diperbaiki:** `disconnectAccountAction` sempat memanggil
`createWorkspaceServiceWithOutstandAdapter()` DI LUAR try/catch — factory itu
throw `ExternalServiceError` (ADR-119) kalau `OUTSTAND_API_KEY` kosong/
invalid, membuat disconnect bisa crash dengan exception tidak tertangani
persis saat Outstand bermasalah — kontradiksi langsung dengan tujuan tiket
ini. Diperbaiki dengan factory baru `createWorkspaceServiceForDisconnect()`
di `apps/web/src/lib/workspace/outstand-workspace-service.ts` yang TIDAK
memanggil `getOutstandAdapter()` sama sekali (hanya menyuplai
`AnalyticsRecomputePort`), dipakai `disconnectAccountAction` di dalam
try/catch. Diverifikasi ulang: `tsc --noEmit` bersih, `eslint` bersih,
`bunx vitest run` tetap 898 passed/0 gagal.

- [x] **T-134.4** Verifikasi end-to-end browser — **terverifikasi
      2026-10-22** (akun real "Cook It Real Good"): disconnect dari UI kita
      langsung membuat angka Home/Analyze update tanpa menunggu cron harian.
      Lihat catatan verifikasi lengkap di bawah.

**Catatan implementasi (2026-10-21, sesi T-130/T-134/T-135/T-136):**

- **Entry point baru** — `EnqueueAnalyticsSyncUseCase.enqueueWorkspaceSnapshot(workspaceId)`
  (`apps/web/src/domains/analytics/services/enqueue-analytics-sync.ts`) —
  reuse `EnqueueAnalyticsSyncJobsPort` yang sudah ada (bukan memanggil
  `syncWorkspaceSnapshot` langsung secara sinkron dari `disconnectAccount`),
  konsisten dengan pola `onAccountConnected` yang sudah meng-enqueue job
  JOB-04 lewat infrastruktur yang sama. Logic enqueue-nya diekstrak ke
  private helper `scheduleWorkspaceSnapshotIfNeeded` supaya tidak duplikasi
  dengan `enqueueForAccounts`.
- **Hook baru** — `AnalyticsRecomputePort.onAccountDisconnected(workspaceId)`
  di `WorkspaceService` (`apps/web/src/domains/workspace/services/workspace.service.ts`,
  pola sama `EngagementSyncSeederPort`/`ImportPostsAutoTriggerPort`), opsional
  di constructor (parameter ke-9). `disconnectAccount` memanggilnya
  SETELAH `repository.disconnectAccount` sukses, dibungkus try/catch
  best-effort (`console.error` kalau gagal, TIDAK melempar ulang) — gagal
  enqueue job background tidak membatalkan disconnect yang sudah commit ke DB.
  Diwire di composition root `createWorkspaceServiceWithOutstandAdapter()`
  (`apps/web/src/lib/workspace/outstand-workspace-service.ts`). Server Action
  `disconnectAccountAction` (`apps/web/src/app/(app)/settings/connected-accounts/actions.ts`)
  diubah dari `new WorkspaceService(workspaceRepository)` polos jadi
  `createWorkspaceServiceWithOutstandAdapter()` supaya port ini benar-benar
  tersambung (file ini sudah mewajibkan `OUTSTAND_API_KEY` untuk action lain
  di halaman yang sama, jadi tidak menambah dependency env var baru).
- **Gap kritis 0-akun (ditemukan saat implementasi, di luar checklist awal
  tiket, sudah diperbaiki)** — `AnalyticsSyncJobHandler.syncWorkspace`
  sebelumnya **throw** kalau tidak ada akun aktif tersisa di workspace,
  sehingga job recompute yang di-enqueue saat disconnect akun TERAKHIR akan
  selalu gagal dan snapshot lama tidak pernah ter-reset ke nol — membuat
  tujuan T-134 gagal tercapai justru untuk kasus paling umum. Diperbaiki:
  `syncWorkspace` sekarang tetap upsert snapshot NOL untuk kasus ini
  (`accounts: []` ke `AnalyticsIngestionUseCase.syncWorkspaceSnapshot`,
  totals otomatis nol tanpa panggilan Outstand sama sekali karena
  `mapWithConcurrency` atas array kosong). Acting user RLS untuk kasus ini
  diresolve lewat method baru `IWorkspaceRepository.findWorkspaceOwnerUserId`
  (baca `Workspace.ownerId` langsung, tabel ini bukan RLS-protected) sebagai
  fallback KHUSUS saat 0 akun aktif — behavior lama (throw) untuk kasus lain
  (race/anomali data saat akun masih ada tapi owner tidak ketemu) TIDAK
  berubah.
- **File yang diubah:** `apps/web/src/domains/analytics/services/enqueue-analytics-sync.ts`,
  `apps/web/src/domains/analytics/services/analytics-sync-job-handler.ts`,
  `apps/web/src/domains/workspace/services/workspace.service.ts`,
  `apps/web/src/domains/workspace/repositories/workspace.repository.ts`
  (port `findWorkspaceOwnerUserId`), `apps/web/src/lib/repositories/workspace/workspace.repository.ts`
  (implementasi Prisma), `apps/web/src/lib/workspace/outstand-workspace-service.ts`
  (wiring), `apps/web/src/app/(app)/settings/connected-accounts/actions.ts`
  (switch composition root).
- **Test:** 7 test baru (2 di `enqueue-analytics-sync.test.ts`, 2 di
  `analytics-sync-job-handler.test.ts` untuk gap 0-akun, 3 di
  `workspace.service.test.ts` untuk hook disconnect) — seluruhnya PASS.
  Full suite repo (`bunx vitest run`): **898 passed, 7 skipped, 0 fail**.
  `tsc --noEmit` bersih, `eslint` bersih untuk seluruh file yang diubah.

**QA (Najwa QA Engineer, 2026-10-21):** verifikasi independen Temuan #1
Ridwan — dibaca langsung `apps/web/src/app/(app)/settings/connected-accounts/actions.ts`
(`disconnectAccountAction`) dan `apps/web/src/lib/workspace/outstand-workspace-service.ts`
(`createWorkspaceServiceForDisconnect`): dikonfirmasi factory baru dipanggil
DI DALAM try/catch (baris 86), dan factory itu sendiri **tidak** memanggil
`getOutstandAdapter()` sama sekali (hanya `workspaceRepository` +
`AnalyticsRecomputePort` via `EnqueueAnalyticsSyncUseCase`) — fix Temuan #1
valid. RBAC `assertActorCanManageConnectedAccounts` (Owner/Admin only) di
`WorkspaceService.disconnectAccount` tidak tersentuh perubahan ini — tidak
ada regresi RBAC. Best-effort `analyticsRecompute?.onAccountDisconnected`
dibungkus try/catch dengan `console.error`, tidak melempar ulang — sesuai
klaim "tidak membatalkan disconnect".

Test suite ulang (root, `bunx vitest run`): 898 passed, 7 skipped, 0 fail.
`tsc --noEmit` dan `eslint .` (`apps/web`) bersih.

**Verifikasi browser (checklist yang BISA dilakukan — Outstand workspace
kosong, 0 akun):**

- [x] Login akun test (Raka Pratama, Owner, `raka.test@kopiselasar.com`)
      via `localhost:3000` langsung (ADR-070) — session/cookie terbaca
      normal, tidak perlu ngrok.
- [x] Halaman Home (`/`) render tanpa error console/network dengan data
      kosong — "Post terpublikasi" 0, "Total engagement" 0, "Akun aktif" 0,
      "Rata-rata engagement rate" 0.0%.
- [x] Halaman Settings → Connected Accounts render state kosong ("Belum ada
      akun terhubung") tanpa crash, tombol "Connect Account" membuka dropdown
      8 platform tanpa error — regresi fungsi Connect (file yang sama,
      masih pakai `createWorkspaceServiceWithOutstandAdapter()`) PASS untuk
      sejauh yang bisa diuji tanpa OAuth real.
- [ ] **TIDAK BISA dilakukan:** klik tombol Disconnect sungguhan (tidak ada
      akun terhubung untuk didisconnect), jadi end-to-end trigger recompute
      snapshot (T-134.4) tetap **TERTUNDA** seperti sudah dicatat — bukan
      kegagalan QA, murni keterbatasan lingkungan (workspace Outstand
      King Rezi kosong di sesi ini).
- [ ] Tidak mencoba klik salah satu platform di dropdown Connect Account
      sampai redirect OAuth real (di luar scope aman untuk dicoba otomatis
      oleh QA — butuh kredensial platform sungguhan).

**Status final (Gibran Project Manager, 2026-10-21):** scope revisi (recompute
snapshot, tanpa panggilan Outstand) sudah diimplementasikan penuh, temuan
review Ridwan sudah diperbaiki, QA Najwa PASS untuk semua yang bisa diuji
tanpa akun terhubung. Tiket ini **belum** ✅ Done penuh — T-134.4 (klik
Disconnect sungguhan lalu verifikasi recompute) butuh minimal satu akun
terhubung di workspace test, yang saat ini kosong. Status diset 🚫, bukan ✅,
sampai ada akun test baru.

**Verifikasi E2E T-134.4 (King Rezi + AI, 2026-10-22, akun real "Cook It
Real Good", read-only):** akun YouTube `@cookitrealgood`
(connectedAccountId `2bc44ed1-3cf5-4866-b677-ceb19cb1d944`) di-disconnect
sungguhan dari UI Settings → Connected Accounts jam 08:01 UTC. Dikonfirmasi
via query `background_jobs`: row baru
`id=ba3221e6-e9f2-4e89-81b7-071fbc20ff98`, `type='analytics.sync'`,
`payload.scope='workspace'`, `created_at='2026-10-22 08:01:35.545+00'` —
muncul OTOMATIS tepat saat disconnect (tanpa trigger manual), konsisten
dengan hook `onAccountDisconnected` → `EnqueueAnalyticsSyncUseCase.enqueueWorkspaceSnapshot`.
Setelah job itu diproses (manual trigger `/api/jobs/run?type=analytics`
karena di local tidak ada cron Railway yang jalan otomatis — bukan bagian
dari behavior yang diuji, murni cara menjalankan job yang sudah
ter-enqueue), snapshot `analytics_workspace_snapshots` row
`e2372e6a-4703-4c2e-b38d-704b9a7cf542` ter-upsert ulang dengan data segar
(total_reach 9505→9508, akun aktif Home 4→3) — bukti recompute benar-benar
jalan, bukan cuma status disconnect berubah. T-134.4 dicentang PASS.

**Catatan operasional penting:** akun YouTube `@cookitrealgood` **sengaja
dibiarkan disconnected** setelah testing ini (keputusan eksplisit King Rezi:
"Biarkan disconnected dulu") karena reconnect butuh OAuth Google sungguhan
yang tidak dilanjutkan sesi ini — bukan residual bug, murni keputusan
operasional. Siapapun yang membuka tiket/workspace ini nanti perlu tahu
YouTube `@cookitrealgood` statusnya disconnected di workspace test sampai
direconnect manual.

**Status final (update 2026-10-22):** seluruh checklist T-134 selesai dan
terverifikasi end-to-end dengan akun real. Tiket ditutup **✅ Done**.

### T-135 · Definisi periode "bulanan" Home/Analyze beda dari kalender Outstand (KI-095)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (2026-10-22) — verifikasi (T-135.4) PASS via query SQL dengan akun real, lihat catatan di bawah |
| **Domain** | analytics |
| **ADR** | — (kemungkinan perlu keputusan produk soal definisi window, bukan arsitektur — lihat T-135.1) |
| **Spec** | tidak ada — single-issue |
| **Docs** | T-128/T-129 (default view Bulanan Home/Analyze) |
| **Terkait** | T-134, T-136, T-130 (batch investigasi sama, 2026-10-21), T-133 (blocker) |
| **Depends** | — |

**Ditemukan (investigasi King Rezi, 2026-10-21):** snapshot "monthly" kita
dihitung sebagai rolling 30 hari dari `now`
(`apps/web/src/domains/analytics/services/analytics-sync-job-handler.ts:148-155`,
fungsi `resolveAnalyticsSnapshotWindow`), **bukan** kalender bulan (tanggal 1
s.d. akhir bulan) seperti yang ditampilkan dashboard native Outstand.
Akibatnya angka "bulan ini" di kita tidak pernah bisa dibandingkan
apple-to-apple dengan Outstand dashboard — user melaporkan Outstand
menunjukkan 12 post bulan ini sedangkan Home kita menunjukkan 3; beda window
waktu ini salah satu kontributornya (bukan satu-satunya — lihat juga gap #1
T-134 dan gap #2 T-130).

- [x] **T-135.1** King Rezi memutuskan (via `AskUserQuestion`, 2026-10-21):
      pindah ke **kalender bulan** (tanggal 1 s.d. akhir bulan, sama seperti
      Outstand) — bukan rolling 30 hari
- [x] **T-135.2** Implementasi sesuai keputusan T-135.1 di
      `resolveAnalyticsSnapshotWindow` (dan tempat lain yang reuse fungsi ini,
      cek pemanggil)
- [x] **T-135.3** Test unit untuk window baru (termasuk edge case: hari
      pertama bulan, bulan dengan 28/29/30/31 hari kalau pindah ke kalender
      bulan)
- [x] **T-135.4** Verifikasi (via query SQL, bukan browser): angka "bulan ini" Home/Analyze cocok
      dengan ekspektasi window yang dipilih — **terverifikasi 2026-10-22**
      via query SQL langsung, lihat catatan verifikasi di bawah

**Catatan implementasi (Prabowo, 2026-10-21):**

- File yang diubah:
  `apps/web/src/domains/analytics/services/analytics-sync-job-handler.ts`
  (cabang `monthly` di `resolveAnalyticsSnapshotWindow`, baris ~147-171) dan
  `apps/web/src/domains/analytics/services/analytics-sync-job-handler.test.ts`
  (test case baru untuk window `monthly`).
- Behavior baru: `monthly` sekarang kalender bulan — `periodStart` = tanggal
  1 bulan berjalan jam 00:00:00 UTC, `periodEnd` tetap `now` (saat job
  jalan), **bukan** dimajukan ke akhir bulan kalau bulan belum selesai.
  `weekly` tidak diubah, tetap rolling 7 hari.
- Grep ulang `resolveAnalyticsSnapshotWindow` di seluruh `apps/web/src`
  mengonfirmasi hanya satu pemanggil (`syncWorkspace`,
  `analytics-sync-job-handler.ts:279`) — investigasi sebelumnya akurat,
  tidak ada pemanggil lain yang kebobolan.
  - Test: `bunx vitest run analytics-sync-job-handler.test.ts` → 13 passed
    (6 test baru untuk `monthly`: kalender bulan umum, hari pertama bulan,
    31/30/28/29 hari). `bun run typecheck` dan `eslint` pada kedua file
    bersih.
  - T-135.4 (verifikasi browser angka "bulan ini" Home/Analyze) belum
    dilakukan di sesi ini — snapshot baru baru berlaku untuk job sync
    berikutnya (snapshot lama di DB masih pakai window rolling 30 hari
    sampai job `analytics.sync` jalan ulang); perlu keputusan apakah
    snapshot lama perlu di-backfill/invalidasi atau cukup menunggu cron
    berikutnya menimpa baris `[workspaceId, period, periodStart]` yang baru.

**QA (Najwa QA Engineer, 2026-10-21):** dibaca langsung
`resolveAnalyticsSnapshotWindow` (`analytics-sync-job-handler.ts`) —
konfirmasi cabang `monthly` memakai `Date.UTC(now.getUTCFullYear(),
now.getUTCMonth(), 1, 0, 0, 0, 0)` untuk `periodStart` dan `periodEnd = now`
apa adanya (tidak dimajukan ke akhir bulan), sesuai klaim implementasi.
Test suite ulang: 898 passed, 7 skipped, 0 fail (termasuk
`analytics-sync-job-handler.test.ts`). T-135.4 (verifikasi browser angka
"bulan ini") **tetap belum bisa dieksekusi** — sama alasan T-130/T-136,
workspace Outstand kosong, dan snapshot lama di DB production/dev belum
tentu sudah di-overwrite job cron berikutnya (di luar scope backfill QA).

**Backfill operasional (dieksekusi manual oleh coordinator, 2026-10-21,
bukan oleh kode T-135):** pertanyaan terbuka di catatan implementasi di atas
("apakah snapshot lama perlu di-backfill/invalidasi") sudah dijawab King
Rezi — **backfill segera**, bukan menunggu siklus cron alami. Snapshot
`AnalyticsWorkspaceSnapshot` untuk seluruh 13 workspace sudah dijalankan
ulang manual dan per 2026-10-21 sudah memakai formula window baru (kalender
bulan). Lihat juga § T-134 untuk pembersihan data residu yang dieksekusi di
sesi yang sama.

**Status final (Gibran Project Manager, 2026-10-21):** perubahan window
kalender bulan sudah diimplementasikan, diuji (6 test baru), direview
(Ridwan PASS), dan diverifikasi kode (Najwa PASS), plus backfill operasional
13 workspace sudah dieksekusi — jadi snapshot production tidak lagi
"menunggu" formula lama. Tiket ini **belum** ✅ Done penuh — T-135.4
(verifikasi browser angka "bulan ini" dengan data post nyata) tetap
tertunda karena workspace test Outstand kosong. Status diset 🚫, bukan ✅,
sampai ada akun test baru.

**Verifikasi T-135.4 (King Rezi + AI, 2026-10-22, akun real "Cook It Real
Good"):** diverifikasi via query SQL langsung ke
`analytics_workspace_snapshots` (Supabase project yang sama dipakai staging
& local): row `id=e2372e6a-4703-4c2e-b38d-704b9a7cf542`, `period='monthly'`,
`period_start='2026-10-01'`, `period_end='2026-10-22'` — persis kalender
bulan (tanggal 1 s.d. hari ini), BUKAN rolling 30 hari (row lama sejenis
punya `period_start='2026-09-21'`/`'2026-09-22'`, pola "now minus 30 hari").
Dikonfirmasi dengan data real (bukan fixture/test). T-135.4 dicentang PASS.

**Status final (update 2026-10-22):** seluruh checklist T-135 selesai dan
terverifikasi dengan data real. Tiket ditutup **✅ Done**.

### T-136 · Ambiguitas semantik label "Post terpublikasi" Home (KI-096)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done — implementasi ikut T-130, verifikasi browser PASS dengan data real (2026-10-23) |
| **Domain** | analytics · UI |
| **ADR** | — (keputusan produk soal sumber metric, bukan arsitektur) |
| **Spec** | tidak ada — single-issue |
| **Docs** | T-130/KI-093 (root cause teknis field `posts_count` terkait erat) |
| **Terkait** | T-130, T-134, T-135 (batch investigasi sama, 2026-10-21), T-133 (blocker) |
| **Depends** | sebaiknya diputuskan bersamaan dengan T-130 — kalau T-130 pindah ke hitung dari DB internal, label ini otomatis jadi akurat untuk makna "status internal" |

**Ditemukan (investigasi King Rezi, 2026-10-21):** label di
`DashboardHome.tsx:155-162` menyiratkan status internal
(`PublishingPost.status === 'published'`), tapi nilai `summary.totalPosts`
sebenarnya diambil mentah dari `posts_count` Outstand
(`AnalyticsService.getDashboardSummary` → `analytics-ingestion.use-case.ts`
→ `real-outstand-adapter.ts` `fetchWorkspaceMetrics`), yang bisa termasuk
post yang tidak pernah lewat sistem kita (native post di platform, post dari
akun yang sudah disconnect — lihat T-134/gap #1).

**Perlu keputusan produk:** apakah metric ini dihitung dari status internal
`PublishingPost` (konsisten dengan opsi perbaikan T-130), atau tetap dari
Outstand tapi dengan label yang lebih jujur (mis. "Post di akun terhubung"
bukan "Post terpublikasi").

- [x] **T-136.1** King Rezi memutuskan (via `AskUserQuestion`, 2026-10-21):
      ganti sumber data, ikut T-130 (DB internal) — bukan ganti label teks
      saja
- [x] **T-136.2** Implementasi sesuai keputusan T-136.1 di `DashboardHome.tsx`
      dan/atau `AnalyticsService.getDashboardSummary`
- [x] **T-136.3** Verifikasi browser: label dan angka konsisten secara makna
      (tidak ada lagi "Post terpublikasi" yang sebenarnya termasuk post dari
      akun disconnected/native) — **selesai 2026-10-23** bersama verifikasi
      T-130 (akun real "Cook It Real Good": Home menampilkan 12 post
      Oktober sesuai DB). Sebelumnya tertunda karena butuh workspace dengan
      data nyata

**Catatan implementasi (Prabowo Feature Engineer, 2026-10-21):**

T-136.2 selesai TANPA perubahan kode UI — implementasi T-130 (lihat § T-130
"Implementasi") sudah cukup: `summary.totalPosts` yang dikonsumsi
`DashboardHome.tsx:157-158` (`StatTile label="Post terpublikasi"`) sekarang
mengalir dari `TerminalPostsCountPort.countTerminalPosts` (status internal
`PublishingPost`: `Published`/`Failed`/`Imported`, dan efektif
`Published`+`Imported` saja karena `publishedAt` post `Failed` di-null-kan —
lihat catatan granularitas di § T-130), BUKAN lagi dari `posts_count`
Outstand. Jadi label "Post terpublikasi" sekarang akurat secara makna: tidak
lagi bisa kebawa post native/akun disconnected dari Outstand (itu gap T-134
yang terpisah dan sudah tidak relevan untuk `totalPosts` karena sumbernya
sudah bukan Outstand sama sekali). Tidak ada file `DashboardHome.tsx` atau
`AnalyticsService.getDashboardSummary` yang perlu diubah — keduanya sudah
generik (`summary.totalPosts` apa adanya), gap-nya murni di sumber data
`syncWorkspaceSnapshot` yang sudah diperbaiki di T-130. T-136.3 (verifikasi
browser) belum dieksekusi, sama seperti T-130 — dicatat sebagai follow-up,
bukan diasumsikan selesai.

**QA (Najwa QA Engineer, 2026-10-21):** verifikasi independen klaim "T-136.2
selesai TANPA perubahan kode UI" — dibaca langsung
`apps/web/src/app/(app)/components/DashboardHome.tsx` baris 157-158:
`label="Post terpublikasi"` dan `value={summary.totalPosts.toLocaleString("id-ID")}`
memang tidak berubah (tidak ada file `.tsx` yang terdiff di working tree
untuk keempat tiket ini — `git status` dikonfirmasi tidak ada perubahan
`.tsx`/`components/ui`). Karena tidak ada kode UI baru yang
diimplementasikan, langkah wajib DesignSync (AGENTS.md rule 10/T-103.3)
tidak applicable untuk QA sesi ini. T-136.3 (verifikasi browser label vs
angka) **tetap belum bisa dieksekusi** — sama keterbatasan lingkungan
(workspace Outstand kosong) seperti T-130/T-135.

**Rekomendasi status akhir (keempat tiket):** implementasi, test otomatis,
dan review kode PASS — siap lanjut ke tahap dokumentasi final Gibran Project
Manager. Checklist "Verifikasi browser dengan data real" (T-130 item
terakhir, T-134.4, T-135.4, T-136.3) tetap dicatat **terbuka/tertunda**
karena limitasi lingkungan (Outstand workspace kosong), bukan kegagalan QA
— perlu di-follow-up setelah ada akun test baru di-reconnect.

**Status final (Gibran Project Manager, 2026-10-21):** T-136.2 terbukti
sengaja tidak menyentuh kode UI (hanya mewarisi fix sumber data T-130),
diverifikasi independen QA. Tiket ini **belum** ✅ Done penuh — T-136.3
tertunda karena alasan eksternal yang sama dengan T-130/T-134/T-135. Status
diset 🚫, bukan ✅.

**Progress sesi verifikasi E2E 2026-10-22 (King Rezi + AI, akun real "Cook It
Real Good"):** T-136.3 terikat erat dengan T-130 (label "Post terpublikasi"
mengikuti sumber data `totalPosts` yang sama) — progress dan blocker-nya
identik, lihat catatan lengkap di § T-130 "Progress sesi verifikasi E2E
2026-10-22". Ringkas: Home menampilkan "Post terpublikasi: 0" konsisten
dengan sumber data DB internal untuk kasus Facebook `posts_count: null`,
tapi kasus nonzero riil belum berhasil diverifikasi karena import akun
besar (Instagram 1503 post) belum selesai diproses Outstand, dan ditemukan
bug baru **T-139/KI-099** yang menggagalkan insert DB untuk batch import
besar. Status tetap 🚫, BELUM Done.

**Keputusan dokumentasi batch (Gibran Project Manager, 2026-10-21):**

- Keempat tiket (T-130, T-134, T-135, T-136) substansinya (root-cause fix,
  implementasi, test otomatis, review Ridwan, QA Najwa) **tuntas** — status
  di masing-masing diset 🚫 (bukan ✅ Done, bukan 🟡), karena satu-satunya
  sisa pekerjaan di tiap tiket adalah verifikasi E2E browser yang terhambat
  faktor eksternal (tidak ada akun test Outstand di workspace King Rezi),
  bukan bug atau pekerjaan kode yang belum selesai.
- **Blocker T-133 TETAP tertutup (tidak dibuka)** — syarat yang tertulis
  eksplisit di `v02-publishing-mvp.md` § T-133 ("Begitu keempatnya ✅ Done,
  status tiket ini kembali ke 🚫 Sebagian siap") belum terpenuhi secara
  literal karena keempat tiket ini belum berstatus ✅ Done (masih 🚫,
  menunggu akun test). Begitu akun test Outstand baru tersedia dan
  item verifikasi browser T-130/T-134.4/T-135.4/T-136.3 lolos verifikasi browser, keempat tiket
  ini bisa langsung ditutup ✅ Done dan blocker T-133 dibuka tanpa perlu
  investigasi ulang — tidak ada pekerjaan kode tersisa.
- Keputusan definisi produk dari King Rezi yang mengubah metric/window
  user-facing (sumber `totalPosts` Home pindah ke status internal
  `PublishingPost`, window "bulanan" pindah ke kalender bulan, granularitas
  Home vs Analyze diterima berbeda) dicatat sebagai **ADR-136** —
  lihat `DECISIONS.md` dan `decisions/ADR-136-redefinisi-totalpost-window-bulanan-home-analytics.md`.
  Opsi "panggil Outstand DELETE saat disconnect" yang ditolak King Rezi
  (lihat § T-134 "Keputusan revisi scope") TIDAK memerlukan ADR terpisah —
  tidak ada kontrak baru dibuat, dan ADR-048/ADR-049 (disconnect tidak
  memanggil Outstand) tetap berlaku apa adanya, tidak diamendemen.

**Update status batch (Gibran Project Manager, 2026-10-22):** akun test
Outstand real ("Cook It Real Good", 4 channel) akhirnya tersedia dan dipakai
untuk sesi verifikasi E2E hari ini. Hasilnya **2 dari 4 tiket** berhasil
ditutup penuh: **T-134 ✅ Done**, **T-135 ✅ Done** (lihat catatan verifikasi
masing-masing di atas). **T-130 dan T-136 TETAP 🚫**, belum Done — root
cause `posts_count: null` untuk Facebook terkonfirmasi ulang dengan akun
real, tapi kasus nonzero riil (dibutuhkan untuk verifikasi browser yang
meyakinkan) belum bisa diperoleh karena Outstand sangat lambat memproses
import akun besar, dan ditemukan bug baru **T-139/KI-099** (Prisma
interactive transaction timeout saat insert batch import besar) yang ikut
menghambat. Blocker **T-133** karenanya TETAP tertutup — syarat "keempat
tiket ✅ Done" baru terpenuhi separuh, lihat `AVAILABLE_TICKETS.md` § T-133
untuk status terbaru.

**Status final batch (update 2026-10-23):** **T-130 ✅ Done** dan
**T-136 ✅ Done**. Verifikasi browser dengan akun real "Cook It Real Good"
selesai: Home menampilkan 12 post Oktober sesuai DB (item verifikasi browser
T-130 dan T-136.3 dicentang). Narasi "Status tetap 🚫, BELUM Done" di
bagian T-130/T-136 di atas adalah catatan historis sesi 2026-10-21/22 dan
sudah digantikan paragraf ini. Dengan keempat tiket batch ✅ Done, blocker
T-133 terbuka (lihat `v02-publishing-mvp.md` § T-133).

### T-139 · Prisma interactive transaction timeout saat import post batch besar (KI-099)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done — chunk per transaksi, diverifikasi dengan akun real Instagram (2026-10-23) |
| **Domain** | publishing |
| **Spec** | tidak ada — single-issue |
| **Docs** | tidak ada |
| **Terkait** | T-133 (blocker backfill), T-115 (job import periodik), ditemukan saat sesi QA T-130/T-134/T-135/T-136 2026-10-22 |
| **Depends** | — |

**Ditemukan (King Rezi + AI, 2026-10-22, sesi verifikasi E2E T-130/T-134/
T-135/T-136, akun real "Cook It Real Good"):** proses `import.sync` untuk
akun TikTok real dengan volume post besar (akun `vs7ig`, connectedAccountId
`c0624627-84a2-4a9c-b4e5-b90e7c098202`), saat akhirnya Outstand selesai
memproses import dan use-case kita mencoba menulis hasilnya ke DB.

**Error persis:**

```
Invalid tx.publishingPost.create() invocation ... Transaction API error: A
query cannot be executed on an expired transaction. The timeout for this
transaction was 5000 ms, however 5381 ms passed since the start of the
transaction. Consider increasing the interactive transaction timeout or
doing less work in the transaction.
```

Terjadi di fungsi `createImportedPost`
(`apps/web/src/lib/repositories/publishing/upsert-imported-posts.ts`, baris
~367 — pemanggil `tx.publishingPost.create()`), dipanggil dalam satu
interactive transaction Prisma per-batch upsert import lewat
`upsertImportedPostsTx` (fungsi yang sama, dipanggil dari
`IPublishingRepository.upsertImportedPosts` → implementasi Prisma
`apps/web/src/lib/repositories/publishing/publishing.repository.ts:1245-1252`,
`withCurrentUser(actingUserId, (tx) => upsertImportedPostsTx(tx, workspaceId, posts))`).

**Dampak:** import akan GAGAL (job balik ke status pending/retry lalu
akhirnya failed permanen setelah `max_attempts`) untuk akun dengan jumlah
post besar yang butuh waktu insert >5 detik per transaksi — relevan
langsung untuk **T-133.2** (re-trigger import 1 tahun ke belakang untuk akun
existing, berpotensi banyak post) dan untuk akun real manapun yang baru
connect dengan riwayat panjang (mis. Instagram 1503 post yang dipakai sesi
ini, yang juga belum selesai diimport sampai akhir sesi — kemungkinan akan
kena bug yang sama begitu Outstand selesai memprosesnya).

**Perbaikan yang perlu dicek (BUKAN diputuskan/dieksekusi sesi ini, hanya
dicatat sebagai arah):**

- Naikkan opsi `timeout` interactive transaction Prisma di pemanggilan
  `upsertImportedPosts`/`upsertImportedPostsTx` (default Prisma 5000ms
  terlalu pendek untuk batch besar).
- ATAU pecah batch import jadi beberapa transaksi lebih kecil alih-alih satu
  transaksi besar untuk seluruh batch.

- [x] **T-139.1** Arah perbaikan diputuskan King Rezi (2026-10-23): pecah
      batch (chunk per transaksi). All-or-nothing per batch hilang, jadi
      per chunk — aman karena `upsertImportedPostsTx` idempoten (dedup
      `connectedAccountId`+`platformPostId` dan `outstandPostId`) dan
      watermark baru dimajukan setelah `process()` sukses penuh
      (`import-posts-trigger.use-case.ts`), jadi retry hanya menghitung
      ulang chunk yang sudah commit sebagai duplikat
- [x] **T-139.2** Implementasi: `upsertImportedPostsInChunks` +
      `UPSERT_IMPORTED_POSTS_CHUNK_SIZE` (50) di
      `lib/repositories/publishing/upsert-imported-posts.ts`;
      `PublishingRepository.upsertImportedPosts` menjalankan satu
      `withCurrentUser` per chunk dengan `timeout` 15 detik
      (`UPSERT_IMPORTED_POSTS_TX_TIMEOUT_MS`, pengaman, bukan pengganti
      chunking). `withCurrentUser` menerima opsi `{ timeout }` opsional
- [x] **T-139.3** Test: `upsert-imported-posts.test.ts` — batch kosong, ukuran
      chunk, default size, error menghentikan chunk berikutnya, batch 230
      post lewat 5 transaksi dengan jumlah query per transaksi dibatasi,
      import ulang idempoten, dedup lintas chunk, dan chunk gagal
      (chunk sebelumnya commit, retry menyelesaikan sisa). Suite penuh 925
      passed, typecheck dan lint bersih. Keterbatasan: DB simulasi, durasi
      nyata terhadap Postgres hanya terbukti di T-139.4
- [x] **T-139.4** Verifikasi akun real (2026-10-23): import Instagram
      `cookitrealgood` lewat `scripts/t139-verify-large-import.ts` (polling
      longgar di luar batas 25 detik Server Action) menyimpan **182 post**
      dalam **18,6 detik** lewat chunk 50 — satu transaksi untuk seluruh
      batch akan melewati timeout 5000 ms. Tanpa error transaksi
      kadaluarsa. (Bug terpisah di jalur ambil hasil Outstand ditemukan dan
      ditutup di T-141.)

**Catatan:** tiket ini dibuat terpisah dari T-130/T-134/T-135/T-136 karena
scope-nya infrastruktur import secara umum (job `import.sync`), bukan
spesifik ke empat tiket analytics batch itu — tapi ditemukan dan dicatat di
sesi QA yang sama (2026-10-22).

### T-140 · Infinite redirect loop `/` ↔ `/login` saat session cookie stale/invalid (KI-100)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done — fix diimplementasikan, test regresi ditambahkan (919 passed, 0 fail), King Rezi konfirmasi `localhost:3000` bisa dibuka lagi |
| **Domain** | workspace · auth (`proxy.ts`) |
| **Spec** | tidak ada — single-issue |
| **Docs** | tidak ada |
| **Terkait** | ADR-076 (proxy.ts, migrasi `[slug]` → `(app)`), ditemukan King Rezi 2026-10-22 |
| **Depends** | — |

**Ditemukan (King Rezi, 2026-10-22):** `bun dev` lokal + buka
`http://localhost:3000/` di browser biasa (bukan Browser pane sesi ini) →
`ERR_TOO_MANY_REDIRECTS` ("localhost redirected you too many times").
Dikonfirmasi lewat tab Network DevTools: redirect 307 bolak-balik murni
antara `/` dan `/login`, berulang puluhan kali sampai Chrome menyerah.

**Root cause:** `apps/web/src/proxy.ts` — gate murah
`hasSessionCookie = Boolean(getSessionCookie(request))` (baris ~124) hanya
mengecek **keberadaan** cookie, bukan validitasnya. Alur yang terjadi:

1. `/` → `hasSessionCookie` true, bukan `isPublicAuthPage` → lanjut ke
   validasi penuh `auth.api.getSession()` (baris ~152) → `null` (cookie ada
   tapi SESSION-nya sudah tidak valid lagi — mis. baris `identity_session`
   kedaluwarsa/dihapus/dirotasi) → `redirectTo("/login")`.
2. `/login` → `hasSessionCookie` masih true (cookie fisik belum dihapus) DAN
   `isPublicAuthPage` true → `redirectTo("/")` (baris ~130-132).
3. Kembali ke `/` → sama persis seperti langkah 1 (cookie masih di browser,
   session masih invalid) → loop tanpa akhir.

Komentar kode di baris ~134-144 proxy.ts sendiri sudah mendokumentasikan gap
serupa untuk kombinasi `!hasSessionCookie && isPublicAuthPage` (sudah
ditutup) — tapi TIDAK menutup kombinasi "cookie ada tapi session di DB sudah
invalid", yang ternyata adalah skenario yang benar-benar terjadi di sesi ini
(kemungkinan dipicu oleh pembersihan data/testing berat sepanjang sesi
2026-10-21/22 yang menyentuh banyak baris DB, meski belum dikonfirmasi
baris `identity_session` spesifik mana yang invalid).

- [x] **T-140.1** Saat `auth.api.getSession()` di proxy.ts mengembalikan
      `null` untuk cookie yang ADA (bukan kombinasi lain yang sudah
      ditangani), hapus cookie session Better Auth di response redirect ke
      `/login` — pakai nama cookie yang di-resolve dari `getCookies(auth.options).sessionToken.name`
      (`better-auth/cookies`), BUKAN hardcode string, supaya tidak drift
      kalau `cookiePrefix`/`useSecureCookies` berubah nanti. Diimplementasikan
      lewat helper baru `apps/web/src/lib/better-auth/session-cookie-name.ts`
      (`getSessionCookieName()`) + fungsi `redirectToLoginClearingStaleSession()`
      di `proxy.ts`, dipakai di cabang `if (!session)` setelah validasi penuh
- [x] **T-140.2** Terapkan perbaikan serupa di
      `apps/web/src/app/onboarding/resume/route.ts` (cabang `!session`) untuk
      defense-in-depth — route ini bisa diakses langsung (dibypass proxy
      untuk prefix `/onboarding`) dengan cookie session stale yang sama.
      Diimplementasikan (hapus cookie sebelum redirect ke `/login`)
- [x] **T-140.3** Test: skenario cookie session ada tapi invalid
      (`auth.api.getSession` resolve `null`) tidak menghasilkan redirect
      balik ke halaman yang sama. Ditambahkan test baru di
      `apps/web/src/proxy.test.ts` ("clears the stale session cookie when
      redirecting to /login") — assert `response.cookies.get(...)` untuk
      nama cookie session kembali dengan `value: ""` dan `expires` di masa
      lalu, membuktikan cookie benar-benar dihapus (bukan cuma redirect
      tujuannya benar seperti test lama yang sudah ada sebelumnya). Full
      suite: **919 passed, 7 skipped, 0 fail** (naik dari 898 baseline
      sebelum T-140 + 1 test baru ini); `tsc --noEmit` dan `eslint .`
      (`apps/web`) bersih
- [x] **T-140.4** Verifikasi browser langsung oleh King Rezi di environment
      yang melaporkan bug ini (local `bun dev`) — dikonfirmasi King Rezi
      2026-10-22: `localhost:3000` bisa dibuka lagi setelah fix (hot-reload
      otomatis Next.js dev server). Catatan: ini konfirmasi akses normal
      kembali, BUKAN reproduksi ulang skenario cookie-stale-spesifik untuk
      membuktikan loop benar-benar tidak muncul lagi pada kasus itu persis
      (lihat gap T-140.3 di atas)

**Catatan:** ini BUG PRODUKSI (bukan limitasi test data seperti T-130/T-139)
— siapa pun yang punya session cookie stale (expired naturally, logout dari
tab lain, DB session dibersihkan manual) akan mengalami ini, bukan hanya di
local dev. Prioritas tinggi karena mengunci akses ke seluruh aplikasi tanpa
cara recover selain hapus cookie manual.

### T-141 · `fetchImportJobStatus` gagal HTTP 400 untuk import >100 post — `GET /v1/posts` limit maksimum 100 (KI-101)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done — pagination + test, diverifikasi dengan akun real Instagram (2026-10-23) |
| **Domain** | integration (Outstand adapter) |
| **Spec** | tidak ada — single-issue |
| **Docs** | tidak ada |
| **Terkait** | T-139 (ditemukan saat verifikasi T-139.4), T-133 (menghambat T-133.2), T-112 (adapter import) |
| **Depends** | — |

**Ditemukan (2026-10-23, verifikasi T-139.4 lewat `scripts/t139-verify-large-import.ts`):**
job import Instagram `cookitrealgood` (1503 post) selesai `completed` di
Outstand (job `BVlEn`), tapi `RealOutstandAdapter.fetchImportJobStatus`
lalu memanggil `GET /v1/posts` dengan `limit = imported + skipped` (ribuan)
tanpa `offset`. Outstand membatasi `limit` 1–100 per halaman (skema
`list_posts`), jadi respons HTTP 400 dan seluruh import akun besar gagal
sebelum menyentuh DB — terpisah dari T-139 (timeout transaksi) dan dari
keterlambatan Outstand ("masih diproses setelah 25 detik").

- [x] **T-141.1** `fetchImportJobStatus` mengambil `GET /v1/posts` per halaman
      (maks 100, `offset` = jumlah baris terkumpul) sampai jumlah yang
      dilaporkan job terkumpul, halaman pendek, atau `pagination.total`
      tercapai; `MAX_PAGES` 50 sebagai safety net
- [x] **T-141.2** Test: `real-outstand-adapter.test.ts` — job 230 post →
      3 halaman (limit 100/100/30, offset 0/100/200); test lama (satu
      halaman) tetap lolos
- [x] **T-141.3** Verifikasi akun real (2026-10-23): job Outstand
      `jpSt2` `completed`, 182 post terambil (2 halaman) tanpa HTTP 400,
      semua tersimpan, 12 di antaranya terbit Oktober 2026

### T-143 · Import periodik tidak pernah mengejar riwayat akun baru; hasil terpotong di 100 post (KI-102)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (2026-10-23, atas pernyataan King Rezi) |
| **Domain** | publishing · integration |
| **Spec** | tidak ada — single-issue |
| **Docs** | T-131 (lookback per trigger), T-115 (cron import), T-141 (pagination `/v1/posts`) |
| **Terkait** | T-133, T-141, ditemukan King Rezi 2026-10-23 (post TikTok 7 Okt tidak muncul) |
| **Depends** | — |

**Ditemukan (King Rezi, 2026-10-23):** akun TikTok `cookitrealgood` baru
terhubung, tetapi post tanggal 7 Okt 2026 tidak muncul. Outstand punya 118
post TikTok (`list_posts`, `total: 118`); DB kita hanya 100 (14 Mar – 30 Mei
2026), 18 terbaru tidak ada. Setelah import manual dengan limit 1000 (script
`t139-verify-large-import.ts`) 18 post masuk, termasuk post 7 Okt.

**Investigasi (2026-10-23):**

1. Import saat connect (`auto`, since 1 tahun, limit 1000) untuk TikTok
   berstatus `failed` — "masih diproses di Outstand setelah menunggu 25
   detik" — dan tidak pernah dipoll ulang oleh kita.
2. Cron periodik (`periodic`) memakai `since = periodicImportSince(...)`,
   yaitu `min(lastImportedUntil ?? (now − 24 jam), now − 24 jam)` dan
   `CRON_IMPORT_LIMIT = 100`. Untuk akun dengan watermark `null`, cron
   hanya meminta 24 jam terakhir, jadi **tidak pernah mengejar riwayat 1
   tahun** (itu tugas import connect/manual yang tadi gagal).
3. Post yang tetap masuk (100 terlama) kemungkinan besar berasal dari job
   Outstand connect yang akhirnya selesai di sisi Outstand, lalu diambil
   lewat `GET /v1/posts` oleh job cron. `fetchImportJobStatus` memakai
   `limit = imported + skipped`, atau **100 kalau keduanya 0**. `GET /v1/posts`
   mengurut `createdAt` menurun, sehingga halaman pertama (100) berisi post
   terlama (terbit Mar–Mei) dan 18 terbaru jatuh di luar. Ini sejalan dengan
   data, tapi **angka `imported`/`skipped` job cron tidak tersimpan**, jadi
   mekanisme tepatnya tidak bisa dibuktikan ulang.
4. Dugaan awal "terpotong CRON_IMPORT_LIMIT saat watermark null" **benar
   sebagian**: batas 100 ikut berperan lewat fallback `wanted = 100`, tapi
   penyebab utamanya adalah cron tidak melakukan lookback penuh dan import
   connect yang timeout tidak dipulihkan. `last_imported_until` TikTok masih
   `null`.
5. YouTube **bukan** kasus ini: Outstand mengembalikan 0 post untuk akun
   `nNvkl`, jadi 0 di DB benar. (Satu job periodik YouTube 22 Okt gagal
   "owner lookup kosong" lalu sukses 23 Okt.)

**Perbaikan (disetujui King Rezi, diimplementasi 2026-10-23; T-143.5 dinyatakan selesai oleh King Rezi, bukti cron belum terlihat di DB):**

- [x] **T-143.1** Periodik: kalau `lastImportedUntil === null` (belum pernah
      sync sukses), pakai `defaultSince` (1 tahun) dan limit
      `AUTO_MANUAL_IMPORT_LIMIT` (1000), bukan 24 jam / 100. Watermark
      dimajukan hanya kalau job tidak terpotong. Sinyal terpotong sekarang
      `imported + skipped + failed >= limit` dari angka job Outstand (bukan
      lagi `posts.length >= limit`, karena `GET /v1/posts` sudah dipaginasi
      penuh); tanpa `counts` jatuh ke `posts.length >= limit`. Keterbatasan
      yang tersisa: akun yang benar-benar punya >= 1000 post dalam setahun
      tetap tidak memajukan watermark (butuh cursor Outstand)
- [x] **T-143.2** `fetchImportJobStatus`: kalau `imported + skipped` 0, jangan
      jatuh ke limit 100 — paginasi sampai `pagination.total` tercapai
      (dibatasi `MAX_PAGES`), supaya hasil tidak terpotong. Catatan: T-141
      sudah menghapus limit `imported + skipped` (paginasi `fetchAllPostsPages`);
      T-143 menambah test 0/0 dengan 118 post dan membereskan docstring.
      Adapter juga melaporkan `counts` pada status `pending` (timeout polling)
      dan `fetchedPosts` pada kegagalan `POSTS_MAX_PAGES`
- [x] **T-143.3** Simpan `imported`/`skipped`/`failed` job di `lastError`/payload
      job `import.sync` supaya kasus seperti ini bisa dibuktikan. Disimpan di
      `background_jobs.payload.result` (`outstandImported/Skipped/Failed`,
      `fetchedPosts`, `insertedCount`, `skippedDuplicateCount`, `limit`) lewat
      `ImportJobOutcome.counts` + argumen ke-4 `markImportSyncJobStatus`
      (merge jsonb atomik `payload || {result}`; `since` yang benar-benar
      diminta ikut dicatat; jalur exception menyimpan angka yang sudah
      terkumpul)
- [x] **T-143.4** Test unit untuk watermark `null` (since 1 tahun, limit 1000)
      dan fallback 0/0 dengan >100 post
- [x] **T-143.5** Verifikasi dengan akun real baru (connect TikTok/Instagram,
      tunggu satu siklus cron). Dinyatakan selesai oleh King Rezi
      (2026-10-23). Catatan jujur: saat dicek AI di DB pada 2026-10-23 07:19
      UTC, belum ada job `import.sync` dengan `payload.result` (kode T-143
      belum pernah berjalan di cron) dan `last_imported_until` TikTok masih
      `null`; bukti verifikasi King Rezi tidak tercatat di sini. Kalau
      siklus cron 2026-10-24 00:00 UTC menunjukkan hal lain, buka ulang

**Sementara:** untuk akun yang sudah terpotong, jalankan
`bun --env-file=.env.local run scripts/t139-verify-large-import.ts <platform>`
(dedup aman) — sudah dipakai untuk TikTok 2026-10-23.

---

### T-158 · Project Claude Design lama belum dilepas dan isinya belum diverifikasi terhadap artifact (KI-103, ADR-140)

> **Tracker:** GitHub issue #426 (ADR-176). Update status there.

| Field | Value |
| --- | --- |
| **Status** | 🚫 Menunggu King Rezi (langkah manual di akun Claude Design) |
| **Domain** | design (referensi visual) |
| **Spec** | tidak ada — single-issue |
| **Docs** | KI-103, ADR-140, `context/ctx-design.md` |
| **Terkait** | ADR-042 dan ADR-056 (Superseded oleh ADR-140), T-156 |
| **Depends** | — |

**Ditemukan (2026-10-26):** ADR-140 memindahkan referensi visual ke artifact
Postific dan galeri Postific Design Review. Alur kerja ke depan sudah memakai
artifact dan terbukti dari sesi utama dan sesi subagent (read, list, publish).
Yang belum selesai adalah pembersihan project Claude Design lama. Standalone
Claude Design tutup **2026-12-14**.

**Kenapa terbuka:**

1. Project lama belum dilepas. Itu langkah manual di akun Claude Design King
   Rezi dan tidak bisa dikerjakan dari sesi AI.
2. Isi project lama belum dibandingkan dengan artifact. Pada 2026-10-26
   `DesignSync list_projects` tidak menampilkan project Postific lama (hanya
   project design-system yang bisa ditulis yang terdaftar), jadi AI tidak bisa
   memeriksa isinya tanpa `projectId`. Satu celah sudah ketemu: T-156 dulu
   merujuk `templates/settings-ai-clients.html` yang tidak ada di artifact
   (rujukan itu sudah dihapus dari tiket; kartu `ScreenSettingsAiClients` ada).
   Migrasi tidak terbukti mulus untuk setiap file, jadi rancangan yang hanya
   hidup di project lama bisa hilang saat dilepas.

**Yang harus dilakukan:**

- [ ] **T-158.1** King Rezi membandingkan daftar layar project Claude Design
      lama dengan galeri Postific Design Review, atau memberi `projectId`
      project lama (UUID di URL project di claude.ai/design) supaya AI bisa
      membaca `list_files` dan membandingkannya, hanya baca. Hasilnya daftar
      layar yang hanya ada di project lama (boleh kosong)
      _Perbandingan awal AI 2026-10-26 (hanya baca, `DesignSync list_files`
      memakai `projectId` dari `context/ctx-design.md`, tingkat nama file):
      tidak ada layar yang hanya ada di project lama. Semua template lama
      punya padanan kartu `Screen*` di artifact. `templates/oauth-consent.html`
      lama adalah versi satu halaman (lima state) yang sudah digantikan kartu
      `ScreenOauthConsent` dua langkah. Isi tiap file belum dibandingkan, jadi
      T-158.1 masih menunggu King Rezi memastikan di galeri._
- [ ] **T-158.2** Untuk tiap layar yang hanya ada di project lama dan masih
      dipakai: Neymar Product Designer memindahkannya ke artifact Postific,
      lalu King Rezi mengonfirmasinya lewat galeri review. Layar yang tidak
      dipakai dicatat sebagai tidak dimigrasi
- [ ] **T-158.3** King Rezi melepas project Claude Design lama **sebelum
      2026-12-14**
- [ ] **T-158.4** Setelah dilepas: tambahkan addendum bertanggal di ADR-140
      bahwa project lama sudah dilepas, lalu tutup tiket ini dan keluarkan
      KI-103 dari tabel Known Issues di `PROJECT_STATE.md`

**Bukan bagian tiket ini:** sebutan Claude Design di ADR lama dan tiket yang
sudah selesai adalah riwayat. Label "Gate Claude Design" dan nama folder skill
`claude-design-scope-discipline` sengaja dipertahankan (ADR-140).

---

### T-177 · Kedipan terang saat memuat halaman dalam mode gelap untuk pengunjung tanpa cookie `theme` (KI-104, ADR-055)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (2026-11-02, ADR-153; kode di PR 219, Verified (staging): `theme.e2e.ts` 5 tes lolos terhadap staging di run terfokus 2026-11-02; KI-104 ditutup) |
| **Domain** | UI (tema), halaman publik Start Page; kemungkinan berlaku di seluruh aplikasi |
| **Spec** | tidak ada — single-issue |
| **Docs** | KI-104, ADR-055 (amendemen T-039), ADR-097 poin 9, T-171, `app/layout.tsx` |
| **Terkait** | T-171 (ditemukan di uji otomatis T-171.2), T-039 |
| **Depends** | keputusan King Rezi soal pendekatan perbaikan |

**Ditemukan (2026-10-29):** uji Playwright lintas browser di staging untuk T-171.2
(Chromium, Firefox, WebKit). Dengan OS mode gelap dan tanpa cookie `theme`,
halaman `/u/<slug>` dilukis **terang dulu**. Kelas `dark` pada `<html>` baru
terpasang setelah lukisan pertama, lalu kartu dan lencana (`transition-colors`)
memudar dari putih ke gelap. Latar `body` berganti seketika, jadi sesaat ada
kartu putih di atas latar gelap, dan teks putih "Postific" di lencana putih
nyaris tak terbaca. Mode terang tidak terpengaruh.

**Bukti terukur** (per frame, `colorScheme: dark`, staging Railway, halaman publik
`e2e-start-page`; angka lengkap di `v06-start-page-mvp.md` § T-171):

| Mesin | Kelas `dark` terpasang | Pemudaran lencana putih → gelap |
| --- | --- | --- |
| Chromium | ±283 ms setelah load | ±283 sampai 431 ms |
| Firefox | ±890 ms (jaringan staging lebih lambat) | ±890 sampai 1036 ms |
| WebKit | sudah gelap di sampel pertama (±217 ms) | ±217 sampai 353 ms |

**Kenapa ini masalah:** `app/layout.tsx` menyatakan "tidak ada flash tema salah"
(ADR-055) dan memasang skrip `theme-system-default` (`beforeInteractive`) justru
untuk kasus ini: cookie `theme` belum ada, jadi mode mengikuti OS. Pengunjung
halaman publik hampir selalu anonim tanpa cookie itu, dan banyak yang memakai OS
mode gelap, jadi ini kasus utama halaman publik, bukan kasus pinggir.

**Belum diketahui (jangan diasumsikan):**

- Penyebab pastinya. Yang terukur hanya urutan dan waktunya; skrip
  `beforeInteractive` tampaknya berjalan setelah lukisan pertama. Belum diperiksa
  bagaimana Next menyuntikkan skrip itu pada build produksi.
- Apakah ada sebelum PR 217 dan apakah berlaku di halaman `(app)` (belum diukur;
  hanya halaman publik yang diukur).
- Apakah Safari asli (iOS dan macOS) menunjukkan hal yang sama. WebKit Playwright
  menunjukkannya, tetapi bukan Safari sungguhan.

**Yang harus dilakukan:**

- [x] **T-177.1** (2026-10-29) Selidiki penyebab di build produksi: urutan eksekusi skrip
      `theme-system-default` terhadap lukisan pertama, di halaman publik dan di
      halaman `(app)`; bandingkan dengan pengguna ber-cookie `theme` eksplisit.
      Hasilnya penyebab terbukti dan cakupannya, tanpa mengubah kode.
      **Penyebab (terbukti dari HTML staging dan kode Next 16.2.10):** di App
      Router, `next/script` dengan `strategy="beforeInteractive"` **tidak** menjadi
      `<script>` inline yang berjalan saat HTML di-parse. Next mengubahnya jadi
      antrean `(self.__next_s=self.__next_s||[]).push([0,{"children":"(function(){...classList.add(\"dark\")...})();","id":"theme-system-default"}])`
      (HTML `/u/cook-it-real-good` dan `/login` di staging). Antrean itu hanya
      dieksekusi oleh `loadScriptsInSequence()` di `next/dist/client/app-bootstrap.js`,
      yaitu setelah chunk JS framework dimuat dan tepat sebelum hydration. Sementara
      itu HTML sudah diterima, stylesheet sudah ada di `<head>`, dan `body` sudah
      bisa dilukis dengan kelas `dark` yang belum terpasang (RSC selalu merender
      "light" bila cookie kosong). Itu sesuai urutan terukur di atas
      (kelas `dark` ±217 sampai 890 ms setelah load). **Cakupan:** `app/layout.tsx`
      adalah root layout, jadi mekanisme yang sama ada di semua rute, bukan hanya
      `/u/*` (pola antrean yang sama terbukti ada di HTML `/login`; kedipan visual di
      halaman `(app)` belum diukur). Pengguna ber-cookie `theme` eksplisit tidak
      terpengaruh: kelas `dark` dirender server-side dan skrip tidak dipasang.
      **Batasan perbaikan:** pada `/u/*`, CSP berbasis nonce dengan
      `'strict-dynamic'` (T-160, ADR-144) memblokir `<script>` inline tanpa nonce,
      jadi skrip inline sungguhan di `<head>` perlu nonce dari header `x-nonce`
      (hanya ada di `/u/*`)
- [x] **T-177.2** (2026-10-29, King Rezi memilih skrip inline sinkron; tanpa
      perubahan tampilan sehingga tidak butuh rancangan baru, ADR-055 tidak
      berubah) King Rezi memutuskan pendekatan perbaikan setelah penyebab
      jelas. Catat di tiket ini (atau ADR bila mengubah keputusan ADR-055).
      Karena tampilan yang terlihat pengguna berubah, ini **UI/UX-related**:
      cek artifact Postific lebih dulu (aturan UI #10) sebelum kode
- [x] **T-177.3** (2026-10-29) Perbaiki dan tambahkan tes E2E Playwright.
      **Hasil:** `app/layout.tsx` memakai `<script>` inline biasa di `<head>`
      (bukan `next/script`), dengan `nonce` dari header `x-nonce` (ada di `/u/*`).
      Tes baru `apps/web/e2e/theme.e2e.ts` (5 tes: OS gelap, OS terang, cookie
      `theme=light`, di `/login` dan `/u/e2e-start-page`). **Terverifikasi:** build
      produksi lokal (`next build` + `next start`): HTML memuat skrip inline di
      `<head>` (bukan antrean `__next_s`), 5 dari 5 lolos, 0 pesan konsol
      (tanpa pelanggaran CSP dan tanpa peringatan hydration); build lama di staging
      **gagal** pada tes OS gelap di kedua rute (kelas `dark` belum ada saat body
      muncul), jadi tes terbukti menangkap bug. Typecheck, eslint, dan `bun run test`
      (1532 lolos) hijau. **Batasan:** 404 `/u/<slug tak ada>` memakai shell error
      yang dirender di client (tanpa skrip tema di HTML awal), jadi tidak
      diuji dan tidak diubah di sini; belum diukur apakah itu kedipan nyata (body
      shell kosong). Tes dijalankan di Chrome saja (config E2E), kedipan di Firefox
      dan WebKit tidak diukur ulang setelah perbaikan. Tes asli:
      dengan
      `colorScheme: dark` dan tanpa cookie, kelas `dark` sudah terpasang pada
      lukisan pertama dan warna kartu/lencana tidak berubah selama 1 detik
      pertama (definisi tiket selesai ADR-149). Baca CSP sebelum screenshot
      (screenshot Playwright WebKit menyuntik `<style>`, lihat T-171)
- [x] **T-177.4** (2026-10-29, diuji King Rezi) Verifikasi di Safari asli (iOS gelap dan macOS gelap) dan
      catat di tabel hasil T-171.2. **Hasil:** build lokal yang sudah diperbaiki
      (`next start`, dibuka lewat tunnel ngrok sementara, halaman
      `/u/e2e-start-page`, tab/jendela privat, OS gelap): Safari iPhone (iOS 18) dan
      Safari macOS tampil gelap dan **tidak ada kilas terang** menurut pengamatan
      King Rezi (versi macOS/Safari dan model iPhone tidak dicatat). **Penting:**
      di **build lama di staging** (halaman `cook-it-real-good`) King Rezi juga
      **tidak melihat kilas terang** di kedua perangkat. Jadi uji mata di Safari asli
      **tidak membedakan build lama dan baru**: kedipan KI-104 hanya terukur per
      frame di Playwright (Chromium, Firefox, WebKit) dan tidak terlihat oleh mata
      di Safari asli; bukti bahwa perbaikan bekerja adalah tes E2E (gagal di build
      lama, lolos di build baru, T-177.3), bukan uji mata ini. Tunnel dan server
      lokal sudah dimatikan. **Penutupan (2026-11-02):** PR 219 ter-merge ke staging 2026-10-29. `theme.e2e.ts` (5 tes) lolos terhadap staging di run terfokus lokal (`playwright test e2e/theme.e2e.ts --project=chrome --no-deps`, Chrome, tamu tanpa login; `5 passed`). Run penuh E2E staging 41402235403 gagal hanya di `mcp.e2e.ts` (lihat T-193). Sisa yang tidak menghalangi penutupan:
      kedipan di Firefox dan WebKit tidak diukur ulang; 404 `/u/<slug tak ada>`
      (shell error client) tidak diubah dan tidak diukur; kedipan visual di
      halaman `(app)` tidak diukur

**Bukan bagian tiket ini:** perubahan tampilan tema selain kedipan ini, dan
pilihan tema Light/Dark eksplisit pengguna (cookie `theme` sudah benar).

---

### T-195 · Scheduling fails with Outstand HTTP 400 and one post published immediately while recorded as `failed` (KI-105)

> **Tracker:** GitHub issue #347 (ADR-172). Update status there; this section is frozen until the ticket closes.

| Field | Value |
| --- | --- |
| **Status** | ✅ Closed 2026-12-30; the reason and any follow-up are in issue #347 |
| **Domain** | publishing, integrasi Outstand (ACL) |
| **Spec** | tidak ada: investigasi dulu, spec bila perbaikannya multi-sesi |
| **Docs** | KI-105, ADR-092, T-025.2, `real-outstand-adapter.ts` (`schedulePost`, `createPost`) |
| **Terkait** | T-189.3 (uji post Scheduled), T-153 |
| **Depends** | — |

**Ditemukan (2026-11-03)** saat King Rezi menjadwalkan post di staging, workspace
Cook It Real Good (akun Facebook nyata). Data hanya-baca (Supabase dan Outstand):

- Tiga post (`a2459502…` draft buatan MCP, `88120df3…` post, `4e95e42a…` reel)
  berstatus `failed` dengan galat "Outstand client error (HTTP 400): Outstand API
  mengembalikan HTTP 400 pada /v1/posts". Jadwal ke depan (Desember 2026 sampai
  Februari 2027).
- Untuk `a2459502…`, `retry_outstand_post_id` terisi (`cGk8t`) sedangkan target
  tetap `pending`. Di Outstand post `cGk8t` berstatus `published`,
  `scheduledAt: null`, terbit 2026-11-03 04:56:26 UTC ke halaman Facebook nyata,
  padahal jadwal di Postific 2027-01-03. Post itu sudah dihapus dari Facebook atas
  izin King Rezi (`delete_remote_post`).

**Belum diketahui (jangan diasumsikan):**

- Penyebab HTTP 400. Pesan galat Outstand hilang: `mapHttpErrorToIntegrationError`
  memakai pesan bawaan karena bentuk body galat tidak dikenali
  `extractErrorMessage` (hanya `message`, `error`, `detail`,
  `error_description` berupa string). Isi body 400 sebenarnya belum teramati.
- Jalur yang membuat `cGk8t` tanpa `scheduledAt` (kemungkinan retry atau "Publish
  now" setelah kegagalan, belum dibuktikan; kode `publishNow` memang memanggil
  endpoint yang sama tanpa `scheduledAt`).
- Apakah 400 terkait media, format Reel, atau `scheduledAt` jauh di depan.

**What to build:**

- [x] **T-195.1** `🟡 Done (code) (2026-11-03)` Catat body galat Outstand pada
      4xx supaya penyebab 400 terlihat; `extractErrorMessage` kini mengenali
      `error.message`, `errors[]`, `message[]`, dan memakai ringkasan JSON
      (dipotong 500 karakter) untuk body tak dikenal. Tes di
      `outstand-http-client.test.ts` (119 lulus di folder adapter). Belum
      Verified (staging): setelah deploy, ulangi satu penjadwalan di E2E Sandbox
      untuk membaca pesan 400 yang sebenarnya. Branch `fix/t-195-outstand-error-body`,
      belum di-commit.
- [ ] **T-195.2** `🟡 Done (code), penyebab 400 belum terbukti dari body asli`
      Reproduksi nyata TIDAK dilakukan: satu-satunya org Outstand yang bisa
      diakses agen berisi akun nyata Cook It Real Good (Facebook, Pinterest,
      TikTok, Instagram x2, YouTube) dan tidak ada akun E2E Sandbox, jadi tidak
      ada panggilan tulis ke Outstand. Bukti yang ada: (a) kontrak `create_post`
      Outstand menyatakan `scheduledAt` harus dalam 30 hari dan nilai lebih jauh
      ditolak tanpa membuat post (sejalan dengan ADR-154); (b) ketiga post gagal
      dijadwalkan Desember 2026 sampai Februari 2027, sedangkan saat dijadwalkan
      (2026-11-03) belum ada guard 30 hari (T-198 baru ada sesudahnya); (c) tidak
      ada bukti kedua yang lebih kuat: body galat 400 belum pernah teramati.
      Kesimpulan: penyebab paling mungkin, belum terbukti. Guard T-198 di
      `SchedulePostsUseCase` sudah menolak kasus ini sebelum menghubungi Outstand
      (tes regresi ditambahkan). Pembuktian akhir: T-195.4 membaca body 400 lewat
      pencatatan T-195.1 di E2E Sandbox dengan `scheduledAt` > 30 hari.
- [x] **T-195.3** `🟡 Done (code)` Jalur terbit-langsung terbukti dari kode:
      `RetryFailedTargetUseCase` memanggil `publishNow` (tanpa `scheduledAt`) untuk
      target gagal dari post yang dijadwalkan; Outstand menerbitkan seketika,
      `retry_outstand_post_id` terisi, target tetap `pending` karena outcome belum
      dilaporkan. Ini cocok dengan `cGk8t` (`scheduledAt: null`, terbit saat
      itu). Perbaikan: retry ditolak (`ConflictError`) bila `scheduledAt` post
      belum tiba dan post belum pernah Publish Now (`publishedAt` kosong), sebelum
      delete/reset/network; retry tetap jalan bila jadwal sudah lewat. Sinkron
      status: `SchedulePostsUseCase` membatalkan post Outstand (best-effort
      `deletePost`) bila penyimpanan `outstandPostId`/status gagal setelah Outstand
      menerima jadwal; `RetryFailedTargetUseCase` tidak lagi menandai target
      `failed` bila hanya penyimpanan `retryOutstandPostId` yang gagal (post sudah
      ada di Outstand). Berkas: `schedule-posts.use-case.ts`,
      `retry-failed-target.use-case.ts`, `RetryTargetRecord` (+`postScheduledAt`,
      `postPublishedAt`), `lib/repositories/publishing/publishing.repository.ts`.
      **Diputuskan King Rezi (2026-11-05): TOLAK.** Retry untuk post terjadwal masa
      depan ditolak (`ConflictError`, perilaku kode saat ini); tidak dijadwalkan
      ulang, jadi method repository baru tidak diperlukan. Retry atas post yang
      jadwalnya sudah lewat tetap terbit langsung. Belum di-commit.
- [ ] **T-195.4** Tes regresi, lalu verifikasi di staging **tanpa akun nyata**.
      Bagian tes regresi selesai (2026-11-04): tes batas publik sudah ada untuk
      guard 30 hari (`SchedulePostsUseCase`), penolakan Retry post terjadwal
      (`RetryFailedTargetUseCase`), dan pencatatan body 400 (`outstand-http-client`);
      ditambah satu tes adapter (`schedulePost` jadwal jauh, 400 mempertahankan
      detail Outstand, tidak retryable, `scheduledAt` tetap terkirim). Body 400 di
      tes itu SIMULASI, bukan teramati. **Not yet proven:** pembuktian penyebab 400
      dari body asli TIDAK dilakukan. `OUTSTAND_API_KEY` di env local terbukti (list
      akun, hanya baca) terhubung ke org berisi akun nyata Cook It Real Good
      (Facebook, Pinterest, TikTok, Instagram x2, YouTube), bukan E2E Sandbox,
      sehingga tidak ada panggilan tulis ke Outstand. Butuh kredensial org E2E
      Sandbox yang terbukti hanya berisi akun Sandbox, lalu jadwalkan > 30 hari
      lewat adapter dan baca body 400.
      **Diputuskan King Rezi (2026-11-05):** tidak ada org E2E Sandbox di
      Outstand, jadi pembuktian ditunda. Kode dan tes regresi dianggap selesai;
      T-195.2 dan T-195.4 tetap terbuka sampai ada org Sandbox (atau tenant uji)
      dengan akun uji. Sementara itu pencatatan T-195.1 akan menangkap body 400
      bila terulang di staging. Pertanyaan T-195.3 (Retry post terjadwal masa
      depan: tolak atau jadwalkan ulang) diputuskan 2026-11-05: tolak (lihat
      T-195.3); tes penolakan di T-195.4 sudah sesuai keputusan itu.

**Temuan investigasi baca-saja, Jalur C gelombang 8 (2026-11-05).** Sumber: Supabase
staging (SELECT), Outstand `get_post`/`list_posts`, `real-outstand-adapter.ts`.
Tidak ada tulis ke Outstand maupun DB.

- Terbukti (dari bacaan): `schedulePost` dan `publishNow` memakai `createPost`
  yang sama dan membangun body yang sama (`containers[].media` bila ada media),
  bedanya hanya `scheduledAt`. Post `cGk8t` (Facebook, satu media PNG) terbit
  lewat jalur tanpa `scheduledAt` dengan payload media yang sama, jadi bentuk
  media dan akun Facebook diterima Outstand. Waktu: `a2459502` gagal
  04:55:47, `cGk8t` dibuat 04:56:17 (30 detik sesudahnya), cocok dengan jalur
  Retry di T-195.3.
- Terbukti: Outstand tidak menyimpan post apa pun dari tiga percobaan gagal
  (`list_posts` sejak 2026-11-03 hanya memuat `cGk8t`, dua post Instagram
  terjadwal, dan post impor). Sejalan dengan 400 yang menolak sebelum membuat
  post, bukan dengan kegagalan sebagian.
- Korelasi: ketiga kegagalan (Facebook, satu media, `post` x2 dan `reel` x1)
  berjadwal 39 sampai 92 hari. Dua penjadwalan sukses di hari yang sama (`IlP62`,
  `RNjZy`, Instagram, tanpa media) berjadwal 29 hari 22 jam, di dalam batas 30
  hari. Jadi `scheduledAt` > 30 hari adalah penjelas yang paling hemat, tetapi
  tercampur dengan "ada media" dan "Facebook": tidak ada data penjadwalan
  bermedia atau Facebook dalam 30 hari.
- Not yet proven: body 400 asli (pesan galat tidak pernah tercatat sebelum T-195.1),
  apakah Reel Facebook bermasalah sendiri (satu sampel, tertutup oleh faktor
  jadwal), dan apakah penjadwalan Facebook bermedia dalam 30 hari berhasil.
  Pembuktian membutuhkan uji tulis; usulan uji terkecil: di org Sandbox, jadwalkan
  (a) Facebook `post` + media dengan jadwal +7 hari (harus sukses), (b) hal yang
  sama +45 hari (harus 400, baca body lewat T-195.1), (c) Reel +7 hari. Setelah
  itu hapus ketiganya. Tidak dijalankan: tidak ada org Sandbox.
- Tidak ada perubahan kode di sesi ini.

**Uji tulis langsung ke Outstand (2026-11-05, izin King Rezi di chat, dijalankan sesi utama lewat tool MCP, bukan lewat aplikasi).** Akun: Instagram `turanilkerl` (`IDveX`, satu-satunya akun cocok "turan"; kecocokan dengan workspace E2E tidak dicek lewat DB). Tiga post maksimal, semuanya dihapus; `list_posts` sesudahnya kosong.

- (a) Instagram post + satu gambar JPG (23 KB), jadwal +7 hari: **sukses terjadwal** (`1EaM9`; `get_post`: `status: pending`, `publishedAt: null`, antrean publikasi terisi). Dihapus.
- (b) uji pertama jadwal +45 hari: **ditolak validasi tool MCP** sebelum request keluar ("scheduledAt cannot be more than 30 days in the future"). Ini mengonfirmasi batas 30 hari di sisi Outstand, tetapi bukan body 400 asli dari `/v1/posts`: body itu tetap belum teramati. Atas koreksi King Rezi, (b) seharusnya di bawah 30 hari: diulang dengan jadwal +29 hari (2026-12-04T06:30:00Z), gambar yang sama: **sukses terjadwal** (`e98it`, `status: pending`, `publishedAt: null`, antrean terisi). Dihapus.
- (c) Instagram Reel (video MP4 6,7 MB), jadwal +7 hari: **sukses terjadwal** (`IlgrC`). Dihapus.
- Bukti tambahan: media, akun Instagram, dan format video bukan penyebab 400 untuk jadwal dalam 30 hari. Tidak diuji: Facebook (post, Reel) bermedia dalam 30 hari. Dugaan jadwal > 30 hari tetap penjelas paling hemat dan kini diperkuat deskripsi batas Outstand, tetapi belum terbukti sebagai penyebab 400 di jalur aplikasi.

**Aturan sampai tiket ini selesai:** jangan menguji post Scheduled di workspace
yang punya akun sosial nyata; pakai E2E Sandbox.

---

### T-196 · RLS disabled on 8 `public` tables exposed to anon and authenticated roles (KI-106)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (2026-11-27; migration applied to the shared staging DB and verified; sign-in after the migration not yet observed) |
| **Mode** | HITL (T-196.1 diputuskan King Rezi; sisanya AFK setelah itu) |
| **Domain** | database, keamanan |
| **Spec** | tidak ada |
| **Docs** | KI-106, ADR-167, `product-discovery/05-architecture/database-strategy.md`, `mcp_*` (pola policy `app_runtime` di T-151), advisor Supabase `rls_disabled` |
| **Terkait** | T-189.1, T-189.4 |
| **Depends** | keputusan King Rezi: policy per tabel, dan apakah koneksi aplikasi memakai `app_runtime` atau pemilik |

**Ditemukan (2026-11-03)** lewat advisor Supabase pada DB staging
(`ndcrkzqgqukqfmekgoze`): RLS nonaktif pada `_prisma_migrations`, `identity_user`,
`identity_session`, `identity_account`, `identity_verification`, `workspaces`,
`background_jobs`, `outstand_webhook_events`.

**Not yet proven saat ditemukan (2026-11-03; sebagian sudah dibuktikan di T-196.1, lihat Hasil dan daftar Not yet proven di bawah):** advisor hanya melaporkan RLS mati.
Apakah data benar-benar terbaca bergantung pada grant ke `anon`/`authenticated`
dan pada eksposur schema `public` lewat PostgREST; itu belum diuji. Kunci publik
Supabase biasanya sudah dikirim ke browser untuk Realtime dan Storage
(AGENTS.md #6), jadi keterpaparannya mungkin tinggi, tetapi belum diperiksa.
Apakah tabel yang sama juga tanpa RLS di production belum diketahui (belum ada).
Agen tidak mengubah apa pun.

**Catatan:** mengaktifkan RLS tanpa policy memblokir semua akses non-pemilik,
termasuk login Better Auth bila aplikasi tersambung sebagai peran non-pemilik
(mis. `app_runtime`). Jangan mengaktifkan RLS pada tabel mana pun sebelum
T-196.1 dan T-196.2 selesai.

- [~] **T-196.1** Buktikan keterpaparan: baca tabel itu sebagai `anon` dan
  `authenticated` (hanya baca, tanpa mengubah data) dan periksa grant serta
  eksposur PostgREST. Hasilnya menentukan prioritas.

      **Hasil (2026-11-04, DB staging `ndcrkzqgqukqfmekgoze`, hanya baca,
          tanpa mencetak isi baris):**

          - Grant: `anon` dan `authenticated` punya `USAGE` pada schema `public` dan
            privilege penuh (SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES,
            TRIGGER) pada kedelapan tabel itu. Jadi bukan hanya baca; secara grant,
            tulis dan hapus juga terbuka (tulis tidak diuji).
          - Baca sebagai peran (transaksi `begin read only` + `set local role` +
            `rollback`, hanya `count(*)`): **terbaca oleh `anon` dan `authenticated`**
            pada ke-8 tabel. Jumlah baris: `_prisma_migrations` 68, `identity_user` 4,
            `identity_session` 43, `identity_account` 4, `identity_verification` 0,
            `workspaces` 2, `background_jobs` 2715, `outstand_webhook_events` 0.
            Dua tabel kosong tidak membuktikan apa-apa selain grant.
          - Kontrol: `workspace_members` (RLS aktif) terbaca 0 baris oleh kedua
            peran, jadi RLS memang bekerja di tabel lain dan perbedaannya nyata.
          - Seluruh tabel `public` lain (RLS aktif) juga punya grant penuh ke kedua
            peran; hanya RLS yang menahannya.
          - Eksposur PostgREST: `rolconfig` `authenticator` tidak memuat
            `pgrst.db_schemas`, jadi tidak ada pembatasan di tingkat peran DB; nilai
            sebenarnya (pengaturan Data API dashboard) tidak terbaca lewat MCP.
            Schema `public` berlaku sebagai default PostgREST.
          - Production: tidak disentuh dan tidak ditentukan.

          **Not yet proven:** (a) GET PostgREST nyata dengan kunci publishable
          (bukti uji lewat HTTP; peran DB sudah terbukti, jalur HTTP belum), (b)
          apakah Data API aktif dan `public` terekspos di dashboard staging, (c)
          uji tulis (sengaja tidak dilakukan), (d) kondisi production, (e) apakah
          isi `identity_session`/`identity_account` memuat token yang dapat dipakai
          (isi tidak dibaca). Dugaan kuat: keterpaparan tinggi bila Data API aktif;
          prioritas tertinggi `identity_session`, `identity_account`,
          `identity_verification`, `identity_user`, lalu `workspaces`,
          `background_jobs`, `outstand_webhook_events`, `_prisma_migrations`.

- [x] **T-196.2** Keputusan King Rezi: peran koneksi aplikasi (pemilik atau
      `app_runtime`), policy per tabel, dan urutan; tulis policy beserta
      langkah rollback untuk tiap tabel sebelum satu pun diubah.

      **Decided by King Rezi (2026-11-27):**
      - Facts checked first (staging, read only): the app connects as `postgres` through Supavisor (6 sessions, no `app_runtime` session seen); `postgres` owns all 8 tables and has `BYPASSRLS`; `app_runtime` exists, has no `BYPASSRLS`, and holds SELECT/INSERT/UPDATE/DELETE on all 8; the browser only uses Realtime `postgres_changes` on `notifications` and `publishing_posts` (the only `public` tables in `supabase_realtime`); no Supabase JS `.from()` reads these 8 tables.
      - **Pattern: ADR-141** (as on `mcp_*`): `ENABLE ROW LEVEL SECURITY` plus one `FOR ALL TO app_runtime USING (true) WITH CHECK (true)` policy per table, guarded by `IF EXISTS` on the role; no policy for `anon`/`authenticated` (default deny). Grants are not revoked. Recorded as **ADR-167** (extends the ADR-141 scope, as ADR-152 did; the AI first said no ADR was needed and corrected that the same day).
      - **Rollout: one migration for all 8 tables** (replaces the per-table plan in T-196.3), followed by sign-in, publish, webhook, and job-runner checks on staging and the Supabase advisor.
      - **Apply:** the AI writes the migration, tests, and a rollback script and opens a PR to `staging`; after merge King Rezi runs `bun run db:deploy`; the AI then verifies.
      - Rollback: per table `DROP POLICY IF EXISTS ...; ALTER TABLE ... DISABLE ROW LEVEL SECURITY;` (written into the migration PR).
- [x] **T-196.3** (2026-11-27: migration `20261127100000_t196_enable_rls_exposed_tables` applied by King Rezi with `db:deploy` at 07:27:01 UTC, before PR 312 was merged. **Correction:** the app connects as `app_runtime` (no BYPASSRLS), not `postgres` as first assumed from one `pg_stat_activity` snapshot, so the `app_runtime` policies are what keep it working. Evidence: the opt-in integration test (`T196_RLS_DB_TEST=1`) passes 4/4 on the shared DB: RLS on and exactly one policy, for `app_runtime`, on each table; `anon`/`authenticated` have no BYPASSRLS; the app reads all eight tables and an insert into `identity_verification` succeeds (rolled back). Live read check as `postgres` switching roles: `anon` and `authenticated` read 0 rows in every table while the owner reads real rows (identity_session 93, background_jobs 12 492, _prisma_migrations 79). Staging after the migration: job runner 200 at 07:28, 6 new `background_jobs` rows written, Outstand webhook 200 at 07:27:15, no permission or RLS errors in the Railway logs. Not yet proven: a sign-in after the migration (no session created since) and publishing.) Migrasi RLS per tabel (mulai dari tabel dengan dampak login
      terkecil), uji sign-in dan alur utama di staging setelah tiap tabel, dan
      rollback bila gagal.
- [x] **T-196.4** Ulangi advisor Supabase dan catat hasil. (2026-11-27, 07:29 UTC: the `rls_disabled_in_public` finding is gone. The advisor now reports a separate issue: 8 `SECURITY DEFINER` functions in `public` that `anon` and `authenticated` can call through `/rest/v1/rpc/` (lints 0028, 0029), recorded as KI-110 / T-312.)

---

### T-197 · Instagram and other platforms can be scheduled or published without media (KI-107)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (code) 2026-11-03; Verification `staging`: butir staging di T-189 (ADR-161) |
| **Domain** | publishing, draft editor, MCP |
| **Spec** | tidak ada |
| **Docs** | KI-107, ADR-154 (mengamandemen ADR-121), `content-format-matrix.ts`, `Modal.tsx` |
| **Terkait** | T-198, T-195, T-200 (aturan jenis media Reel) |
| **Depends** | rancangan UI dikonfirmasi King Rezi (aturan 10 `AGENTS.md`) |

**Ditemukan (2026-11-03)** oleh King Rezi: Instagram bisa dijadwalkan tanpa gambar.
Penyebab: `MEDIA_COUNT_BOUNDS_BY_FORMAT` menetapkan `Post` min 0 untuk semua platform (ADR-121).

**What to build (ADR-154 poin 1 dan 3):**

- [x] **T-197.1** `🟡 Done (code) (2026-11-03)` Minimum media per pasangan platform + format di
      `content-format-matrix.ts`: Instagram (Post/Reel/Story), Facebook Reel/Story,
      Pinterest Pin, TikTok, YouTube wajib ≥1; Facebook Post, LinkedIn, Threads, X
      boleh 0. Fungsi agregat menerima `{platform, format}`; tes unit per platform.
- [x] **T-197.2** `🟡 Done (code) (2026-11-03)` Tegakkan di `scheduleDraftAction`, `publishNowAction`, dan jalur
      MCP `schedule_posts`; draft tetap boleh tanpa media.
- [x] **T-197.3** `🟡 Done (code) (2026-11-03)` Mirror di `Modal.tsx`: Alert inline (teks menyebut platform),
      Publish Now dan Schedule disabled. Mengikuti rancangan yang sudah dikonfirmasi.
- [x] **T-197.4** `🟡 Done (code) (2026-11-03)`: review Ridwan dan QA Najwa selesai; tampilan browser lokal dicek King Rezi. Belum Verified (staging). Tes regresi, review Ridwan, QA Najwa; verifikasi staging tanpa
      akun nyata.

**Not yet proven (jangan diasumsikan):**

- TikTok dan YouTube wajib media: keputusan King Rezi, bukan kalimat eksplisit
  di dokumen Outstand.
- Instagram wajib media: kesimpulan dari dokumen Outstand dan Meta, tidak ada
  kalimat "tanpa media ditolak".
- Jenis media sekarang ditegakkan hanya untuk Reel Facebook dan Instagram (wajib tepat satu video, T-200, ADR-155 addendum B.1). Untuk Instagram aturan ini belum terbukti di dokumen Outstand (tidak eksplisit) dan belum diuji di akun nyata; Facebook eksplisit di dokumen. Jenis media untuk YouTube (harus video), TikTok, dan platform lain tetap belum ditegakkan; hanya jumlah.

---

### T-198 · Scheduling is limited to 30 days ahead (Outstand limit) (KI-105)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (code) 2026-11-03; Verification `staging` (T-189, ADR-161); T-198.4 diputuskan 2026-11-12 |
| **Domain** | publishing, draft editor, MCP |
| **Spec** | tidak ada |
| **Docs** | KI-105, ADR-154, `schedule-time-constraints.ts`, `Modal.tsx`, T-108 |
| **Terkait** | T-195, T-197 |
| **Depends** | rancangan UI dikonfirmasi King Rezi (aturan 10 `AGENTS.md`) |

Dokumen Outstand "Create a post": `scheduledAt` lebih dari 30 hari ke depan
mengembalikan HTTP 400 dan tidak ada post terbentuk. Dugaan kuat penyebab 400 di
T-195; belum terbukti sampai pesan 400 terbaca (T-195.1 di staging).

- [x] **T-198.1** `🟡 Done (code) (2026-11-03)` Batas atas jadwal di `schedule-time-constraints.ts` (sekarang +30
      hari) beserta pesan; tes unit termasuk tepat di batas.
- [x] **T-198.2** `🟡 Done (code) (2026-11-03)` Tegakkan di server untuk Draft Editor, `schedule_posts` MCP,
      dan reschedule.
- [x] **T-198.3** `🟡 Done (code) (2026-11-03)` `Modal.tsx`: Alert inline, tombol Schedule disabled, dan hari di
      luar 30 hari disabled di popover kalender. Mengikuti rancangan terkonfirmasi.
- [x] **T-198.4** `✅ Done (2026-11-12)` Putuskan nasib post `Scheduled` lama yang jadwalnya lewat 30 hari
      (nyata atau tidak ada). Cek data staging dulu; jangan diasumsikan.
      Hasil (SQL baca-saja di DB staging, 2026-11-12): 2 post `scheduled`, keduanya 2026-12-03 03:00 UTC, 0 post lewat 30 hari. Post lama tidak ada, jadi tidak ada yang perlu dimigrasi atau dibatalkan. Foto keadaan saat itu; post yang dijadwalkan sebelum batas 30 hari berlaku tidak ditemukan.
- [x] **T-198.5** `🟡 Done (code) (2026-11-03)`: review Ridwan dan QA Najwa selesai; tampilan browser lokal dicek King Rezi. Belum Verified (staging). Tes regresi, review, QA; verifikasi staging tanpa akun nyata.

---

### T-208 · Save as Draft from Queue can leave the user on Queue because a Realtime server action cancels the redirect (KI-108)

> **Tracker:** GitHub issue #348 (ADR-172). Update status there; this section is frozen until the ticket closes.

| Field | Value |
| --- | --- |
| **Status** | ✅ Closed 2026-12-30; the reason and any follow-up are in issue #348 |
| **Mode** | AFK |
| **Domain** | publishing, draft editor, realtime |
| **Spec** | tidak ada (menghalangi penutupan gelombang 0 S-005 lewat T-199.4 dan T-207.2) |
| **Docs** | KI-108, ADR-054, ADR-094 (poin 5), `useDraftEditorForm.ts` (`finishTerminalAction`), `QueueScreen.tsx` (`handlePublishingPostChange`), E2E S4 |
| **Terkait** | T-199, T-207 |
| **Depends** | tidak ada. Perbaikan perilaku tanpa perubahan tampilan, jadi tidak butuh rancangan baru (aturan 10 `AGENTS.md`: bukan perubahan screen atau komponen) |

**Ditemukan (2026-11-04)** saat verifikasi gelombang 0 S-005 di `local` (E2E `draft-editor.e2e.ts` S4). Dari `/publish/queue`, New Post lalu Save as Draft: dialog menutup tetapi URL tetap `/publish/queue`, bukan `/publish/drafts` (ADR-054). Gagal 4 kali berturut-turut setelah satu run yang lulus.

**Bukti (rekaman jaringan, tes sementara yang sudah dihapus):**

1. `saveDraftAction` selesai (POST 200). `router.push("/publish/drafts")` jalan: GET `/publish/drafts?_rsc` 200 dan chunk halaman Drafts termuat.
2. Hampir bersamaan halaman Queue mengirim server action `getQueuePostAction` dengan ID draft yang baru dibuat (dipicu event Realtime INSERT di `QueueScreen`). Navigasi tidak pernah selesai selama lebih dari 60 detik.
3. Dengan koneksi Realtime diblokir di tes (`routeWebSocket`), navigasi ke Drafts berhasil dan draft muncul. Itu membuktikan sebabnya.

**Dugaan penyebab (belum terbukti sampai mekanismenya dibaca):** server action yang berjalan saat navigasi App Router tertunda ikut mengantre di router action queue dan menggagalkan navigasi itu. Run yang lulus kebetulan karena urutan waktu. Tidak dibandingkan dengan kode sebelum T-199; Realtime di Queue tidak disentuh T-199, jadi kemungkinan sudah ada sebelumnya. Calendar juga memakai Realtime dan belum diuji.

- [~] **T-208.1** `(2026-11-04)` Sebab terbukti lewat eksperimen (Realtime diblokir: redirect berhasil; Realtime aktif: gagal), tetapi kode router Next yang menjelaskan mekanismenya tidak dibaca. `(2026-11-12, jalur A gelombang 10)` Kode router Next 16.2.10 dibaca (`apps/web/node_modules/next/dist/client/components/app-router-instance.js`, fungsi `dispatchAction`, `runAction`, `runRemainingActions`; `app-call-server.js`, `callServer`; `use-action-queue.js`, `useActionQueue`). Yang terbaca dari sumber: (1) `callServer` mengirim server action sebagai `ACTION_SERVER_ACTION` ke antrean aksi router yang sama dengan `router.push` (`ACTION_NAVIGATE`); (2) bila antrean sedang berjalan (`actionQueue.pending !== null`) dan aksi baru adalah server action, aksi itu ditaruh di ujung antrean dan baru jalan lewat `runRemainingActions` setelah aksi sebelumnya selesai (cabang `else` terakhir di `dispatchAction`); (3) arah sebaliknya, navigasi yang tiba saat server action berjalan, malah menandai server action itu `discarded` dan jalan lebih dulu; (4) `dispatchAction` dan `callServer` sama-sama memanggil `startTransition` dan `setState(deferredPromise)` pada `useState` yang sama (`useActionQueue`). Yang TIDAK terbaca: sumber hanya menjelaskan antrean, bukan mengapa navigasi yang sudah berjalan tidak pernah selesai (server action berada di belakangnya, bukan di depannya). Penjelasan yang paling cocok adalah keterkaitan transisi React (transisi server action ikut menahan commit transisi navigasi, sedangkan server action menunggu navigasi selesai), tetapi itu inferensi, bukan hasil membaca kode React, dan tidak diuji. Bahasa di komentar hook diperbarui sesuai. Bukti tambahan: `useDraftEditorForm.realtime-gate.test.tsx` (8 tes jsdom, aksi terminal nyata + hook Realtime nyata, router dimodelkan menurut antrean di atas): Save as Draft, Schedule, dan Publish Now dari layar asal yang berbeda tujuan, tidak ada server action Realtime dikirim selagi `router.push` tertunda; tidak ditahan bila cukup `refresh`; dilepas setelah 30 detik bila navigasi macet. Cek mutasi manual (kode produksi dirusak, tes harus gagal): tanpa `markTerminalNavigationPending` 7 tes baru gagal; gerbang dilewati di hook 9 tes gagal (7 baru, 2 lama); menandai juga di cabang refresh 1 gagal; batas waktu dihapus 3 gagal (1 baru: tes navigasi macet; 2 lama di tes hook Realtime dan gerbang). Tes ini membuktikan gerbang, bukan perilaku router sungguhan, jadi Schedule/Publish Now di browser tetap belum terbukti. `(2026-11-04, jalur A gelombang 4)` Ditambah tes (jsdom, tanpa browser dan tanpa Realtime sungguhan): tujuan dan penanda gerbang untuk Save as Draft, Schedule, dan Publish Now dari layar asal Queue, Calendar, dan Drafts (`useDraftEditorForm.terminal.test.tsx`, 10 tes: `router.push` hanya bila tujuan berbeda dari layar asal, `refresh` bila sama, gerbang hanya terpasang saat `push`, aksi yang ditolak server tidak memasang gerbang), dan sambungan hook bersama `usePublishingPostsRealtime` dengan gerbang nyata (`use-publishing-posts-realtime.test.tsx`, 4 tes: event langsung bila tidak ada navigasi, ditahan lalu dilepas setelah layar asal ditinggal, dibuang bila layar unmount). Karena Queue, Calendar, Drafts, dan History memakai hook yang sama, perbaikan secara struktur mencakup semuanya. Race aslinya di browser (Calendar dan Schedule/Publish Now dengan Realtime aktif) belum dibuktikan: worktree jalur A tidak punya `.env.local`, jadi aplikasi dan E2E tidak bisa dijalankan di sana. `(2026-11-05, jalur D gelombang 9)` Dibuktikan di browser dengan Realtime aktif (`local`, `next dev`, `.env.local` ditautkan; tiap tes menegaskan soket Realtime Supabase terbuka sebelum aksi, 2 soket): Save as Draft dari Calendar pindah ke Drafts dan draft muncul (S4b baru), Save as Draft dari Drafts tetap di Drafts dan draft baru muncul (S4c baru). Schedule/Publish Now tidak dijalankan (T-195 terbuka, tidak boleh menulis ke Outstand); buktinya tetap tes unit tujuan navigasi dan gerbang di atas.
- _Catatan gelombang 9 (review Ridwan):_ S4b dan S4c hanya bukti "tidak regresi"; S4c tidak punya navigasi yang bisa dibatalkan Realtime sehingga hampir tidak mendeteksi KI-108, dan S4b belum diuji gagal tanpa perbaikan.
- _Uji manual gerbang (2026-11-12, jalur B gelombang 10):_ gerbang `createPendingNavigationGate` dimatikan sementara di `use-publishing-posts-realtime.ts` (tidak di-commit, sudah dikembalikan) dan `draft-editor.e2e.ts -g S4` dijalankan 3 kali di `local` dengan Realtime aktif: run 1 dan 3 lulus (4 tes), run 2 S4 gagal (`toHaveURL` /publish/drafts, 35 dtk; S4b dan S4c terlewati). S4 gagal 1 dari 3 run tanpa gerbang (bukti lemah, bukan jaminan deteksi), tetapi hanya sebagian run (1 dari 3); S4b dan S4c tidak terbukti mendeteksi. Satu sampel kecil, bukan bukti kuat.
- [x] **T-208.2** `(2026-11-04)` Perbaiki tanpa mengubah tampilan. Kandidat, urut kesukaan: (a) ambil record tunggal Realtime lewat fetch/route handler, bukan server action, sehingga tidak masuk antrean router; (b) tunda handler Realtime selama navigasi tertunda; (c) `startTransition` di `finishTerminalAction` (paling rapuh). Event Realtime hanya membawa `{postId, eventType}` (ADR-094 poin 5), jadi menyaring berdasarkan status butuh mengubah bentuk event dan tidak dipilih bila tidak perlu. Pilihan akhir dicatat di sini.
- [x] **T-208.3** `(2026-11-04)` Tes unit untuk perilaku handler yang diubah. Regresi perilaku dibuktikan di E2E S4 (lulus berulang di `local`, minimal tiga run berturut-turut).
- [x] **T-208.4** `(2026-11-04)` `typecheck`, `lint`, dan tes hijau; review Ridwan tanpa pelanggaran keras (tiga saran, dua diperbaiki, lihat bawah). Verified (staging) ikut gelombang S-005 (ADR-153). `(2026-11-05, jalur D)` `typecheck`, `lint`, dan 2.466 tes unit hijau; Verified (staging) tetap menunggu gelombang S-005.

**Catatan implementasi (2026-11-04):** dipilih varian (b) yang diperluas di hook bersama, bukan (a). `finishTerminalAction` menandai navigasi tertunda (`markTerminalNavigationPending()`, hanya di cabang `router.push`, mencatat path layar asal); `usePublishingPostsRealtime` menahan event lewat `createPendingNavigationGate` selama path saat ini masih layar asal dan belum lewat 30 detik, lalu memprosesnya bila batas waktu lewat atau membuangnya saat layar unmount (navigasi berhasil). Berkas: `lib/navigation/pending-terminal-navigation.ts` (+ tes, 13 tes), `lib/hooks/use-publishing-posts-realtime.ts`, `useDraftEditorForm.ts`. Tidak ada perubahan tampilan, skema, atau server action.

**Review Ridwan (2026-11-04, commit f1b3fde1):** nol pelanggaran keras. Tiga saran: (1) penanda yang dibersihkan hanya saat ada event bisa menahan Realtime layar lain sampai batas waktu: diperbaiki, penanda kini berakhir begitu path bukan layar asal lagi; (2) batas 8 detik melepas event ke jalur pemicu bug saat navigasi lambat: batas dinaikkan ke 30 detik, tetap bukan jaminan bila navigasi macet lebih lama; (3) komentar hook menyebut dugaan sebagai fakta: diperbaiki jadi "diduga". Tugas gerbang yang melempar error kini ditangkap agar tugas lain tetap jalan.

**Bukti (local, `next dev`):** S4 sebelum perbaikan gagal 4 dari 4 run setelah satu run lulus; sesudah perbaikan (dan sesudah revisi review) lulus 3 dari 3 run terpisah dan dalam spec penuh `draft-editor.e2e.ts` (13 passed, S2 gagal sesuai `test.fail`). `typecheck`, `lint`, dan 2.239 tes unit hijau.

**Bukti jalur D (2026-11-05, local, `next dev`, Realtime aktif):** `bunx playwright test draft-editor.e2e.ts -g S4` (S4, S4b, S4c) lulus 3 run terpisah berturut-turut (4 passed tiap run, termasuk setup login). Hanya `local`, bukan staging.

**Not yet proven (jangan diasumsikan):**

- Schedule/Publish Now dengan Realtime aktif di browser: tidak diuji karena memanggil Outstand (T-195 terbuka); hanya tes unit. Tes S4b/S4c belum diuji gagal tanpa perbaikan, jadi kekuatan deteksinya terhadap race tidak terukur (Save as Draft dari Queue sebelum perbaikan gagal 4 dari 4, lihat atas).
- Event Realtime yang ditahan sampai 30 detik berarti layar bisa basi bila navigasi gagal; belum diuji dengan navigasi yang gagal sungguhan.
- Tes integrasi hook `usePublishingPostsRealtime` dengan gerbang sekarang ada (supabase dan fetch dipalsukan); sambungan ke Realtime sungguhan tetap hanya terbukti lewat E2E S4.
- Jalur `router.refresh()` (Schedule dari Queue ke Queue) mungkin punya balapan serupa dan tidak ditutup gerbang; tidak ada bukti, belum diuji.

- Mekanisme persis (T-208.1) dan apakah staging (build produksi) ikut terkena. Spec staging 13 tes lulus dua kali pada 2026-11-03, jadi di staging kemungkinan bergantung pada waktu.
- Apakah bug ada sebelum T-199.

---

### T-311 · Outstand never delivers webhooks to staging, so expired accounts are not flagged for reconnect (KI-109)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (docs, PR 315) and Verified (staging) 2026-11-27: webhook registered, signed test 200, a real `post.published` delivered and processed (T-311.2, T-313). Not yet seen: a real `account.token_expired` or `post.error` |
| **Mode** | HITL (T-311.1 is done by King Rezi; T-311.2 and T-311.4 are AFK after that) |
| **Domain** | publishing (Outstand webhook), workspace (connected accounts), infrastructure |
| **Spec** | none |
| **Docs** | KI-109, ADR-040, ADR-099, T-026, T-015, `apps/web/src/app/api/webhooks/outstand/route.ts`, `outstand-webhook-processor.ts` (`handleAccountTokenExpired`), `product-discovery/05-architecture/integration-layer.md` |
| **Related** | T-026 (webhook handler), T-015 (reconnect state), T-027 (JOB-07 publish outcome polling), T-196 (`outstand_webhook_events` RLS) |
| **Depends** | King Rezi access to the Outstand dashboard for the staging organization |

**Found (2026-11-27)** by King Rezi: Outstand's dashboard showed "1 social account needs reconnecting" for Instagram `@turanilkerl` (E2E Sandbox workspace), but Postific showed the account as healthy.

**Evidence (read only, nothing changed):**

1. Staging DB: `workspace_connected_accounts` row for `turanilkerl` (`outstand_account_id` `IDveX`) has `status = active`, `reconnect_required = false`.
2. Postific learns about an expired account only from the `account.token_expired` webhook. There is no polling of account health.
3. Staging DB: `outstand_webhook_events` has **0 rows ever** (also 0 on 2026-11-04 in T-196.1). The route stores every event that passes the signature check before it answers, so not one real webhook has been accepted on staging.
4. Railway staging `web`, HTTP metrics for path `/api/webhooks/outstand`: **0 requests in the last 7 days** (no 2xx, 4xx, or 5xx). Control: `/api/jobs/run` on the same service shows about 1,090 requests in 24 hours, so the path filter works.
5. No document or ticket records registering the staging webhook URL in Outstand. The T-026 tests (2026-09-07) sent hand-made requests to a local server, not real Outstand traffic.

**Root cause (strong inference):** Outstand is not configured to send webhooks to the staging URL. A wrong signing secret is ruled out as the main cause, because a wrong secret would still show 401 requests in the Railway metrics. Not yet proven: what the Outstand dashboard actually holds (the Outstand MCP server did not connect in this session).

**Confirmed (2026-11-27, Outstand dashboard, organization Insvire, Developer → Webhooks, viewed in King Rezi's Chrome):** the page says "No webhooks configured". The Create Webhook modal does have Endpoint URL and Signing Secret fields; Chrome autofill had put an email address into Endpoint URL and a saved value into Signing Secret, which is why Outstand answered "please enter valid url". Nothing was saved.

**Impact:** besides missed reconnect flags, `post.published` and `post.error` never arrive either. Publish outcomes still update through the JOB-07 polling fallback (T-027), which is why publishing looked fine.

- [x] **T-311.1** (2026-11-27, done by King Rezi) (King Rezi, Outstand dashboard) Check the webhook settings for the staging organization (sidebar Developer → Webhooks → Add Webhook; clear any browser autofill in Endpoint URL and Signing Secret first). Register `https://web-staging-60d7.up.railway.app/api/webhooks/outstand` for `post.published`, `post.error`, and `account.token_expired`. King Rezi said on 2026-11-27 that `OUTSTAND_WEBHOOK_SECRET` was never set. Outstand does not generate the secret: per https://www.outstand.so/docs/webhooks the optional "Signing Secret" field is filled in by the user. Generate one random value, put the same value in the Outstand form and in `OUTSTAND_WEBHOOK_SECRET` on Railway staging `web`. Do T-311.5 first, or every signed webhook is rejected.
- [x] **T-311.5** (2026-11-27, branch `fix/outstand-webhook-signature-prefix`, not committed yet) (code, AFK) Accept Outstand's signature format. Outstand docs (https://www.outstand.so/docs/webhooks, read 2026-11-27): header `X-Outstand-Signature: sha256=<hex>`, HMAC-SHA256 of the raw body. `verify-webhook-signature.ts` compares the whole header to the bare hex and has no `sha256=` handling, so every real signed webhook would get 401. Strip the `sha256=` prefix (keep accepting bare hex), add unit tests for both forms, and keep the timing-safe comparison. Done: `verify-webhook-signature.ts` trims the header, strips a case-insensitive `sha256=` prefix, and compares lowercase hex with `timingSafeEqual`. 4 new unit tests (prefixed, mixed case with whitespace, prefixed with wrong secret, empty `sha256=`); 9/9 verifier tests and 7/7 route tests green, `typecheck` and `lint` clean. Mutation check: with the prefix strip removed, the 2 positive prefixed tests fail. Not yet proven: a real signed request from Outstand (T-311.2).
- _Progress (2026-11-27):_ King Rezi created "Staging Postific Webhook" in Outstand (enabled; events `post.published`, `post.error`, `account.token_expired`, plus `comment.received`, which Postific stores as `ignored_unknown_event`; see the note below). Fix PR 310 deployed to staging (deploy `6ed2989f`, Success 04:31 UTC). A dashboard "Send test" at 06:28:52 UTC reached `/api/webhooks/outstand` (UA `Outstand-Webhooks/1.0`) and got 401: the new `OUTSTAND_WEBHOOK_SECRET` is still a **staged, undeployed** change in Railway staging (patch `2366538a`), so the live service still runs the old value. Next: deploy the staged change, then Send test again and expect 200 plus one `test` row in `outstand_webhook_events`.
- _Note on `comment.received`:_ comment events are stored in full (`raw_body`) in `outstand_webhook_events`, which has RLS disabled and is readable with the public key on staging (KI-106 / T-196). Comment text from real audiences will land there until T-196 is fixed or the event is unticked. Using comment events needs a new ADR (ADR-040 / IL-D09).
- [x] **T-311.2** (2026-11-27, done for `post.*`; `account.token_expired` still unseen: signed delivery proven. After the staged `OUTSTAND_WEBHOOK_SECRET` was deployed (deploy `0d12ac23`, Success 06:30 UTC), "Send test" returned `Test successful! Status: 200` and one row `event_type = test`, `status = processed` appeared in `outstand_webhook_events` at 06:31:54 UTC. First real (non-test) delivery: a `comment.received` at 07:27:15 UTC got 200 and was stored as processed (ignored by design). **Real `post.published` delivery proven (2026-11-27, 09:08:15 UTC):** King Rezi published an Instagram Story on `@turanilkerl` from the staging app at about 09:07 UTC; Outstand's `post.published` event (post `CqEjv`) arrived 59 seconds later and was stored with a valid signature. It was stored as `failed` ("tidak membawa post id"): the parser read `data.id` while Outstand sends `data.postId`. Fixed in T-313 (PR 314) and verified: a post published after the fix deployed was stored as `processed` (T-313.3). **Processing proven after the T-313 fix (2026-11-27, 09:23 UTC):** a new Story on `@turanilkerl` produced a real `post.published` row with `status = processed`. Not yet proven: a real `account.token_expired` or `post.error` event. Outstand does not re-send the earlier `@turanilkerl` expiry, so that account stays unflagged in Postific until it is reconnected.) Prove delivery on staging: a real event appears in `outstand_webhook_events` and a 2xx shows in the Railway metrics for the path; `@turanilkerl` becomes `reconnect_required = true` (if Outstand re-sends the expiry or it expires again) and the Owner gets a notification. Then King Rezi reconnects the account.
- [x] **T-311.3** (2026-11-27, closed as not needed by King Rezi) Add a fallback so a missed webhook cannot hide an expired account, for example reading account health from Outstand during an existing sync job. King Rezi decided not to build it: the registered webhook is trusted to flag expired accounts. No ADR, no code. Findings kept for a later revisit: Outstand has `GET /v1/social-accounts/{id}/health` (per account, returns `data.healthy` and `data.errorCode` of `unauthorized`, `forbidden`, `rate_limited`, `network_error`, or `unknown`; on a 401 it tries one token refresh and saves the new tokens), and `GET /v1/social-accounts` has only `isActive` (not documented as an expiry state). The docs do not say how often `account.token_expired` is sent or whether it repeats. Outstand's webhook delivery log for the earlier `@turanilkerl` expiry was not checked, so it is unknown whether the event was never sent or was rejected with 401 before the secret deployed (06:30 UTC).
- _Manual data fix (2026-11-27, King Rezi's request, staging DB, not through the app):_ `workspace_connected_accounts` row `344ea96c-4188-4815-8505-8fb5d886f520` (`@turanilkerl`, `outstand_account_id` `IDveX`) set to `reconnect_required = true` (`status` stays `active`) so Settings → Connected Accounts shows "Perlu Reconnect" and the Reconnect button. Reason: Outstand did not re-send the earlier expiry, so Postific never flagged it. King Rezi still has to click Reconnect and log in to Instagram again.
- [x] **T-311.4** (2026-11-27, PR 315) Write the webhook registration step into the deploy documentation so production (T-088, KI-028) is set up the same way. Done: new section "Outstand Webhook Registration (per environment)" in `product-discovery/06-engineering/deployment-infrastructure.md`, and a pointer from the `OUTSTAND_WEBHOOK_SECRET` row in `environment-management.md`.

---

### T-312 · Public roles can call eight SECURITY DEFINER functions through the Data API (KI-110)

| Field | Value |
| --- | --- |
| **Status** | ✅ Closed on staging 2026-12-30: a live check showed the public roles can no longer call these functions, and the cron and webhook paths work. Left: two browser checks (accept an invitation, live updates) in issue #351. Before the first production release, confirm the `app_runtime` role exists there |
| **Mode** | HITL (which functions the browser needs is a decision for King Rezi), then AFK |
| **Domain** | database, security |
| **Spec** | none |
| **Docs** | KI-110, ADR-099 (system-context lookups), ADR-167, Supabase lints 0028 and 0029 |
| **Related** | T-196 (KI-106), T-026 (webhook lookups) |
| **Depends** | none |

**Found (2026-11-27)** by the Supabase security advisor right after T-196: these `public` functions are `SECURITY DEFINER` and executable by `anon` and `authenticated` through `/rest/v1/rpc/<name>`, so they run with the owner's rights for anyone holding the public key:

- `analytics_list_active_connected_accounts()`
- `import_list_accounts_for_periodic_sync()`
- `webhook_find_account_owner_by_outstand_account_id(text)`
- `webhook_find_post_targets_by_outstand_post_id(text)`
- `current_user_email()`, `current_user_workspace_ids()`
- `has_accepted_invitation(uuid, text, text)`, `is_first_member_of_workspace(uuid)`

**Findings (T-312.1, 2026-11-30, read only, staging project `ndcrkzqgqukqfmekgoze`, confirmed through `get_project_url` and ADR-081).** All eight are owned by `postgres`, `SECURITY DEFINER`, `STABLE`, `search_path=public`, and `anon` plus `authenticated` hold EXECUTE (checked with `has_function_privilege`). The first four have no `PUBLIC` grant (explicit grants to `anon`, `authenticated`, `service_role`, `app_runtime`). The last four also have a `PUBLIC` grant, so revoking from `anon` alone would not remove access (`anon` still inherits it through `PUBLIC`). All eight bodies are a single `SELECT`, so none can write. `anon` result was proven by calling each inside `BEGIN; SET LOCAL ROLE anon; ...; ROLLBACK;` and returning counts only.

| Function | Callers | Used by RLS / Realtime | `anon` got (proven) | Risk |
| --- | --- | --- | --- | --- |
| `analytics_list_active_connected_accounts()` | `workspace.repository.ts` (Prisma, `app_runtime`); no `.rpc(` call in `apps/web/src` | No | 5 rows (every active account, all workspaces; direct table read as `anon` returned 0 rows) | High: bypasses RLS, leaks workspace ids and Outstand account ids |
| `import_list_accounts_for_periodic_sync()` | `workspace.repository.ts`, `import-thumbnail-reference.repository.ts` (Prisma) | No | 5 rows, same data plus `platform` | High: same |
| `webhook_find_account_owner_by_outstand_account_id(text)` | `workspace.repository.ts` (Prisma, webhook and engagement sync) | No | 1 row for a known id (workspace id, account id, owner user id, status, handle) | High: lookup by guessable id returns the owner user id |
| `webhook_find_post_targets_by_outstand_post_id(text)` | `publishing.repository.ts`, `resolve-scheduled-post-outcome-job-handler.ts`, `outstand-post-id-locks.ts` (Prisma) | No | 1 row for a known id (post id, workspace id, author id, target ids) | High: same |
| `current_user_email()` | Policies `workspace_invitations_own_by_email` (SELECT) and `workspace_invitations_accept_by_invitee` (UPDATE); a test | Yes, RLS on `workspace_invitations` | `NULL` (reads `app.current_user_id`, unset for `anon`) | Low: reads only the caller's own setting |
| `current_user_workspace_ids()` | Policies `workspace_members_workspace_isolation` (SELECT, UPDATE, DELETE variants) | Yes, indirectly Realtime: the Realtime policies on `publishing_posts` (`publishing_posts_realtime_workspace_members`) and `notifications` subquery `workspace_members`, whose SELECT policy calls this function | 0 rows | Low: scoped to the caller's own setting |
| `has_accepted_invitation(uuid, text, text)` | Policy `workspace_members_insert` (WITH CHECK); comment in `workspace.repository.ts` | Yes, RLS INSERT on `workspace_members` | `false` for an unknown tuple (not called with real data) | Medium: an existence oracle for "this user id has an accepted invitation with this role in this workspace" |
| `is_first_member_of_workspace(uuid)` | Policy `workspace_members_insert` (WITH CHECK) | Yes, same policy | `true` for an unknown workspace id | Medium: tells whether a workspace has any member |

What revoking EXECUTE would break (function privilege is checked against the invoking role, and every policy above applies to role `public`):
- Revoke from `authenticated` on `current_user_workspace_ids`: Realtime on `publishing_posts` and any `workspace_members` read through the `authenticated` role would error ("permission denied for function") instead of filtering. This is the case the ticket feared, and it is confirmed by the policy text, not yet by a live Realtime test.
- Revoke from `authenticated` (and from `PUBLIC`) on `current_user_email`, `has_accepted_invitation`, `is_first_member_of_workspace`: the invitation list, accept-invitation and first-member insert policies would fail for any session that runs as `authenticated`. Which role the app's Prisma sessions use for these policies was not traced here; `app_runtime` reaches the four helpers only through the `PUBLIC` grant, so a `PUBLIC` revoke would also hit `app_runtime` unless it is granted explicitly.
- The four system lookups have no policy callers, so revoking from `anon` and `authenticated` only needs `app_runtime` to keep EXECUTE (it holds an explicit grant already). Note migration `20260925094500_restore_webhook_lookup_privileges` exists because an earlier change dropped these privileges once; the T-312.3 migration must not repeat that.

Options to list for T-312.2 (decision for King Rezi, not taken here):
- Four system lookups: (a) `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated` and keep the `app_runtime` grant (smallest change; risk is a repeat of the 2026-09-25 privilege loss, so add a test that asserts the grants); (b) move them to a schema that PostgREST does not expose (for example a `private` schema) and update the Prisma call sites (more code, stronger against a later accidental grant).
- `current_user_workspace_ids`, `current_user_email`: (a) `REVOKE ... FROM anon` only (and from `PUBLIC` with an explicit `authenticated` and `app_runtime` grant), since `anon` gets nothing useful anyway and Realtime and RLS keep working; (b) leave them callable and accept the advisor warning with a recorded reason (low data risk).
- `has_accepted_invitation`, `is_first_member_of_workspace`: same as above for `anon`; `SECURITY INVOKER` is not an option for either, because they must read `workspace_invitations` and `workspace_members` while those tables' own policies are in the way (the reason T-093 made them definer functions).
- For any option: a Realtime check on staging (`publishing_posts`, `notifications`) and a sign-in plus accept-invitation check are required before and after (T-312.3).

**Not yet proven:** whether Realtime and the invitation flow actually fail after a revoke (not tried, this lane applies nothing); which database role the app's Prisma sessions run as when policies evaluate (so the exact `PUBLIC` revoke impact on `app_runtime` is unconfirmed); `anon` was not called with real invitation or workspace data for the two membership helpers, only with unknown ids; production was not inspected (staging only).

- [x] **T-312.1** Map each function to its callers (app via `app_runtime`, RLS policies, Realtime) and prove what `anon` gets from each, read only. Done 2026-11-30, findings above.
- [x] **T-312.2** Decision for King Rezi, 2026-11-30: the four system lookups get `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated` with an explicit `GRANT EXECUTE` to `app_runtime`; the four RLS helpers get `REVOKE EXECUTE ... FROM PUBLIC, anon`, keeping an explicit `GRANT EXECUTE` to `authenticated` and `app_runtime`. Function bodies and SECURITY mode do not change.
- [ ] **T-312.3** Migration with rollback, Realtime and sign-in checks on staging, advisor rerun. Applied to staging by hand on 2026-11-30 (King Rezi approved the exact SQL): `apps/web/prisma/migrations/20261130120000_t312_revoke_public_execute_security_definer/` (`migration.sql` plus `rollback.sql`, which restores the grants read from staging on 2026-11-30). Keep this item open until the sign-in, accept-invitation, Realtime, cron and webhook checks below pass; run them on staging soon after the PR merges, because the change is already live there.
  - Rollback order: superseded 2026-11-30. The staging deploy of PR 319 recorded the migration in `_prisma_migrations` (finished 04:28 UTC, not rolled back), so `rollback.sql` is now valid on staging and is not undone by a deploy.
  - Before the staging to `main` PR: confirm the `app_runtime` role exists on production. The migration skips the `app_runtime` grants when it is missing, so the four lookups would lose app access without any warning.

  Staging verification checklist (project `ndcrkzqgqukqfmekgoze`):
  - [x] Before (2026-11-30): `aclexplode` query on staging matched the rollback's assumptions (lookups: anon, app_runtime, authenticated, postgres, service_role; helpers: PUBLIC, anon, authenticated, postgres, service_role).
  - [x] Apply (2026-11-30, King Rezi approved the exact SQL in chat, applied to staging by hand with `execute_sql`, SQL unchanged). Result: lookups `app_runtime, postgres, service_role`; helpers `app_runtime, authenticated, postgres, service_role`; `has_function_privilege` anon false for all eight, authenticated false for the four lookups and true for the four helpers, app_runtime true for all eight. The staging deploy of PR 319 ran the same idempotent SQL again and recorded it in `_prisma_migrations`; grants re-read after the deploy are unchanged.
  - [x] `anon` rpc (2026-11-30, after the staging deploy): `POST /rest/v1/rpc/<fn>` with the publishable anon key on staging returned HTTP 401 with `permission denied` (42501) for all eight functions (four lookups and four helpers). Earlier SQL proof (`SET LOCAL ROLE anon`, rolled back) matched.
  - [~] Sign-in works (2026-11-30, after the staging deploy): an existing browser session loaded Home, Publish, Engage and Notifications with workspace data and no permission-denied entries in the Postgres logs (24 h). A fresh email-and-password sign-in was not run.
  - [ ] Accept an invitation end to end (invitation list, accept, first-member insert policy).
  - [ ] Realtime: a change on `publishing_posts` and one on `notifications` reaches a signed-in browser of a member of that workspace.
  - [ ] As `app_runtime`: webhook lookup (owner and post targets), daily import cron (`import_list_accounts_for_periodic_sync`) and analytics cron (`analytics_list_active_connected_accounts`) still return rows.
  - [x] Rerun the Supabase advisor (2026-11-30, after apply): lint 0028 no longer appears and 0029 lists only the four RLS helpers (`authenticated`), accepted with the reason in T-312.1 (own-session scope). The four lookups are cleared.
  - Not yet proven (2026-11-30): fresh password sign-in, accept invitation, Realtime delivery and the `app_runtime` paths (cron, webhook) were not run. The Realtime WebSocket logs "closed before the connection is established" on every page load; cause unknown, not tied to the grants (no permission error in the logs), and not compared with a pre-migration load; `SET ROLE app_runtime` is not allowed for the MCP role, so only `has_function_privilege` shows `app_runtime` can execute. These need a browser pass or a real cron/webhook run on staging, then T-312.3 can be ticked.
  - [ ] If any step fails, apply `rollback.sql` and record the failure here.


---

### T-313 · Real `post.published` webhooks fail to parse: Postific reads `data.id`, Outstand sends `data.postId` (KI-111)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (code, PR 314) and Verified (staging) 2026-11-27: a real `post.published` published after the deploy was stored as `processed` |
| **Mode** | AFK |
| **Domain** | publishing (Outstand webhook, ACL) |
| **Spec** | none |
| **Docs** | KI-111, T-026, T-311, `apps/web/src/lib/adapters/outstand/parse-webhook-payload.ts`, `outstand-webhook-processor.ts` |
| **Related** | T-311 (webhook registration, signed delivery proven), T-027 (JOB-07 polling fallback) |
| **Depends** | none |

**Found (2026-11-27)** during T-311.2: King Rezi published an Instagram Story on `@turanilkerl` in the E2E Sandbox workspace. A real `post.published` event reached `/api/webhooks/outstand` 59 seconds later and was stored, but `outstand_webhook_events.status = failed` with `last_error` "Event "post.published" tidak membawa post id — payload webhook tidak valid."

**Root cause:** `parse-webhook-payload.ts` was written against a guessed payload (`data.id`). The real delivery has no root `id`, and carries `data.postId`, `data.orgId`, and `data.socialAccounts[]` (each with `accountId`, `network`, `username`, `platformPostId`, `platformPostUrl`). So `outstandPostId` was always `undefined` and every real `post.published` was marked failed.

**Impact:** low. Publish outcomes still resolved through the JOB-07 polling fallback (the post showed `published`), but the webhook never sped that up. `post.error` very likely failed the same way. `account.token_expired` reads `data.accountId`, which matches the Outstand docs example, but no real delivery has been seen yet.

- [x] **T-313.1** (2026-11-27, branch `fix/outstand-webhook-post-id`) Read the post id from `data.postId`, keep `data.id` as a fallback, update the parser comment to the verified shape. Done in `parse-webhook-payload.ts`.
- [x] **T-313.2** (2026-11-27) Unit tests: the real captured payload (no root id, fingerprint used as event id) and `postId` winning over `id`. Mutation check: with the fix reverted, both new tests fail. 148/148 tests in the webhook-related files green, `typecheck` and `lint` clean.
- [x] **T-313.3** (2026-11-27, Verified on staging) After the fix is deployed to staging, King Rezi publishes another test Story or post on `@turanilkerl`; a new `post.published` row in `outstand_webhook_events` must show `status = processed`. Result: PR 314 merged 09:16 UTC, deploy `ddd8ca39` Success 09:21:19 UTC. A Story published at about 09:22 UTC produced a `post.published` row received 09:23:18 UTC, `status = processed`, `last_error` empty, `processed_at` 09:23:21 UTC. (A Story at about 09:21 UTC was received at 09:21:11 UTC, 8 seconds before the deploy finished, and still failed with the old code, as expected.) The failed row from 2026-11-27 (`744d2b15-6661-4b7c-81d9-ee7423efba47`) stays as history; it is not replayed.

---

### T-314 · Instagram and Facebook Stories never reach Postific, old or new (KI-112)

> **Tracker:** GitHub issue #360 (ADR-172). Update status there; this section is frozen until the ticket closes.

| Field | Value |
| --- | --- |
| **Status** | 🔄 In progress (T-314.1 done 2026-11-28, T-314.2 partly answered, T-314.3 probed 2026-11-30 but still open) |
| **Mode** | HITL (needs an answer from Outstand and a product decision) |
| **Domain** | publishing (import, Outstand ACL) |
| **Spec** | none |
| **Docs** | KI-112, ADR-093, ADR-135, T-310, `apps/web/src/lib/adapters/outstand/real-outstand-adapter.ts` (`importPosts`, `fetchImportJobStatus`), `import-posts-trigger.use-case.ts` |
| **Related** | T-310 (daily import timeout, Verified, Instagram imports resumed 2026-11-28), T-132 (Post/Reel/Story classification), T-309 |
| **Depends** | T-310 (satisfied) |

**Goal (King Rezi, 2026-11-27):** Postific imports Instagram and Facebook Stories, so a Story posted on the platform shows up in Postific. The question of why it does not today is only the first step.

**Found (2026-11-27)** while King Rezi compared Postific with another tool for the Cook It Real Good account: Stories are missing from Postific, and the difference in post count is these Stories. King Rezi asked why old Stories cannot be imported and why a new Instagram Story does not appear.

**Evidence (read-only, 2026-11-27, the Supabase project behind the staging MCP, workspace `d18300b6-722e-42a7-b7d1-5f35299bcb13`):**

- Imported posts by format: Instagram 80 `post` + 102 `reel` + **0 `story`**; Facebook 776 `post` + 225 `reel` + **0 `story`**. Both accounts list `story` in `supportedContentFormats`.
- (Superseded for the timeout by T-310 on 2026-11-28; see T-314.3 below.) Every Instagram `import.sync` job for this account failed with "Import masih diproses di Outstand setelah menunggu 25 detik" (38 jobs, 2026-10-22 to 2026-11-27, including one manual). The watermark `last_imported_until` is stuck at 2026-10-23. The newest Instagram post in Postific is a reel from 2026-10-22. This is the T-310 problem, not a Story problem, and it means **no new Instagram content of any kind** arrives right now. Facebook, TikTok and YouTube watermarks advance.
- The failed Instagram jobs record `outstandSkipped` values that grow over time (1, 3, 5, 7, 9, 11, 14) with `outstandImported` 0. Those numbers are read when the 25-second wait ends, while the Outstand job may still be running, so they are partial. They are not proof that Stories were skipped.
- Our import pulls a job summary, then `GET /v1/posts?social_account_id=...&created_after=...`, and keeps only `socialAccounts[]` entries with `status === "published"` and a `platformPostId` (adapter docstring). The import endpoint has no content-type field (ADR-135).
- ADR-135: an Instagram Story older than 24 hours returned `metrics_error.code: metrics_expired` from Outstand analytics. Facebook has no official Story signal in that endpoint.

**What is proven:** (1) Postific holds zero Stories for both accounts. (2) as of 2026-11-27, Instagram imports had not completed since 2026-10-22 because of the 25-second wait (fixed by T-310, see T-314.1). **What is not proven:** whether Outstand's import or `GET /v1/posts` ever returns Stories that were posted natively on the platform, and for how long after posting.

- [x] **T-314.1** (AFK) Finish the T-310 staging proof first, so an Instagram import completes and the watermark moves. Done: T-310 is Verified and Instagram imports completed again from 2026-11-28 (T-310 section in `tickets/v02-publishing-mvp.md`).
- [ ] **T-314.2** (HITL) Find out from Outstand how Postific can get Stories: do `POST /v1/social-accounts/{id}/imports` and `GET /v1/posts` return native Instagram and Facebook Stories, how long after posting, and is there another endpoint or webhook for Stories? Use the Outstand MCP when it connects, else the OpenAPI specs (`api.outstand.so/v1/social-accounts/openapi.json`, `api.outstand.so/v1/posts/openapi.json`) or Outstand support. Record the answer and its source in this ticket.
  - **Answer (date 2026-11-27) - not answered in full; the checkbox stays open.** Outstand MCP did not connect (`CONNECT_TIMEOUT`, retried once). Sources read: the two public OpenAPI specs (`https://api.outstand.so/v1/social-accounts/openapi.json`, `https://api.outstand.so/v1/posts/openapi.json`) and `https://www.outstand.so/docs/llms.txt`.
  - Proven by spec, Facebook: `POST /v1/social-accounts/{id}/imports` imports "published Page posts and Reels" and states "Stories are not imported." (social-accounts spec, import description.) So native Facebook Stories will never arrive through imports.
  - Proven by spec, Instagram: the import description has no Instagram-specific Story statement, neither "included" nor "excluded". Not answered.
  - Proven by spec, endpoints: `GET /v1/posts` only filters by `tenant_id`, `social_account_id`, `created_*`, `scheduled_*`, `limit`, `offset`. No Story or media-type filter or field is documented (posts spec). The import request body is only `since`, `until`, `limit`. The import job status has `imported`, `skipped`, `failed` and no breakdown by type (social-accounts spec).
  - Proven by spec, other surfaces: the only Story-related fields are on publishing (`publishAsStory`, for creating Stories) and in analytics (`media_product_type` enum `FEED`, `REELS`, `STORY` on `GET /v1/posts/{id}/analytics`, and an account-level "stories" metrics object). Neither lists or imports existing native Stories. Webhooks: the specs mention only `import.completed` / `import.failed`; no Story event is documented, and neither spec has a webhooks section.
  - Inferred, not proven: because Facebook explicitly excludes Stories and no Story field exists on the posts listing, Instagram imports probably skip Stories too. Treat this as a hypothesis for T-314.3.
  - Unknown: (1) whether Instagram imports return native Stories; (2) delay after posting, if so (Instagram Stories expire after 24 hours, so a daily job could miss them); (3) any other endpoint or webhook that reports native Stories.
  - Question to send to Outstand support: "Does `POST /v1/social-accounts/{id}/imports` import native Instagram Stories (media_product_type STORY), and does `GET /v1/posts` return them? If yes, how soon after posting are they available, and how can we tell a Story from a feed post? Is there any other endpoint or webhook event that reports native Instagram or Facebook Stories before they expire after 24 hours? Your docs say Facebook Stories are not imported."
- [ ] **T-314.3** (HITL, depends T-314.1) Real-data probe on the Cook It Real Good Instagram account: after a completed import, check whether Outstand's response for that window contains Story items and what `skipped` counts. Use the daily job; do not start extra manual imports (Outstand charges per import, ADR-093 cooldown applies).
  - **Probe result (2026-11-30, read-only SQL on the Supabase project behind the staging MCP, `https://ndcrkzqgqukqfmekgoze.supabase.co`; workspace `d18300b6-722e-42a7-b7d1-5f35299bcb13` Cook It Real Good found there; no Outstand call, no import started). The checkbox stays open.**
  - Instagram `import.sync` jobs since 2026-11-27: 4 (1 failed, 3 done). 2026-11-27 failed with the 25-second wait (`outstandSkipped` 14, `outstandImported` 0, partial, window since 2026-10-23). 2026-11-28 done: `outstandImported` 1, `outstandSkipped` 14, `outstandFailed` 0, `fetchedPosts` 818, `insertedCount` 818 (window since 2026-10-23, so this one caught up the backlog). 2026-11-29 done: imported 1, skipped 0, fetched 1, inserted 1. 2026-11-30 done: imported 0, skipped 0, fetched 1, inserted 1. No errors on the three done jobs.
  - Watermark `last_imported_until` for Instagram is 2026-11-30 00:01 UTC (was stuck at 2026-10-23); Facebook, TikTok and YouTube advance too.
  - Imported posts for the workspace, by format: Instagram 891 `post` + 115 `reel`; Facebook 780 `post` + 228 `reel`; **no imported `story` on either platform**. Newest imported Instagram post is a feed post from 2026-11-28 21:00 UTC. No row has `/stories/` in `platform_post_url`.
  - The only `story` row anywhere is 1 Instagram draft with `created_via = mcp` (created 2026-11-27 inside Postific, never published, no platform post id). It is a Postific draft, not an import, so it is not evidence either way.
  - Proven: after the first completed Instagram imports, still 0 imported Stories. The one-off `outstandSkipped` 14 on the 2026-11-28 job did not recur (0 on 2026-11-29 and 2026-11-30), and the job result has no breakdown by type.
  - Not yet proven: (1) whether the 14 skipped items were Stories, since the job result has no type breakdown; (2) whether the account posted any native Instagram Story inside the windows imported on 2026-11-29 and 2026-11-30, so "0 Stories" may be "none posted" or "none returned" (the daily window is one import, a small sample); (3) a Story older than 24 hours expires, so a daily job may miss it even if Outstand could return it; (4) Facebook Stories are excluded by Outstand's own spec (T-314.2). To close T-314.3: have King Rezi post a native Instagram Story on the account, then read the next daily job and the posts table the following morning (inside the 24 hours), with no manual import.
- [ ] **T-314.4** (HITL decision, ADR if the baseline changes, AGENTS rule 2) Choose the way Postific imports Stories, from T-314.2 and T-314.3:
  - If Outstand returns Stories through the import: map them to `ContentFormat.Story` (ADR-135 already reads `mediaProductType === "STORY"` for Instagram) and decide how Facebook Stories are told apart from posts.
  - If it does not: pick another source. Stories expire after 24 hours, so this likely needs capturing them while they are live (the `post.published` webhook only covers posts made through Postific, so a live poll or another Outstand source would be needed).
- [ ] **T-314.5** Split implementation tickets from the decision in T-314.4. Any screen change is checked against the Postific design artifact first (AGENTS rule 10).

Out of scope: the 25-second wait itself (T-310) and thumbnails (T-309).

**Blocked by:** T-314.2 and T-314.3 for the decision (T-310 is no longer a blocker).
