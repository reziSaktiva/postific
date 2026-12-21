# v0.3 — Analytics MVP

> Bagian dari backlog berjenjang. Antrian: [`../AVAILABLE_TICKETS.md`](../AVAILABLE_TICKETS.md). Tiket selesai tetap di file ini. Deskripsi baru: ADR-131. Nama folder: ADR-132.
>
> **Catatan historis (2026-10-23):** tiket Done di file ini mencatat kondisi saat dikerjakan. Sebutan "Fake adapter" sebagai jalur kerja sudah usang: Fake dihapus dari jalur produksi oleh ADR-119 (`OUTSTAND_API_KEY` wajib). Sebutan "Astryx" sudah digantikan shadcn/ui (ADR-097, T-102).

**Tujuan rilis:** Memberikan visibilitas terhadap performa konten.
**Baseline rilis:** `product-discovery/02-product/release-roadmap.md` → v0.3

**Titik awal:** domain `analytics/` masih stub kosong (`index.ts` + `types.ts` berisi `export {}` + `errors.ts`). Model `AnalyticsPostMetric` dan `AnalyticsWorkspaceSnapshot` **sudah ada** di schema. Route Home dan `/analyze` masih placeholder — saat ini masih di bawah dynamic segment lama `[slug]`, tapi baseline routing sudah pindah ke route group `(app)` (ADR-076); kalau **T-039** (migrasi kode, `tickets/v01-foundation.md`) belum selesai saat task rilis ini dikerjakan, bangun langsung di `(app)/analyze` — jangan menambah route baru di `[slug]/...` lama.

**Prasyarat lintas rilis:** rilis ini tidak bisa menghasilkan angka nyata sebelum T-025 (Real OutstandAdapter) + T-027 (job runner) selesai — tanpa keduanya tidak ada sumber metrik.

---

## Analytics Foundation

### T-040 · Analytics domain skeleton

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (2026-08-12) |
| **Domain** | analytics |
| **ADR** | ADR-004, ADR-017, ADR-018, ADR-031 |
| **Depends** | T-002 ✅ |
| **Read first** | `05-architecture/domain-model.md` · `05-architecture/application-layer.md` · `context/ctx-implementation.md` |

Ikuti konvensi yang sudah dipakai `workspace` + `publishing`: interface repository di `src/domains/analytics/repositories/`, implementasi Prisma di `src/lib/repositories/analytics/`.

**Implementasi T-040.1–T-040.4 (selesai, 2026-08-12):** T-040.1–T-040.4 semuanya selesai lewat Elon Backend Engineer, tidak ada yang di-skip, tidak ada gap skema Prisma. File dibuat: `apps/web/src/domains/analytics/repositories/analytics.repository.ts` (`IAnalyticsRepository`), `apps/web/src/domains/analytics/services/analytics.service.ts` (`AnalyticsService`: `getPostMetrics(postId)`, `getWorkspaceSnapshot(workspaceId, period)`), `apps/web/src/domains/analytics/services/analytics.service.test.ts` (4 test dengan fake repository), `apps/web/src/lib/repositories/analytics/analytics.repository.ts` (implementasi Prisma `analyticsRepository`), `apps/web/src/lib/repositories/analytics/index.ts` (barrel export). File diubah: `apps/web/src/domains/analytics/types.ts` (diisi `SnapshotPeriod = "weekly" | "monthly"`, sebelumnya `export {}`), `apps/web/src/domains/analytics/index.ts` (public API barrel di-extend), `packages/shared/src/ids.ts` (tambah factory `asPostMetricsId` dan `asWorkspaceSnapshotId`). Desain: `IAnalyticsRepository` sengaja hanya read path (selaras kontrak `application-layer.md`) — method tulis untuk ingestion (`syncMetrics`) sengaja tidak ditambahkan, itu scope T-041. `SnapshotPeriod` ditaruh lokal di domain analytics (bukan `packages/shared`) karena belum ada BC lain yang mengonsumsinya. Verifikasi: full test suite `apps/web/src` + `packages/shared` → 11 file, 89 test lulus (tidak ada regresi ke domain workspace/publishing), `tsc --noEmit` bersih. Detail: `COMPLETE_TASK.md`.

- [x] **T-040.1** `IAnalyticsRepository` + implementasi Prisma
- [x] **T-040.2** `AnalyticsService` + isi `types.ts` (saat ini masih `export {}`)
- [x] **T-040.3** Public API lewat `index.ts` (cross-domain hanya lewat barrel ini)
- [x] **T-040.4** Unit test service dengan repository fake

### T-041 · Metric ingestion job dari Outstand

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (2026-08-13) |
| **Domain** | analytics · integration |
| **ADR** | ADR-022, ADR-040, ADR-059, ADR-079 |
| **Depends** | T-025, T-027, T-040 |
| **Read first** | `05-architecture/background-jobs.md` · `05-architecture/integration-layer.md` |

**Implementasi T-041.1–T-041.5 (Fake/mock, selesai, 2026-08-13, ADR-079):** dikerjakan lewat Elon Backend Engineer memakai pola Fake yang sama seperti ADR-059 (Real Outstand credentials/T-025/T-027 masih belum ada — KI-003). `IOutstandAdapter` dipromosikan dari domain `publishing` ke `packages/shared/src/contracts/outstand-adapter.ts` (kontrak cross-domain, dipakai bersama oleh `publishing` dan `analytics`), `domains/publishing/adapters/outstand-adapter.ts` dipertahankan sebagai barrel re-export. Method baru `fetchPostMetrics(outstandJobId)` dan `fetchWorkspaceMetrics(outstandAccountId, period)` diimplementasikan di `FakeOutstandAdapter` (`apps/web/src/lib/adapters/outstand/fake-outstand-adapter.ts`) dengan data mock deterministik (hash FNV-1a dari id, bukan random). `AnalyticsIngestionUseCase` baru (`syncPostMetrics`, `syncWorkspaceSnapshot`) dipisah dari `AnalyticsService`, mengikuti pola Use Case terpisah ADR-059 poin 5. `IAnalyticsRepository` di-extend dengan `upsertPostMetrics`/`upsertWorkspaceSnapshot` (Prisma `upsert` asli) di atas unique constraint baru `@@unique([postId, connectedAccountId])` pada `AnalyticsPostMetric` — migration `20260813023329_add_analytics_post_metric_unique` sudah dijalankan ke DB dev Supabase — memenuhi T-041.5 (idempotensi). Frekuensi sync (T-041.3) ditetapkan kandidat harian, bukan 30 menit seperti engagement, sesuai catatan di baseline. Scope di luar T-041 ini: real Outstand API call (tetap T-025), cron/job scheduler asli Railway (tetap T-027), dan perhitungan `topPostId` (query agregat terpisah). Detail keputusan: ADR-079. Detail file & verifikasi: `COMPLETE_TASK.md`.

- [x] **T-041.1** `OutstandAdapter` method fetch metrik per post/akun
- [x] **T-041.2** Job handler ingestion → tulis `AnalyticsPostMetric`
- [x] **T-041.3** Tentukan frekuensi sync + catat alasannya (kandidat: harian; **bukan** 30 menit seperti engagement)
- [x] **T-041.4** Snapshot agregat workspace → `AnalyticsWorkspaceSnapshot`
- [x] **T-041.5** Idempotensi: ingestion ulang periode yang sama tidak menggandakan angka

---

## Dashboard & Metrics

### T-042 · Dashboard Home

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (2026-08-13) — seluruh subtask T-042.1–T-042.5 selesai, lolos QA Najwa + review arsitektur Ridwan (tidak ada temuan). Data yang ditampilkan masih dari `FakeOutstandAdapter` (ADR-059/ADR-079), bukan Outstand asli (KI-003) |
| **Domain** | analytics · UI |
| **ADR** | ADR-046 (render di root path section) |
| **Depends** | T-040, T-041 |
| **Read first** | `04-ux/key-screen-patterns.md` · `04-ux/information-architecture.md` |

Route `/[slug]` (Home) saat ini placeholder. Dashboard adalah **Must Have** MVP.

**Implementasi T-042.1 (selesai, 2026-08-12):** sesi desain Claude Design untuk `templates/home.html` — dibandingkan dulu terhadap baseline KSP-01, ditemukan 4 gap (tidak ada empty state, tidak ada visual chart/belum pernah cek komponen Chart Astryx, tidak ada selector rentang waktu, deep-link Failed tidak menyorot tujuan), dikonfirmasi scope-nya ke King Rezi, lalu diimplementasikan: blok "Referensi State Kosong" (4 state KSP-01, pola `.state-tag` side-by-side seperti `auth-forgot-password.html`), `.select` rentang waktu + `.bar-track`/`.bar-fill` (`ProgressBar`, karena Astryx dikonfirmasi tidak punya komponen Chart via `astryx docs chart`) di Analytics Snapshot, dan arrival-highlight sementara di `AppPrototype.dc.html` untuk deep-link item Failed (menyorot `.cal-card.is-failed` yang sudah ada di Calendar, tanpa mengubah `publish-calendar.html`). File yang diubah: `styles.css`, `templates/home.html`, `templates/app-prototype/AppPrototype.dc.html`, `readme.md`. Detail lengkap: `COMPLETE_TASK.md`.

- [x] **T-042.1** Sesi desain Claude Design: layar Dashboard/Home
- [x] **T-042.2** Query ringkasan periode (post terpublikasi, total engagement, akun aktif)
- [x] **T-042.3** Stat tiles + chart (cek komponen chart yang tersedia di Astryx dulu sebelum menambah dependency)
- [x] **T-042.4** Empty state saat belum ada data metrik sama sekali
- [x] **T-042.5** Selector rentang waktu

**Implementasi T-042.2–T-042.5 (selesai, 2026-08-13):** dikerjakan lewat 3 subagent sekuensial (analytics · UI, sesuai pemetaan ADR-063) — Prabowo Feature Engineer (T-042.2), Mark UI Engineer (T-042.3–T-042.5), diverifikasi Najwa QA Engineer dan Ridwan Architecture Reviewer (keduanya tidak ada temuan). **T-042.2:** type `DashboardSummary` baru di `src/domains/analytics/types.ts`; method baru `AnalyticsService.getDashboardSummary(workspaceId, period)` (return `{ totalPosts, totalEngagements, avgEngagementRate, activeAccounts }` atau `null` kalau belum ada snapshot, untuk empty state); interface lokal `ActiveAccountsPort` (tidak di-export lewat barrel, pola sama seperti `ScheduledCountsPort` — lihat ADR-078) untuk cross-domain ke workspace; method baru `WorkspaceService.countActiveConnectedAccounts(workspaceId)`; Server Action baru `getDashboardSummaryAction(period)` di `src/app/(app)/dashboard-actions.ts` sebagai composition root (instansiasi `AnalyticsService` + `WorkspaceService` dari barrel publik masing-masing domain). Test baru di `analytics.service.test.ts` dan `workspace.service.test.ts`. **T-042.3–T-042.5:** route `src/app/(app)/page.tsx` diganti dari `ScaffoldPlaceholder` jadi Server Component yang panggil `getDashboardSummaryAction("weekly")` dan render `<DashboardHome>` (baru, `src/app/(app)/components/DashboardHome.tsx`, Client Component pakai `useTransition` untuk re-fetch saat selector diganti). Komponen Astryx dipakai (diverifikasi via `astryx component <Name> --dense`): `Selector` (rentang waktu weekly/monthly), `Card`/`Grid`/`HStack`/`VStack`/`Section`/`Heading`/`Text` (stat tiles), `ProgressBar` (representasi `avgEngagementRate` — dikonfirmasi ulang Astryx tidak punya komponen Chart lewat `astryx docs chart`, jadi tidak menambah dependency chart baru), `EmptyState` (pola sama seperti `DraftsList.tsx`/`ConnectedAccountsList.tsx`). **QA:** `bun run typecheck`, `bun run lint`, `bun run test` (root) semua hijau, 103/103 test lulus; verifikasi visual dengan seed data dummy sementara (sudah di-cleanup, 0 sisa row) untuk workspace Insvire — stat tiles & ProgressBar tampil benar untuk period weekly & monthly, dark mode aman, tidak ada regresi di sidebar channel count / halaman Publish. **Review arsitektur:** tidak ada temuan — entry point bersih dari business logic, domain tidak import Prisma/Supabase langsung, cross-domain analytics→workspace lewat port/adapter pattern konsisten dengan `ScheduledCountsPort`, `DashboardSummary` tepat di domain types (bukan `packages/shared`), UI 100% komponen Astryx tanpa hardcode style. Menutup T-042 (✅ Done). Detail lengkap: `COMPLETE_TASK.md`.

### T-043 · Post performance metrics

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (2026-09-18) |
| **Domain** | analytics · UI |
| **ADR** | — |
| **Depends** | T-041, T-034 (riwayat post) |
| **Read first** | `04-ux/key-screen-patterns.md` |
| **Terkait** | KI-064 (gap dokumentasi `application-layer.md` § Peta Dependency Antar Domain, ditemukan review Ridwan putaran 2) |

- [x] **T-043.1** Query metrik per post + per target akun
- [x] **T-043.2** UI `/analyze` — tabel performa post, sortable
- [x] **T-043.3** Tampilkan metrik di halaman detail post (T-034.3)
- [x] **T-043.4** Tandai metrik yang belum tersedia dari platform (bukan nol, tapi "belum ada data")

**Design-prep T-043 (Claude Design, 2026-09-18, belum implementasi kode — status subtask T-043.1–T-043.4 TETAP `⏳ Not Started`):** sesuai gate rule 17 AGENTS.md, dicek dulu ke Claude Design apakah rancangan `/analyze` sudah ada. Rancangan dasar SUDAH ada (`templates/analyze-dashboard.html`, KSP-07 — Analyze → Dashboard), tapi ditemukan gap: section "Post Performance" masih pakai markup era Astryx lama (`.post-perf-row`), belum di-resync ke shadcn/ui seperti Drafts/Workspaces/Connected Accounts/Members yang sudah dikunci T-103.1 (2026-09-10). Selain itu ambigu terhadap literal T-043.2 ("tabel performa post, sortable") — dua pola shadcn sama-sama valid (`Table` vs `Item`/`ItemGroup`) dan Claude Design belum mengunci pola konkretnya. King Rezi ditanya via `AskUserQuestion`, jawaban: (1) Post Performance pakai pola **`Table`** dengan kolom sortable, (2) resync sekaligus **seluruh halaman** `analyze-dashboard.html` (Account Overview, summary cards, Engagement Summary, Post Performance), bukan cuma Post Performance. Dikerjakan langsung di sesi utama (delegasi ke Neymar Product Designer gagal — `DesignSync` tidak termuat di sesi subagent, keterbatasan teknis tercatat di `.claude/agents/README.md`; King Rezi memberi izin eksplisit). Hasil: section Post Performance diganti jadi `<table class="table">` dengan `TableHeader` + tombol sort per kolom (`.th-sort`/`.sort-icon`, `aria-sort`, default Reach descending), 4 kolom (Post, Akun, Reach, Eng. Rate) memetakan hanya ke field nyata `AnalyticsPostMetric` (Prisma) — tidak ada field karangan. Account Overview, summary cards, dan Engagement Summary dikunci apa adanya (sudah valid `Card`+`Progress` dari resync token KI-047 sebelumnya). Komentar inline "SYNCED (T-043 design prep, 2026-09-18)" ditambahkan di file untuk mendokumentasikan keputusan. `readme.md` tabel Components diupdate: baris `.table` mencantumkan `analyze-dashboard.html` sebagai SYNCED dengan catatan pola Table+sort ini berbeda dari pola Members/Drafts, dan ditandai sebagai **rujukan target** untuk implementasi `apps/web` (bukan sync dari kode nyata, karena T-043 belum diimplementasikan). Menutup ambiguitas pola sebelum implementasi kode T-043 dimulai. Tidak ada perubahan kode di `apps/web`. Detail lengkap: `COMPLETE_TASK.md`.

**Implementasi T-043.1–T-043.4 (selesai, 2026-09-18):** dikerjakan sekuensial — **T-043.1** (Prabowo Feature Engineer): query performa post per akun, awalnya dibangun sebagai `AnalyticsService.getPostPerformance` dengan port baru `PublishingHistoryPort` (arah analytics→publishing). **T-043.2** (Mark UI Engineer): UI Table sortable di `/analyze` (`apps/web/src/app/(app)/analyze/page.tsx` + `components/AnalyzeDashboard.tsx`), 4 kolom Post/Akun/Reach/Eng. Rate, semua sortable, mengikuti pola `Table` yang sudah dikunci di Claude Design sesi design-prep di atas (2026-09-18). **T-043.4** (gap ditemukan Mark, diperbaiki Prabowo): kriteria "belum ada data" — `getPostPerformance` awalnya skip post tanpa metrik sama sekali, diperbaiki supaya post tetap disertakan dengan `reach`/`engagementRate` bernilai nullable (bukan 0). **T-043.3** (Prabowo + Mark): metrik ditampilkan di halaman detail post History (`HistoryDetail.tsx`), reuse `PostMetricsPort` yang sudah ada dari Calendar (T-033.1); komponen `MetricTile` diekstrak jadi shared (`apps/web/src/app/(app)/components/post-metric-tile.tsx`), dipakai bersama Calendar Popover dan History Detail.

**Review arsitektur Ridwan Architecture Reviewer — 2 putaran:** putaran 1 menemukan 2 temuan. **Kritis**: `PublishingHistoryPort` (arah analytics→publishing) menciptakan circular dependency dengan `PostMetricsPort` (arah publishing→analytics) yang sudah ada sejak T-033.1 — melanggar aturan "tidak ada circular dependency antar BC" di `application-layer.md`. **Moderate**: field `metrics` sempat ditaruh langsung di `HistoryItemRecord` (level repository interface), seharusnya di interface turunan level service (pola `CalendarPostItem`). King Rezi diberi `AskUserQuestion` dan memilih **refactor** (bukan mencatat ADR baru yang menerima circular dependency). Prabowo Feature Engineer memperbaiki: `getPostPerformance` dipindah dari `AnalyticsService` ke `PublishingService` (reuse `PostMetricsPort` yang sudah ada, dependency jadi satu arah `publishing→analytics`); `PostPerformanceRow` dipindah ke `publishing.service.ts`; `HistoryItemRecord.metrics` dihapus, diganti `HistoryDetailItem extends HistoryItemRecord` (pola sama seperti `CalendarPostItem`) di `publishing.service.ts`; rentang tanggal `period` dihitung independen (`post-performance-period-range.ts`, weekly = 7 hari / monthly = 30 hari), tidak lagi bergantung `AnalyticsWorkspaceSnapshot`. Putaran 2: kedua temuan **TERTUTUP**, 0 temuan blocking baru — 2 catatan non-blocking masih terbuka: (a) `application-layer.md` § Peta Dependency Antar Domain ternyata **belum pernah** mencantumkan panah `publishing→analytics` sejak T-033.1 (gap dokumentasi lama, bukan diperkenalkan sesi ini, baru ketahuan sekarang lewat review ini) — dicatat **KI-064**, perlu ditambal terpisah; (b) `post-performance-period-range.ts` awalnya kurang test coverage untuk kasus "monthly"/edge case, ditutup Najwa lewat test baru (lihat di bawah).

**QA Najwa QA Engineer:** 0 temuan blocking. Golden path PASS semua (Table sortable, empty state "Belum ada data" di Table dan History Detail, regresi Calendar Popover setelah ekstraksi `post-metric-tile.tsx` PASS, dark/light mode aman). Menambah test baru `post-performance-period-range.test.ts` (8 test) menutup catatan (b) di atas. **Satu hal tidak bisa diverifikasi visual browser**: metrik tersembunyi di History Detail untuk post `Failed` (tidak ada post `Failed` di data dev saat verifikasi) — tervalidasi lewat unit test eksplisit saja, dianggap aman secara desain tapi belum ada bukti visual browser nyata. Verifikasi akhir keseluruhan task: `typecheck`/`lint` bersih, `bun run test` **411 pass/5 skip** (42 file). Detail lengkap: `COMPLETE_TASK.md`.

### T-046 · Account Overview

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (2026-09-18) |
| **Domain** | analytics · UI |
| **ADR** | — |
| **Depends** | T-041, T-043 (reuse pola halaman `/analyze` yang sudah ada) |
| **Read first** | `04-ux/key-screen-patterns.md` · `templates/analyze-dashboard.html` (Claude Design, section "Account Overview") |

Ringkasan performa per akun/platform di `/analyze` — jumlah post + total reach per akun, direpresentasikan sebagai bar (pola `.bar-track`/`.bar-fill` → shadcn `Progress`, SUDAH dikunci di design-prep T-043 sebagai pola valid, lihat komentar "SYNCED" di `analyze-dashboard.html`, tidak perlu sesi desain ulang — cukup ambil struktur yang sudah ada).

- [x] **T-046.1** Query agregasi jumlah post + total reach per akun/platform untuk period tertentu (weekly/monthly, konsisten `SnapshotPeriod` yang sudah ada)
- [x] **T-046.2** UI bar performa per akun di `/analyze` (reuse `Progress`, pola sama `analyze-dashboard.html`)
- [x] **T-046.3** Empty state kalau belum ada data (konsisten pola T-043.4/T-042.4 — "Belum ada data", bukan 0)

**Implementasi T-046.1 (selesai, 2026-09-18):** dikerjakan Prabowo Feature Engineer — method baru `PublishingService.getAccountOverview(workspaceId, period, userId)` di `apps/web/src/domains/publishing/services/publishing.service.ts`, ditaruh di domain `publishing` (bukan `analytics`) untuk reuse `getPostPerformance` (T-043) dan menghindari circular dependency (pola sama seperti temuan review putaran 1 T-043). Port baru `ConnectedAccountsPort` (arah `publishing→workspace`, sudah legal di `application-layer.md` baris 316). Server Action baru `getAccountOverviewAction(period)` di `apps/web/src/app/(app)/analyze/analyze-actions.ts`. Kriteria "belum ada data" (T-046.3) diselesaikan di level query: akun tanpa post → `totalPosts: 0, totalReach: null`; akun dengan post tapi metrik belum ter-ingest → `totalReach: null` juga (dibedakan dari 0 reach yang sah). 4 test baru di `publishing.service.test.ts` (describe `getAccountOverview`).

**Implementasi T-046.2/T-046.3 (selesai, 2026-09-18):** dikerjakan Mark UI Engineer lewat 2 sesi. Section "Account Overview" ditambahkan ke `apps/web/src/app/(app)/analyze/components/AnalyzeDashboard.tsx`. Sesi 1 awalnya dibuat sebagai `Card` full-width sendiri (deviasi dari mockup, karena Post Performance sudah full-width sejak T-043) — King Rezi ditanya via `AskUserQuestion`, jawaban: "sesuaikan dengan Claude Design". Sesi 2 (reflow): `DesignSync get_file` ulang pada `templates/analyze-dashboard.html` menemukan struktur sebenarnya — `.dash-cols` grid `1.6fr 1fr`: kartu kiri = SATU `card.card-pad` berisi Account Overview + Post Performance BERSAMA (bukan dua Card terpisah), kartu kanan = Engagement Summary (T-044, belum dikerjakan). Direflow supaya Account Overview + Post Performance berbagi satu `Card`/`CardContent`. Kolom kanan grid sengaja dirender full-width sementara (bukan grid 2 kolom dengan placeholder) sampai T-044 dikerjakan — King Rezi konfirmasi via `AskUserQuestion` ("Full-width sementara (Recommended)"). Progress bar: `(row.totalReach / maxReach) * 100`, `totalReach === null` → teks "Belum ada data" (bukan bar 0%).

**Review Ridwan Architecture Reviewer:** 0 temuan. Verifikasi: entry point bersih, domain tidak import Prisma/Supabase langsung, `ConnectedAccountsPort` (publishing→workspace) sudah legal di `application-layer.md` baris 316, tidak ada circular dependency baru, kriteria null vs 0 konsisten di seluruh layer, tidak ada gap dokumentasi baru (KI-064 yang sudah ada tetap untuk `publishing→analytics`, tidak bertambah untuk `publishing→workspace` karena arah itu memang sudah lama terdokumentasi).

**QA Najwa QA Engineer:** 0 temuan blocking. Golden path PASS semua (satu Card yang sama, progress bar proporsional, selector period refetch paralel kedua section, edge case akun-tanpa-post vs akun-dengan-post-tanpa-metrik dibedakan benar, regresi Post Performance/Calendar Popover/History Detail PASS, dark/light mode aman). Gate T-103.3 (DesignSync vs kode): **match**. Satu catatan non-blocking (bukan bug): sort kolom "Akun" di Post Performance pakai `localeCompare()` bawaan JS, "Insvire Demo" muncul sebelum "@fake.ig.4806" karena urutan simbol "@" — tidak diperbaiki karena tidak diminta. Verifikasi akhir: `typecheck`/`lint` bersih, `bun run test` **415 pass/5 skip** (42 file, naik dari 411).

### T-047 · Summary row (/analyze)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (2026-09-18) |
| **Domain** | analytics · UI |
| **ADR** | — |
| **Depends** | T-041, kemungkinan reuse logic mirip `AnalyticsService.getDashboardSummary` (T-042.2) tapi scoped halaman `/analyze` — perlu diputuskan saat implementasi apakah reuse persis atau query terpisah |
| **Read first** | `templates/analyze-dashboard.html` (Claude Design, section summary-row) · `apps/web/src/app/(app)/components/DashboardHome.tsx` (pola `StatTile` Card yang sudah ada di Home, T-042.3) |

3 stat card di bagian atas `/analyze` — Total Posts, Total Reach, Engagement Rate untuk period yang dipilih.

- [x] **T-047.1** Tentukan sumber data: reuse `AnalyticsService.getDashboardSummary`-style query atau bikin query terpisah scoped `/analyze` — catat keputusannya sebagai bagian implementasi (bukan pra-keputusan di sini)
- [x] **T-047.2** UI 3 stat card di `/analyze` (reuse pola `StatTile` dari `DashboardHome.tsx`, T-042.3)
- [x] **T-047.3** Empty state konsisten pola T-042.4/T-043.4

**Implementasi T-047.1 (selesai, 2026-09-18):** dikerjakan Prabowo Feature Engineer — sumber data diputuskan reuse `PublishingService.getPostPerformance` (T-043), **BUKAN** `AnalyticsService.getDashboardSummary`, untuk menghindari circular dependency `analytics↔publishing` (pola sama solusi refactor T-043 putaran 1). Method baru `PublishingService.getAnalyzeSummary(workspaceId, period, userId)` + tipe `AnalyzeSummary` (`totalPosts`, `totalReach: number|null`, `avgEngagementRate: number|null`) di `apps/web/src/domains/publishing/services/publishing.service.ts`. `totalPosts` dihitung FLAT per baris post×target-akun (bukan distinct post count) — diverifikasi cocok persis dengan mock Claude Design ("Total Posts: 12" = penjumlahan `AccountOverviewRow.totalPosts` di section yang sama). Server Action baru `getAnalyzeSummaryAction` di `apps/web/src/app/(app)/analyze/analyze-actions.ts`, wiring `page.tsx`. 3 test baru di `publishing.service.test.ts`.

**Implementasi T-047.2/T-047.3 (selesai, 2026-09-18):** dikerjakan Mark UI Engineer — 3 `StatTile` di bagian atas `/analyze`, di atas section Account Overview+Post Performance. Komponen `StatTile` diekstrak jadi shared component baru `apps/web/src/app/(app)/components/stat-tile.tsx`, dipakai ulang juga di `DashboardHome.tsx` (sebelumnya punya definisi lokal duplikat — pure extraction, tidak ada perubahan behavior Dashboard Home). Empty state per-field (T-047.3): `totalPosts` selalu tampil angka (termasuk "0"), `totalReach`/`avgEngagementRate` masing-masing independen render "Belum ada data" saat `null` — pola sama T-043.4, bukan empty state penuh 1 section (3 card selalu tampil). Desain sudah dicek ke Claude Design SEBELUM implementasi (rule 17 AGENTS.md) — section `.summary-row` di `templates/analyze-dashboard.html` sudah "SYNCED" (locked ke shadcn `Card`+`CardContent`+`Text`, pola sama persis `StatTile` T-042.3 yang sudah ada), jadi tidak ada gate ambiguitas/`AskUserQuestion` yang perlu dipicu.

**Review Ridwan Architecture Reviewer:** 0 temuan — entry point bersih, domain logic tidak import Prisma/Supabase, keputusan tidak pakai `ConnectedAccountsPort` di `getAnalyzeSummary` masuk akal, tidak ada circular dependency baru, `AnalyzeSummary` di `publishing.service.ts` konsisten precedent `PostPerformanceRow`/`AccountOverviewRow`, `stat-tile.tsx` murni presentasional, formula konsisten dengan `getAccountOverview`.

**QA Najwa QA Engineer:** 0 bug. `typecheck`/`lint` bersih, `vitest` **418 pass/5 skip** (naik dari 415, 3 test baru `getAnalyzeSummary`). Gate T-103.3 (verifikasi struktur vs Claude Design) PASS — cocok 1:1, tidak ada deviasi. Browser end-to-end: golden path PASS (Total Posts cocok dengan penjumlahan Account Overview), ganti period PASS (3 action ter-refetch bersamaan, guard out-of-order bekerja), null-safety PASS ("Belum ada data" bukan 0/NaN/crash), regresi Account Overview+Post Performance PASS (sort masih jalan, empty state masing-masing tidak berubah). Catatan non-blocking (bukan Known Issue): 2 skenario (period tanpa post sama sekali, campuran sebagian metrik ter-ingest) tidak bisa diverifikasi visual di browser karena data dev saat ini tidak punya kombinasi itu — sudah tercover unit test deterministik sebagai gantinya, bukan blocker.

### T-044 · Engagement summary

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (2026-09-21) |
| **Domain** | publishing · UI (drift dari `analytics` semula — lihat catatan Update di bawah) |
| **ADR** | — (ADR-018 di task doc asli tidak dipakai — lihat catatan Update di bawah) |
| **Depends** | T-041 (tidak lagi terikat v0.4 — lihat catatan Update di bawah) |
| **Read first** | `05-architecture/application-layer.md` |

Ringkasan engagement adalah **Must Have** MVP. ~~Ambil data lintas domain lewat public API domain `engagement` — **bukan** query tabel engagement langsung dari analytics.~~ **Deskripsi asli di atas TIDAK lagi berlaku sejak scope-narrowing 2026-09-21 — lihat catatan Update di bawah untuk apa yang benar-benar dibangun.**

- [x] **T-044.1** ~~Sepakati kontrak: analytics memanggil `engagement` public API, atau engagement mengirim agregat ke analytics~~ → **Update 2026-09-21:** kontrak yang benar-benar dipakai adalah `PublishingService.getEngagementSummary(workspaceId, period, userId)`, reuse `getPostPerformance` (T-043) yang sudah ada — **bukan** panggilan ke public API domain `engagement` manapun (domain itu masih stub kosong, baru dibangun v0.4).
- [x] **T-044.2** ~~Implementasi agregasi (komentar masuk, komentar dibalas, rasio respons)~~ → **Update 2026-09-21:** agregasi yang diimplementasikan adalah `totalComments`/`totalLikes` (dijumlahkan null-safe dari field `comments`/`likes` di `AnalyticsPostMetric`, sudah ada sejak T-041) — bukan komentar masuk/dibalas/rasio respons.
- [x] **T-044.3** Tampilkan di Dashboard (T-042) → **Update 2026-09-21:** ditampilkan sebagai card "Engagement Summary" di `/analyze` (bukan Dashboard Home T-042) — kolom kanan grid `.dash-cols` (`lg:grid-cols-[1.6fr_1fr]`) yang sebelumnya sengaja dirender full-width menunggu T-044 (lihat T-046).

**Update 2026-09-21 — Scope dipersempit via `AskUserQuestion`, implementasi selesai:** dicek dulu ke Claude Design (rule 17 AGENTS.md) sebelum implementasi — `templates/analyze-dashboard.html` section "Engagement Summary" **TIDAK** ditandai "SYNCED" (masih sketsa awal, bukan locked pattern), tapi markup-nya hanya mengunci **2 angka sederhana**: "Komentar" dan "Likes" — jauh lebih sempit dari deskripsi task doc asli di atas (komentar masuk/dibalas/rasio respons via domain `engagement`, field **Domain: analytics**, **ADR: ADR-018**). King Rezi ditanya via `AskUserQuestion` dan memilih ikuti Claude Design apa adanya, bukan versi kompleks task doc asli.

**Konsekuensi keputusan (dicatat eksplisit karena field task ini drift dari deskripsi asli):**

- **Domain berubah dari `analytics` ke `publishing`**: method baru `PublishingService.getEngagementSummary(workspaceId, period, userId)` di `apps/web/src/domains/publishing/services/publishing.service.ts` (bukan `AnalyticsService`) — pola identik `getAnalyzeSummary` (T-047)/`getAccountOverview` (T-046): reuse `getPostPerformance` untuk menghindari circular dependency `analytics↔publishing` (pola sama solusi refactor T-043 putaran 1). **Tidak ada query Prisma baru.**
- **ADR-018 (cross-domain lewat public API `engagement`) TIDAK dipakai** — **tidak ada** cross-domain edge baru ke domain `engagement` sama sekali (dikonfirmasi Ridwan: 0 kemunculan import `domains/engagement` di file yang berubah). Domain `engagement` tetap stub kosong, baru dibangun v0.4.
- **Tidak lagi terikat v0.4**: karena tidak butuh domain `engagement`, T-044 tidak perlu menunggu comment sync nyata (v0.4, Engagement MVP) — bisa selesai sekarang.
- Tipe baru `EngagementSummary { totalComments: number | null; totalLikes: number | null }`, data dari field `likes`/`comments` yang sudah ada di `AnalyticsPostMetric` (Prisma) sejak T-041.
- Server Action baru `getEngagementSummaryAction` di `apps/web/src/app/(app)/analyze/analyze-actions.ts` — composition root sama persis `getAnalyzeSummaryAction`.
- UI (Mark UI Engineer): card baru "Engagement Summary" di kolom kanan grid `.dash-cols` (`lg:grid-cols-[1.6fr_1fr]`, akhirnya diaktifkan — sebelumnya sengaja full-width menunggu T-044, lihat komentar REFLOW di kepala `AnalyzeDashboard.tsx`). 2 baris (Komentar, Likes) via `EngagementSummaryRow`, pola row sama `AccountOverviewRowItem` (`flex justify-between`, border-bottom). Null-safety sama persis pola T-043.4/T-046.3/T-047.3: masing-masing field independen render "Belum ada data" saat `null` (bukan 0); card tetap tampil (2 baris "Belum ada data") kalau kedua field `null`.

**Rangkaian kerja:** Prabowo Feature Engineer (`getEngagementSummary` + `EngagementSummary` + Server Action, 4 unit test baru di `publishing.service.test.ts`) → Mark UI Engineer (UI card + reflow grid `.dash-cols`) → Ridwan Architecture Reviewer (0 temuan — 0 import `domains/engagement`, tidak ada query Prisma baru, tidak ada circular dependency baru, null-safety konsisten pola T-043.4/T-046/T-047) → Najwa QA Engineer (PASS penuh — golden path, empty state "Belum ada data", ganti period 4 action paralel tanpa race condition, regresi Account Overview/Post Performance PASS, responsive mobile 375px PASS, dark/light mode PASS; gate T-103.3 PASS, dicek 2x independen karena `DesignSync` tidak termuat di sesi Najwa).

**Verifikasi akhir:** `bun run typecheck` bersih, `bun run lint` bersih, `bun run test` **422 pass/5 skip** (naik dari 415/5, +7 test case baru). **1 catatan non-blocking dari Najwa** (bukan bug): setelah grid 2 kolom diaktifkan, tabel Post Performance di kartu kiri (sekarang `1.6fr`, sebelumnya full-width) butuh scroll horizontal di lebar browser standar untuk melihat kolom Reach/Eng. Rate — `Table` shadcn sudah handle via `overflow-x-auto` bawaan, bukan defect, tapi dicatat sebagai efek samping visual dari lock proporsi grid `.dash-cols` di desain. Detail lengkap: `COMPLETE_TASK.md`.

---

## Reports

### T-045 · Comparative reports

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (2026-09-21) |
| **Domain** | analytics · UI |
| **ADR** | — |
| **Depends** | T-042, T-043 |
| **Read first** | `02-product/feature-priority.md` |

Berstatus **Should Have** di `feature-priority.md` — boleh ditunda tanpa memblokir rilis. `Custom Reports` dan `AI Insights` berstatus Could Have, **tidak** masuk backlog rilis ini.

- [x] **T-045.1** Perbandingan antar periode (bulan ini vs bulan lalu)
- [x] **T-045.2** Perbandingan antar akun/platform
- [x] **T-045.3** Export (format menunggu keputusan — CSV kandidat paling murah)

**Design-prep T-045 (Claude Design, 2026-09-21, belum implementasi kode — status subtask T-045.1–T-045.3 TETAP `⏳ Not Started`):** King Rezi minta dikerjakan langsung oleh main agent (bukan Neymar Product Designer) untuk task ini. Sesuai gate rule 17 AGENTS.md, dicek dulu ke Claude Design apakah rancangan Comparative Reports sudah ada — **belum ada sama sekali** (tidak ada file `templates/` terkait "Reports"/"Comparative", dan `templates/analyze-dashboard.html` yang ada cuma berisi Overview/Summary/Account Overview/Post Performance/Engagement Summary dari T-043/T-044/T-046/T-047). Dua fork keputusan ditanyakan via `AskUserQuestion` sebelum menulis markup: (1) **IA placement** — King Rezi memilih **tab baru "Reports" di halaman Analyze yang sama** (bukan route/halaman terpisah, bukan section scroll-down tanpa tab); nav sidebar tetap satu item "Analyze". (2) **Pola switch tab** — dua pola shadcn sama-sama valid dan belum dikunci (`Tabs`+`TabsList`+`TabsTrigger`+`TabsContent` asli vs reuse `.seg`/ToggleGroup) — King Rezi memilih **`Tabs` asli** karena ini switch antar panel konten penuh, bukan filter/view-mode toggle. Ini jadi pemakaian pertama `TabsContent` (client-side, state lokal) di project — `.tabbar`/`.tab` yang sudah ada sebelumnya cuma dipakai untuk tabbar navigasi RUTE (Publish: Calendar/Queue/Drafts/History, `PublishTabbar.tsx`, tanpa `TabsContent`); baris Components table `readme.md` untuk `.tabbar` ditambahkan (gap lama, belum pernah didokumentasikan sebelumnya).

Hasil: Overview tab = konten existing `analyze-dashboard.html`, TIDAK diubah sama sekali. Reports tab (baru) berisi "Perbandingan Periode" (T-045.1, 3 angka Summary row dibandingkan ke periode setara sebelumnya) dan "Perbandingan Akun/Platform" (T-045.2, reuse angka Reach per akun dari Account Overview) — delta pakai `.chip.chip-active`/`.chip.chip-failed` yang sudah ada, tanpa token warna baru. Tombol "Export CSV" (T-045.3) sengaja cuma satu format tanpa dropdown — task doc T-045.3 sendiri menulis "format menunggu keputusan, CSV kandidat paling murah", jadi ini asumsi minimal, bukan keputusan format final. Semua angka di tab Reports dijaga konsisten dengan angka yang sudah dikunci di Overview (12 Total Posts, 4.320 Total Reach, 6,5% Eng. Rate, Instagram 2.100/X 1.400/Facebook 820 Reach); angka "bulan lalu" murni mock pembanding. Diverifikasi visual lewat local static preview (light + dark mode, klik switch tab) sebelum push — screenshot menunjukkan tab berfungsi, angka konsisten, delta chip hijau/merah benar. `readme.md` diupdate: baris baru `.tabbar` di Components table + bullet `templates/analyze-dashboard.html` di section Screens. Tidak ada perubahan kode di `apps/web`. Menutup ambiguitas IA + pola tab sebelum implementasi kode T-045 dimulai. Detail lengkap: `COMPLETE_TASK.md`.

**Implementasi T-045.1–T-045.3 (selesai, 2026-09-21, dikoordinasikan main agent — King Rezi minta lanjut langsung setelah design-prep di atas disetujui):** dikerjakan sekuensial. **Prabowo Feature Engineer** (backend): method baru `PublishingService.getComparativeReport(workspaceId, period, userId)` + tipe `ComparativeMetric`/`AccountComparisonRow`/`ComparativeReport` di `publishing.service.ts`, reuse `getPostPerformance` DUA KALI (current + `asOf: currentFrom` untuk "periode sebelumnya") — `getPostPerformance` di-extend parameter opsional `asOf?: Date` (backward compatible, 4 call site lama tidak berubah). 2 helper privat baru diekstrak (`summarizeRows`, `sumReachByAccount`) dan `getAnalyzeSummary` di-refactor reuse `summarizeRows` (behavior tidak berubah). **Keputusan penting**: "periode sebelumnya" adalah rolling window SAMA PANJANG dan PERSIS BERSEBELAHAN dengan current (BUKAN calendar-aligned "bulan kalender lalu") — konsisten dengan cara `period` current sendiri sudah dihitung (`resolvePostPerformancePeriodRange`). Server Action baru `getComparativeReportAction` di `analyze-actions.ts`, pola persis `getAccountOverviewAction`. 4 unit test baru di `publishing.service.test.ts`.

**Mark UI Engineer** (UI): halaman `/analyze` sekarang punya tab "Overview"/"Reports" (`Tabs`+`TabsList`(`variant="line"`)+`TabsTrigger`+`TabsContent` shadcn asli, pola dikunci design-prep di atas) — tab Overview = konten existing TIDAK diubah, tab Reports berisi kartu "Perbandingan Periode" (3 stat + badge delta) dan "Perbandingan Akun/Platform" (tabel + badge delta), plus tombol "Export CSV" (client-side murni, `Blob`+`<a>` sementara, TANPA Server Action baru/dependency CSV eksternal). Delta badge: `Badge` `variant="success"`/`variant="destructive"` (KI-051 resolved) + ikon Hugeicons `ArrowUp01Icon`/`ArrowDown01Icon` (adaptasi dari unicode ▲/▼ mockup statis). Label "vs periode sebelumnya" dipakai di UI (bukan "bulan lalu"/"minggu lalu" literal) karena alasan rolling-window di atas. Switch tab murni client-side (data kedua tab di-fetch sekaligus lewat `Promise.all` yang sudah ada, tidak ada re-fetch saat ganti tab).

**Review Ridwan Architecture Reviewer:** 0 temuan arsitektur (tidak ada circular dependency baru, entry point tetap tipis, null-safety konsisten pola T-043.4/T-046.3/T-047.3). **1 temuan minor edge-case** (bukan pelanggaran arsitektur): `getComparativeReport` awalnya memanggil `new Date()` dua kali secara independen (sekali untuk `currentFrom`, sekali lagi implisit di `getPostPerformance` tanpa `asOf`) — risiko sangat kecil (butuh post yang `publishedAt`-nya jatuh persis di selisih milidetik antara dua panggilan) tapi bertentangan dengan klaim JSDoc "rentang PERSIS BERSEBELAHAN, tanpa gap/overlap". **Diperbaiki langsung** (main agent): satu `now` dihitung sekali, dipakai ulang untuk kedua rentang.

**QA Najwa QA Engineer:** golden path PASS (Overview regresi nol, Reports render benar, ganti period PASS di kedua tab tanpa race condition, switch tab 0 network request baru, dark/light mode + mobile 375px PASS, Export CSV isi cocok 1:1 dengan UI). **1 temuan gate T-103.3**: caption per-metrik "vs {nilai periode sebelumnya}" (pola `.stat-compare-sub` mockup) hilang total di implementasi awal — cuma ada satu caption generik di header tab, bukan per-metrik seperti mockup. **Diperbaiki langsung** (main agent): `ComparativeStatColumn` ditambah prop `previousLabel`, caption "vs {nilai}" ditaruh di antara angka besar dan badge delta (urutan sama mockup), null-safe sama pola field lain ("vs Belum ada data" saat `previous === null`). Verifikasi ulang browser setelah kedua fix: PASS.

**Verifikasi akhir:** `bun run typecheck`/`bun run lint` bersih, `bun run test` **426 pass/5 skip** (42 file, tidak ada regresi dari 422 sebelumnya + 4 test baru T-045). Detail lengkap: `COMPLETE_TASK.md`.

### T-048 · Wire JOB-04 Analytics Sync ke job runner + Railway Cron harian

| Field | Value |
| --- | --- |
| **Status** | ✅ Done — kriteria utama lolos verifikasi staging (2026-10-13); gap infra `cron-analytics` 401 ditutup sebagai **KI-087 Resolved** (2026-10-13) |
| **Domain** | analytics · integration |
| **ADR** | — |
| **Depends** | T-041 ✅ (Use Case ingestion sudah ada), T-027 ✅ (job runner `/api/jobs/run` sudah ada) |
| **Read first** | `05-architecture/background-jobs.md` § JOB-04 · `apps/web/src/app/api/jobs/run/route.ts` · `apps/web/src/domains/analytics/services/analytics-ingestion.use-case.ts` |
| **Ditemukan** | 2026-09-28 — investigasi kenapa Home (T-042) masih menampilkan empty state "Belum ada data metrik" meski T-025 (Real OutstandAdapter) sudah selesai. |

**Gap:** `AnalyticsIngestionUseCase.syncPostMetrics`/`syncWorkspaceSnapshot` (T-041) sudah lengkap dan ditest, tapi baris kode T-041 sendiri mencatat eksplisit "cron/job scheduler asli Railway (tetap T-027) di luar scope". Setelah T-027 selesai, tidak ada task lanjutan yang benar-benar mendaftarkan JOB-04 ke registry — `handlers` di `/api/jobs/run/route.ts` saat ini hanya berisi `RESOLVE_SCHEDULED_POST_OUTCOME_JOB_TYPE` (JOB-01/05) dan `ENGAGEMENT_SYNC_JOB_TYPE` (JOB-03). Akibatnya `AnalyticsWorkspaceSnapshot` tidak pernah terisi di production, dan Home/`/analyze` selalu jatuh ke jalur empty state (bukan bug UI — datanya memang tidak pernah disinkronkan).

- [x] **T-048.1** Job type constant + handler baru (`AnalyticsSyncJobHandler`, pola sama `EngagementSyncJobHandler`) yang memanggil `AnalyticsIngestionUseCase` — daftarkan ke `handlers` registry di `/api/jobs/run/route.ts`
- [x] **T-048.2** Enqueue job per `ConnectedAccount` aktif (`syncPostMetrics` untuk post yang belum ada snapshot + `syncWorkspaceSnapshot` agregat workspace) — ikuti alur `background-jobs.md` § JOB-04 langkah 1–3
- [x] **T-048.3** Jadwal Railway Cron **harian** terpisah dari interval JOB-03 (30 menit) — sesuai keputusan frekuensi T-041.3, update `railway.cron.json`/config Railway Cron yang relevan. **Update 2026-10-12 (code review):** file `railway.cron.analytics.json` tidak membuat service sendiri. Fan-out harian menumpang cron menit yang sudah hidup, paling banyak sekali per hari UTC. `?type=analytics` hanya untuk trigger manual. Snapshot workspace adalah job terpisah per workspace, bukan bagian dari tiap job akun.
- [x] **T-048.4** Verifikasi end-to-end: setelah job jalan sekali di environment nyata (staging), Home (T-042) dan `/analyze` (T-043/T-046/T-047) menampilkan angka asli — bukan empty state. **Hasil (2026-10-13):** King Rezi memverifikasi langsung di staging — Home dan `/analyze` sudah menampilkan angka asli, diisi oleh fan-out harian yang menumpang cron menit (`railway.cron.json`, sesuai desain T-048.3). Kriteria acceptance T-048.4 **lolos** lewat jalur ini.

**KI-087 Resolved (2026-10-13):** service `cron-analytics` sempat membalas 401 karena image `curlimages/curl` menjalankan perintah tanpa shell, sehingga `$JOB_SECRET` terkirim sebagai teks literal. Nilai secret di `web`, `cron`, dan `cron-analytics` sudah sama (referensi `${{web.JOB_SECRET}}`). Perbaikan: image dikembalikan ke `alpine:3.20` dan perintah disamakan dengan service `cron` yang sudah jalan (`sh -c` + `apk add curl`), plus `?type=analytics`. Trigger manual 2026-10-13T03:59 UTC membalas **200**. Jadwal tetap `0 0 * * *`.

### T-315 · Make Publish the default page and remove the Home screen (ADR-168)

| Field | Value |
| --- | --- |
| **Status** | ✅ Verified (staging), 2026-12-01. Merged by PR 321 (`6aebca93`), deployed to Railway staging 2026-11-30 08:08 UTC |
| **Mode** | HITL (design confirmation by King Rezi) |
| **Verification** | `staging` |
| **Domain** | analytics, UI (navigation) |
| **Spec** | — |
| **Docs** | ADR-168, T-042, IA-D01, IA-D03, KSP-01, KSP-D01, `navigation-patterns.md` |
| **Depends** | — |

**What to build:** King Rezi decided on 2026-11-30 that Publish is the default page and the Home screen goes away (ADR-168). Analyze already shows every number Home shows.

- [x] Design: Neymar updates the Postific design artifact (primary navigation without Home on desktop, tablet icon rail and mobile; `ScreenHome` and `templates/home.html` removed or archived; Analyze unchanged unless the audit below finds a gap). King Rezi confirms in Postific Design Review.
- [x] Audit (no gap found; Analyze already has every Home number): compare `DashboardHome` against `AnalyzeDashboard` again before deleting. Any Home-only number or behavior is added to Analyze in this ticket.
- [x] `apps/web/src/app/(app)/page.tsx` redirects a signed-in user to `/publish` (and a visitor without a session to `/login`, as today). No data fetching on `/`.
- [x] Delete `DashboardHome.tsx` and `dashboard-actions.ts` (`getDashboardSummaryAction`). `AnalyticsService.getDashboardSummary`, `DashboardSummary`, `ActiveAccountsPort` and `WorkspaceService.countActiveConnectedAccounts` stay: the MCP read tool (`lib/mcp/tools/read-tools.ts`) still uses them. `StatTile` stays (Analyze uses it).
- [x] Remove the "Home" item from the desktop sidebar, the tablet icon rail and the mobile top bar; update the tests that count or name nav items (for example `tablet-icon-rail.test.ts`).
- [x] Change the Settings back label "Kembali ke Home" in `SettingsSideNav.tsx` to "Kembali ke aplikasi" (the design now says so; Neymar's report 2026-11-30).
- [x] Check the redirects that target `/` (proxy for a signed-in user on an auth page, onboarding, workspace picker and switch): they still land on `/publish` through the redirect, with no loop.
- [x] Docs, in this order (`AGENTS.md` rule 14): `product-discovery/04-ux/information-architecture.md` (IA-D01, IA-D03), `key-screen-patterns.md` (KSP-01 removed, KSP-D01 withdrawn, pattern summary table), `navigation-patterns.md` (sidebar diagram and the Home deep links); then `context/` only if a pointer changes.
- [x] E2E: login wait in `e2e/support/creator-auth.ts` and the four URL waits in `e2e/support/workspace.ts` accept `/publish`; new test in `e2e/session.e2e.ts`. `session.e2e.ts` ran 4 of 4 on `local` (Najwa, 2026-11-30); the rest of the suite was not run.
- [x] `bun run typecheck`, `bun run lint`, `bun run test` green (3085 passed, 106 skipped). Najwa checked signed-in desktop, tablet and mobile through the Playwright session; the Maya and Sinta roles and the onboarding and select-workspace redirects were not tested.

**Verification (2026-11-30 and 2026-12-01):**

- **Staging (2026-11-30, after the 08:08 UTC deploy of `6aebca93`):** signed in as E2E Sandbox (Admin) in the browser pane. `/` lands on `/publish`; the nav shows Publish, Engage, Analyze, Start Page with no Home at desktop, tablet (icon rail) and mobile (drawer); the Settings back arrow reads "Kembali ke aplikasi" and returns to `/publish` with no loop; no console errors. Not checked on staging: workspace switch, a fresh login, the Maya and Sinta roles.
- **E2E on `local` (2026-11-30 and 2026-12-01):** `session.e2e.ts` and `smoke.e2e.ts` 6 of 6 once the shared database was reachable (two earlier runs were broken by `DatabaseNotReachable` from the shared Supabase database). The full suite on `6aebca93`: 56 passed, 3 failed, 17 skipped, 21 did not run (8.9 minutes).
- **Failures found by the full suite:** `draft-editor` S11 (golden path, 120-second timeout; S12 to S18 follow it in serial and did not run), `publish-infinite-scroll` History (end-of-list line never appears), `engage-per-post` T-230 thumbnail. All three fail the same way on the commit before T-315 (`5d37e59b`), so T-315 did not cause them; they are tracked as T-316 (S11), T-317 (infinite-scroll History) and T-318 (T-230 thumbnail).
- **Not settled:** `engage-per-post` "filter Status menyaring komentar posting terpilih" failed 3 of 4 runs on `6aebca93` and passed 2 of 2 on `5d37e59b`. Nothing T-315 changed touches Engage and the log shows a hydration warning on both commits, so it is probably a flaky test, but that is not proven. It is tracked as T-319, which asks for about five runs on each commit.

**Blocked by:** none (design gate passed 2026-11-30).

---

---

## Analyze redesign following the Buffer Insights pattern (ADR-169, spec S-010)

Design `ScreenAnalyzeRedesign` confirmed by King Rezi 2026-12-01 in the Postific Design Review gallery (entry "Analyze: redesign (S-010, ADR-169)"). Work order: T-320 and T-321 first, in parallel; T-322 after T-321; T-323, T-324, T-325 and T-326 after T-322 and in parallel; T-327 after T-322, T-323 and T-324; Phase B is T-330 (any time), T-331 after T-322 and T-330, T-332 after T-322 and T-323, and T-333 (any time); T-329 after T-322 to T-327 and after the integration PR of the wave is merged. All copy on Analyze is English (ADR-169 decision 10).

### T-320 · Outstand data check for followers, impressions and per-platform metrics

| Field | Value |
| --- | --- |
| **Status** | ✅ Done 2026-12-01: data check recorded; King Rezi decided the Phase B scope (addendum to ADR-169) |
| **Mode** | HITL (King Rezi reads the result and decides the Phase B scope) |
| **Verification** | `local` |
| **Domain** | analytics, Outstand adapter |
| **Spec** | S-010 |
| **Docs** | ADR-169 (decision 11), ADR-119, IL-D06, S-010 "Test seams" |
| **Depends** | — |

**What to build:** a recorded answer to what Outstand returns, so Phase B is shaped from facts and not a guess. No production code path changes.

- [x] Check what `GET /v1/social-accounts/{id}/metrics` returns today for a connected account, field by field, against what `fetchWorkspaceMetrics` keeps (posts count, reach, summed engagement counts).
- [x] Check whether Outstand exposes a follower count, a follower history, impressions, and per-platform metrics (views, shares, saves, watch time), and for which platforms.
- [x] Record the result in this ticket, and note what Cook It Real Good cannot show. No fake adapter on the production path (hard rule 11).
- [x] King Rezi decides the Phase B scope from the result; the scope and any new table go in an addendum to ADR-169 (done; T-328 was split into T-330 to T-332).

**Findings, 2026-12-01, from Outstand's public OpenAPI spec (`social-accounts` and `posts`). Not yet checked against a live account.**

- **What `GET /v1/social-accounts/{id}/metrics` returns** (`since` and `until` are Unix seconds, default 30 days): `followers_count`, `following_count`, `posts_count`, `engagement` (views, likes, comments, shares, saves, reposts, quotes, reach, accounts_engaged, total_interactions, replies, profile_links_taps; "vary by platform"), `stories` and `follower_growth` (Instagram), `platform_specific` (raw), `period`, `fetched_at`. We keep only `posts_count`, `engagement.reach` and the sum of likes, comments, shares, reposts and quotes. We already receive `followers_count` and drop it.
- **Followers:** `followers_count` is one current number, nullable, on every network. There is no total-followers history. Instagram alone returns `follower_growth.daily_new_followers` (new followers per day; omitted under 100 followers; up to 48 hours late). A follower history therefore needs our own daily capture of `followers_count`, starting on the day it is switched on, with no backfill. This keeps the "daily table per account, filled by the existing analytics sync" plan in S-010.
- **Date ranges:** Instagram, Facebook, Threads, LinkedIn, X and Pinterest honour `since`/`until`. TikTok, YouTube and Bluesky return a current or lifetime snapshot and ignore the range. Account-level numbers from those three cannot answer a 7-day or 30-day range, so Summary must keep using our per-post numbers for ranges.
- **Impressions:** per-post `impressions` and `aggregated_metrics.total_impressions` exist (already stored). The account-level `engagement` schema has no `impressions`. Facebook impressions and reach are derived from media views since Meta's June 2026 change and read lower. A tile can show Impressions from stored post metrics, with "No data yet" where a network returns none.
- **Per-platform metrics:** views, saves and shares exist at account level (varying by platform); watch time exists only per post (`average_watch_time_ms`, `total_watch_time_ms` for Instagram Reels and Facebook video). Instagram Stories have `replies`, `profile_visits`, `follows`, `link_clicks`, and null likes, comments and saves.
- **Cost:** X metrics call about $0.005 per post read (up to about $2.50 per call). Do not call it on every sync. No X account is connected on Cook It Real Good.
- **Not stated by the spec:** the longest `since` lookback, and the exact keys inside `platform_specific` per network.
- **Cook It Real Good (staging) has:** Facebook, TikTok, Instagram and YouTube. It cannot show Threads, LinkedIn, X, Bluesky or Pinterest metrics.

**Live check, 2026-12-01, through the Outstand connector (`get_account_metrics`, default last 30 days, one call per connected account on Cook It Real Good):**

| Account | `followers_count` | Range honoured | What came back in `engagement` |
| --- | --- | --- | --- |
| Facebook page | 3,920 | Yes | `impressions` 3,738, `reach` 2,906, `post_engagements` 30. No likes, comments or shares. |
| Instagram (Business) | 3,750 | Yes | `views` 7,746, likes 86, comments 19, shares 21, saves 73, `reach` 3,840, `accounts_engaged` 137, `total_interactions` 221. Also `stories` (views 2,510, reach 217) and `follower_growth`. No `impressions`. |
| TikTok | 169 | No (current snapshot) | `total_likes` 30,631 (lifetime) |
| YouTube | 145 | No (lifetime) | `views` 28,519 (lifetime); likes, comments and shares null |

- **Followers exist for all four accounts**, as one current number each. No total history anywhere. Instagram's `follower_growth` gave gained 14, lost 34, net -20, and `daily_new_followers` for 29 days (Nov 2 to Nov 30; gains only, losses only as a total), so Instagram can show growth for a range but not a daily total.
- **Impressions are not uniform:** Facebook returns `impressions` and Instagram returns `views` instead (Meta's change). The Impressions tile must label this honestly per channel, or use stored per-post values; the per-post `impressions` we store for Instagram was not checked in this ticket.
- **Gap in what we keep today:** Facebook has no likes, comments or shares here, only `post_engagements`, so our `totalEngagements` for a Facebook page is 0. The sums we keep also skip `saves`, `views` and `total_interactions`.
- **Response shape:** the connector returned the numbers under `metrics`; our adapter reads `data`, as the OpenAPI spec says. The connector is likely a wrapper, but the adapter was not exercised in this ticket, so confirm the key against the app's own call before building on it.
- **Not checked:** Threads, LinkedIn, X, Bluesky and Pinterest (not connected on Cook It Real Good, or out of scope here); the longest `since` lookback; whether Facebook's June 2026 lowering of impressions and reach changes the stored numbers.

**Decision (King Rezi, 2026-12-01: Followers tile and section, Instagram-only extras; see the addendum to ADR-169).** The data supports a Followers tile and section, with our own daily capture of `followers_count` for all four connected channels starting the day it is switched on. It supports a growth view for Instagram only. Per-platform extras for a single channel are real for Instagram (views, shares, saves, stories) and thin for the rest. The scope and the new table are in the addendum to ADR-169, and T-328 is split into T-330 to T-332.

**Blocked by:** none

---

### T-321 · Analyze range read model: any date range, previous range, channel filter, URL state (no UI)

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (code) 2026-12-01, S-010 wave 1 (with T-333) |
| **Mode** | AFK |
| **Verification** | `local` |
| **Domain** | analytics, publishing |
| **Spec** | S-010 |
| **Docs** | ADR-169 (decisions 2, 3, 9), ADR-146, IL-D06, hard rules 3 to 5, S-010 "Test seams" |
| **Depends** | — |

**What to build:** the data layer behind the new page. Presets and custom ranges are computed live from post metrics. No screen changes yet.

- [x] A range answer for `{ start, end, channelIds }` returns the current range and the previous range of equal length ending the day before it starts, in one result: Posts (one per post and channel, as ADR-136), Reach, Impressions, Reactions (stored likes), Comments, Eng. Rate, plus the active connected channels count (no previous value), with the same no-data and no-badge rules as today (no change when either side has no data, when the previous value is 0, or when the change rounds to 0).
- [x] Per-channel rows and per-post rows for the same range, read from post metrics joined to published post targets; post counts come from publishing through its public API.
- [x] Day boundaries follow the user's time zone (ADR-146); DB integration tests cover range edges in a non-UTC zone.
- [x] Pure functions for the preset to range rule (7 days, 30 days, Month to date, Last month, Custom), the previous-range rule, deltas and bucket-by-day, unit-tested with local doubles (hard rule 11).
- [x] URL state (`dateRange`, custom start and end, `channels[]`) is parsed and validated in one place: a bad range or a channel the workspace does not own falls back safely; unit tests for both.
- [x] Entry points only parse the URL state and call services (hard rule 3). The weekly and monthly snapshots and MCP `get_analytics` are not changed.

Defaults taken in the lane, recorded for T-322 to confirm or change: URL keys `dateRange=7d|30d|mtd|last-month|custom`, `start` and `end` as `YYYY-MM-DD`, `channels[]`; only active channels can be selected and counted, so a disconnected channel's old posts drop out of the totals (the channel table must add up to the Posts tile); a channel the workspace does not own is dropped and an empty selection means every active channel; presets include today; a custom range falls back to 30 days when malformed, reversed, starting before 2000-01-01 or longer than 366 days. Known caveats for T-322: the stored columns default to 0, so a channel that reports no impressions (Instagram sends views) adds 0, and its 0 rates pull the Eng. Rate average down, as in today's Analyze; the "published target in range" rule lives twice (raw SQL in analytics, a Prisma filter in publishing) and is aligned by one status constant.

Not yet proven: the range-edge integration test (Asia/Jakarta and a New York DST span, a failed post, a non-member read) is opt-in and skipped without `DATABASE_URL`, so the raw SQL has never run against a database; it moves to T-329. Unit and service tests are green.

**Blocked by:** none

---

### T-322 · Analyze page frame: presets, channel filter, Summary tiles with change, Reports merged

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (code) 2026-12-02, S-010 wave 2 |
| **Mode** | AFK |
| **Verification** | `local` |
| **Domain** | analytics, UI |
| **Spec** | S-010 |
| **Docs** | ADR-169 (decisions 1 to 4, 10), ADR-168, ADR-097, ADR-140, ADR-146, `ScreenAnalyzeRedesign`, KSP-07, T-045, T-047.1 |
| **Depends** | T-321 (the updated design, with the Accounts tile and the Create your first post button, was re-confirmed by King Rezi 2026-12-01) |

**What to build:** `/analyze` becomes one page in the confirmed design, with the Overview and Reports tabs merged.

- [x] Date preset bar (toggle group on desktop, Select on phone): 7 days, 30 days, Month to date, Last month, Custom with a calendar. Default 30 days. The range shows its dates and a "Compared to" range.
- [x] Channel filter: multi-select, searchable, Select all; the only filter. Preset, custom range and channels live in the URL and survive a refresh; a change updates the page without a full reload.
- [x] Summary tiles (Posts, Reach, Impressions, Reactions, Comments, Eng. Rate) with change badges and a definition button per tile, and an Accounts tile (active connected channels now, no badge); "No data yet", never 0.
- [x] The Overview and Reports tabs and the Weekly/Monthly select are removed from the UI; the period and account comparison now live on the main page. Today's Engagement Summary numbers appear in the tiles.
- [x] Loading skeletons per part, an inline alert with Retry per failed part, and a guard that ignores a late answer for an older selection. Today's empty states stay, with all text replaced by English (the design is already English); with no connected channel the empty state has "Connect a channel" and "Create your first post" buttons, and with channels but no published posts it has "Create your first post" once, in the Top 5 block (it opens the Draft Editor).
- [x] shadcn/ui and hugeicons; components are looked up with the MCP workflow in `apps/web/.claude/CLAUDE.md`, not guessed. All copy is English.
- [x] Docs, in this order (hard rule 14): in `product-discovery/04-ux/`, rewrite KSP-07 in `key-screen-patterns.md` to match the confirmed design and remove the amendment note; update `navigation-patterns.md` (§ Analyze, which says there are no tabs), `information-architecture.md` (§ Analyze and its feature table) and `user-flows.md` (UF-06, Summary Row); then `context/` only if a pointer changes.

Result (2026-12-02): `/analyze` is one page. The preset bar (toggle group on desktop, Select below 768 px, Custom with a shadcn Calendar that stops at today and shows the "Compared to" range), the channel filter (searchable, Select all) and the Summary tiles read `getAnalyzeRangeAction` (T-321); the preset, custom range and channels are in the URL (`dateRange`, `start`, `end`, `channels[]`) and a change calls `history.replaceState` and reloads the parts without navigating. The old per-card Server Actions are removed (their services stay for MCP). T-321's defaults are confirmed unchanged. Two small additions to the T-321 answer: `today` (user's time zone, so the calendar stops at today) and `channelOptions` (every active channel, so the filter can list channels that are not selected).

Interim, until later S-010 tickets: the channel-level content is today's Account Overview, now on the range answer with the change badge per channel (T-324 replaces it with the channel table); Post Performance reads the range posts (T-324 moves it last, it already is). Export (T-327), Top 5 (T-323), Posts per channel (T-325) and Weekly Takeaways (T-326) are not built and have no placeholder. The old Export CSV button went with the Reports tab; T-327 brings export back.

Decisions made in the lane, for King Rezi to confirm or change: (1) the channel filter never lets the last channel go and Select all is disabled while every channel is on, because an empty selection means "every channel" on the server; the design lets the filter go to zero. **Confirmed by King Rezi 2026-12-02 (keep at least one channel); S-010 and KSP-07 say so, and the design artifact `ScreenAnalyzeRedesign` still needs Neymar to match it, for King Rezi's confirmation in the gallery (rule 10).** (2) A Posts tile with 0 posts now and 0 before shows "No data yet"; a real drop to 0 shows 0 with its badge. (3) "Create your first post" with channels but no posts sits in the Post Performance empty state for now (the Top 5 block does not exist yet), and appears when the selected range has no posts, not only when the workspace has never posted; T-323 moves it into Top 5. (4) The preset bar switches to the Select below 768 px (the app's phone breakpoint), not at the design card's 560 px container width.

Not yet proven: the page on real data, preset and channel changes against the shared database, a refreshed URL restoring the view, the phone layout at 768 and 390 px, light and dark mode, and a visual comparison with `ScreenAnalyzeRedesign` in the browser. No dev server was run in the lane worktree (it has no `apps/web/.env.local`). All move to T-329. Unit and component tests are green (URL state, formatting, the late-answer guard, the page with the action mocked).

**Blocked by:** T-321 (Done (code) 2026-12-01, no longer blocking)

---

### T-323 · Analyze Top 5 posts with Reactions or Comments toggle, View comments, Duplicate post

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (code) 2026-12-02, S-010 wave 3 |
| **Mode** | AFK |
| **Verification** | `local` |
| **Domain** | analytics, publishing, engagement, UI |
| **Spec** | S-010 |
| **Docs** | ADR-169 (decision 5), ADR-097, `ScreenAnalyzeRedesign`, KSP-07 |
| **Depends** | T-322 |

**What to build:** the Top 5 section of the selected range and channels.

- [x] A toggle ranks posts by Reactions or by Comments; each row shows rank, count, publish date, post type tag when known, caption and channel.
- [x] "Duplicate post" opens the Draft Editor with the caption and channel copied, through the Draft Editor's existing open function (media is not copied).
- [x] "View comments" goes to Engage for that post through the Engagement public API (`engagePostHref`); Engage does not read `postId` yet, so it lands on the plain inbox until T-334.
- [x] Ranking is a pure function with unit tests (ties, fewer than 5 posts, none); no data shows an empty state, not a blank card.
- [x] Move the "Create your first post" button into the Top 5 block: with channels connected and no published posts it shows there once and opens the Draft Editor (ADR-169 addendum 2, item 4). T-322 left a "Create a post" button in the Post Performance empty state as a stopgap; remove it there so the button shows once, and keep the text-only empty state in the other blocks.
- [x] Phone layout as in the design.

Lane notes (wave 3): Top 5 ranks posts that have metrics (a real 0 stays in); ties go to the newer post. "Duplicate post" copies the caption and the channel only; media and schedule start empty (an optional `caption` was added to `NewPostPreset` in the Draft Editor). "View comments" links to `/engage?postId=…` through `engagePostHref` in the Engagement barrel, but Engage does not read `postId` yet, so it lands on the plain inbox; T-334 closes that. The create button reads "Create your first post" when neither the range nor the previous range has a post, otherwise "Create a post"; the stopgap in Post Performance is removed. Top 5 reads the range's post rows, which are capped at the newest 500 (see T-329).

Not yet proven: the page on real data, the phone layout, light and dark, and Duplicate with a post that has media. Moved to T-329.

**Blocked by:** T-322

---

### T-324 · Analyze channel table with change per metric; Post Performance table moved last

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (code) 2026-12-02, S-010 wave 3 |
| **Mode** | AFK |
| **Verification** | `local` |
| **Domain** | analytics, UI |
| **Spec** | S-010 |
| **Docs** | ADR-169 (decisions 5, 6), ADR-097, `ScreenAnalyzeRedesign`, T-043, T-046 |
| **Depends** | T-322 |

**What to build:** "Performance by channel" replaces Account Overview and the account comparison; Post Performance stays, below the charts.

- [x] One row per selected channel with Posts, Reach, Reactions, Comments, Eng. Rate and each change against the previous range; columns sort; "View More" on a row applies that channel as the filter.
- [x] The sortable Post Performance table (caption, channel, reach, eng. rate) stays and sits last on the page, after the charts. Nothing it shows today is removed.
- [x] Tables scroll sideways on phone, as in the design. Empty states as in the design.

Lane notes (wave 3): "Performance by channel" starts sorted by Reach, high to low; columns sort and a channel with no data sorts last. "View More" narrows the filter to that channel and is disabled when one channel row shows, so the filter never empties. Post Performance stays last.

Not yet proven: light and dark, and the sideways scroll at 390 px, on real data. Moved to T-329.

**Blocked by:** T-322

---

### T-325 · Analyze "Posts per channel" stacked bar chart

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (code) 2026-12-02, S-010 wave 3 |
| **Mode** | AFK |
| **Verification** | `local` |
| **Domain** | publishing, UI |
| **Spec** | S-010 |
| **Docs** | ADR-169 (decision 6), ADR-097, `ScreenAnalyzeRedesign`, `platform-icons.tsx` (brand colours) |
| **Depends** | T-322 |

**What to build:** posts sent by day, split by channel, built from published posts.

- [x] Bars by day, or by week for ranges over 31 days, one series per selected channel in the platform brand colours (TikTok black in light mode, white in dark), legend matching the bars.
- [x] The chart is not scrollable: it fits its card at every width, and x-axis labels thin out only when they would not fit, always showing the first and last.
- [x] Bucket-by-day and by-week are pure functions with unit tests, including a non-UTC zone.
- [x] The shadcn chart component is used if it exists in the registry (found with the MCP workflow in `apps/web/.claude/CLAUDE.md`); if it does not, the ticket records what was built instead.
- [x] Light and dark; a text summary for screen readers; empty state as in the design.

Lane notes (wave 3): built with the shadcn chart item (`components/ui/chart.tsx`) and `recharts` 3.8.0, approved by King Rezi 2026-12-02; the registry item imported a nonexistent `cn` package, which was replaced by `@/lib/utils`. Bars are by day up to 31 days and by 7-day block above, in the user's time zone from `useUserTimeZone()`; brand colours from `platformBrandColors()` in `platform-icons.tsx`. Two accounts on the same platform share the brand colour and are told apart by handle in the legend. The chart reads the range's post rows, capped at the newest 500 (see T-329).

Not yet proven: x-axis label thinning at real widths (first and last labels may touch at 390 px), light and dark, and the chart on a long range. Moved to T-329.

**Blocked by:** T-322

---

### T-326 · Analyze Weekly Takeaways, rule-based

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (code) 2026-12-02, S-010 wave 3 |
| **Mode** | AFK |
| **Verification** | `local` |
| **Domain** | analytics, publishing, engagement, UI |
| **Spec** | S-010 |
| **Docs** | ADR-169 (decision 7), ADR-097, `ScreenAnalyzeRedesign`, KSP-07, IL-D06 |
| **Depends** | T-322 |

**What to build:** up to 3 cards about the last 7 days, in a collapsible band above the presets. No AI call and no rating in v1.

- [x] Rules as pure functions over service results, one unit test per rule: unanswered comments (from Engagement's public API), the top post of the last 7 days, posting cadence below the previous 7 days, empty or paused schedule days (from Publish).
- [x] The cards follow the channel filter and ignore the date range; the card says so. With no data there are no cards, with a quiet line.
- [x] Each card names its channel, has a headline, one sentence and a button that goes to the place to act (Engage, Create or Duplicate post, Publish schedule).
- [x] The band collapses with the shadcn Accordion; on phone the cards are a swipe row.

Lane notes (wave 3): the four rules are pure functions in `analyze-takeaways.ts`, one test each. Rule 4 (empty or paused schedule days) is read as "nothing scheduled in the next 7 days on a channel that posted in the last 14 days", because Publish has no paused state; a channel already flagged as behind does not also get this card. Each kind gets one card before any kind gets a second; the order is unanswered comments, top post, posting behind, empty schedule. The band shows a quiet line on a workspace with channels but no posts (the ticket text); the design hides it in that state. Posts use 7 calendar days in the user's time zone, unread comments use a rolling 7 x 24 h window. The rules run in the browser, as `analyze-format.ts` does; if the MCP or `/api/v1` ever need them, move them into `publishing`.

Not yet proven: the cards on real comments and schedule data, the phone swipe row, and the new Server Action against the database (unit tests use local doubles). Moved to T-329.

Review fix (/review-work, 2026-12-02, King Rezi): the cards were cut off at the bottom (bottom border missing, the Engage button partly clipped). Cause: the shadcn `AccordionContent` inner wrapper has a fixed `h-(--radix-accordion-content-height)`, measured while the skeleton cards were showing, so the taller loaded cards were clipped by `overflow-hidden`. Fix: the shared `AccordionContent` inner wrapper no longer has the fixed height (the Radix animation sets the height on the outer element), so it follows its content. King Rezi then asked for equal card heights, so the cards are full height with the button pinned to the bottom (`h-full`, `mt-auto`). King Rezi approved the result. Status stays Done (code).

**Blocked by:** T-322

---

### T-327 · Analyze CSV export of the current view

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (code) 2026-12-02, S-010 wave 4 |
| **Mode** | AFK |
| **Verification** | `local` |
| **Domain** | analytics, UI |
| **Spec** | S-010 |
| **Docs** | ADR-169 (decision 8), ADR-097, `ScreenAnalyzeRedesign`, T-045.3 |
| **Depends** | T-322, T-323, T-324 |

**What to build:** an Export menu with CSV.

- [x] One CSV with the summary, the channel table and the top posts for the current range and channels, built in the browser like the CSV in T-045.3, with the values and escaping covered by unit tests.
- [x] The PDF item is shown disabled as "Later"; it does nothing.
- [x] The file name carries the range.

Lane notes (wave 4): the CSV has Summary (Metric, Current, Previous, Change), Performance by channel (current values), and Top 5 by Reactions and by Comments, each with a title row and a blank row between; file `analyze-<start>_<end>.csv`, UTF-8 with a BOM, CRLF, RFC 4180 escaping. "No data yet" cells are empty, never 0; changes read as words (`up 8%`, `down 0.6 pt`) so a spreadsheet never reads them as a formula. User text starting with = + - @ tab or CR gets a leading quote; a plain `@handle` (letters, digits, `_`, `.`) is written without the `@` (`kopi_ig`), because Excel reads a leading `@` as a formula start (the Platform column says which network it is on); a handle left that a spreadsheet would read as a number, boolean or date (`0123`, `1e5`, `true`, `mar1`) gets the leading quote. The Export menu is disabled while a view loads, after a failed load, and with no connected channel. Accepted differences from the screen: channel rows keep the server order (highest reach first), not the column the user sorted; Top 5 publish times are UTC; the Posts "empty when 0 and 0" rule is a copy of the tile's rule; a caption starting with - or + shows a leading apostrophe in Excel.

Not yet proven: the real browser download and the file opened in Excel and Google Sheets (BOM, CRLF, the quote guard), and the Export button layout at 390 px. Moved to T-329.

**Blocked by:** T-322, T-323, T-324

---

### T-328 · Analyze Phase B: followers and per-platform metrics

| Field | Value |
| --- | --- |
| **Status** | ✅ Superseded 2026-12-01: split into T-330 to T-332 after the data check (T-320) and the addendum to ADR-169 |
| **Mode** | HITL |
| **Verification** | `staging` |
| **Domain** | analytics |
| **Spec** | S-010 |
| **Docs** | ADR-169 (decision 11 and the addendum) |
| **Depends** | — |

**What to build:** nothing in this ticket. The scope is in T-330 (daily follower capture), T-331 (Followers tile and section) and T-332 (Instagram extras).

---

### T-330 · Daily follower capture: table, adapter and sync

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (code) 2026-12-02, S-010 followers and engage wave |
| **Mode** | HITL (migration review, ADR-141 and ADR-167) |
| **Verification** | `staging` |
| **Domain** | analytics, Outstand adapter, database |
| **Spec** | S-010 |
| **Docs** | ADR-169 addendum, T-320, ADR-141, ADR-167, IL-D06, hard rules 3 to 5 |
| **Depends** | — |

**What to build:** one stored follower count per connected account per day, filled by the existing analytics sync.

- [x] A table with one row per connected account per day (account, day in UTC, `followers_count`), unique on account and day, with RLS through the migration review path; shared types in `packages/shared`.
- [x] The adapter returns `followers_count` from the metrics call (nullable; the real response key is confirmed against the app's own call, as noted in T-320); no fake adapter on the production path.
- [x] The analytics sync writes today's row through the analytics repository only, idempotent for the same day, and skips a null count without writing 0.
- [x] Capture starts the day this ships; there is no backfill. Disconnected accounts stop being captured and keep their rows.
- [x] Repository integration tests, including the same-day rewrite and a null count; unit tests with a local double for the sync (hard rule 11).

**Result (2026-12-02):** table `analytics_daily_follower_counts` (Prisma model `AnalyticsDailyFollowerCount`: workspace, connected account, `day` as `DATE` in UTC, `followers_count`, `captured_at`; unique on account and day; FKs cascade) with the workspace-isolation RLS policy of T-017 in migration `20261202100000_t330_daily_follower_capture` (written, not applied; applied after merge in the migration review). The adapter returns `followersCount?: number | null` from `fetchWorkspaceMetrics` (`FetchWorkspaceMetricsResult` in `packages/shared`); it reads `followers_count` from `data` and falls back to `metrics` (both keys, as T-320 left it open); a non-integer or negative value is `null`. `AnalyticsIngestionUseCase.syncWorkspaceSnapshot` takes an optional `followerCapture: { at }` and writes through `analyticsRepository.upsertDailyFollowerCount` (upsert on account and day, latest capture of the day wins), skipping a null or absent count and keeping a real 0. `AnalyticsSyncJobHandler` passes the capture for the first period only, so the day is written once per sync. Only active accounts are synced, so a disconnected account stops and keeps its rows. Read path for T-331: `findDailyFollowerCounts`. Tests: use case, handler and adapter unit tests with local doubles; repository integration test `daily-follower-counts.integration.test.ts` (opt-in, `ANALYTICS_DB_TEST=1`).

Not yet proven: the repository integration tests did not run in this session (no database; they need the migration applied), the live `followers_count` response key from the app's own call, and a real row after a staging sync (moved to T-329).

**Blocked by:** none

---

### T-331 · Analyze Followers tile and section

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (code) 2026-12-02, S-010 Phase B |
| **Mode** | HITL (design check for the Instagram-only Growth state) |
| **Verification** | `staging` |
| **Domain** | analytics, UI |
| **Spec** | S-010 |
| **Docs** | ADR-169 addendum, ADR-097, ADR-140, `ScreenAnalyzeRedesign` (Phase B scenarios) |
| **Depends** | T-322, T-330 |

**What to build:** the Followers part of the confirmed design, on real captured data.

- [x] Before code, check with Neymar that the design shows the Growth view only for Instagram and the "No data yet" state before two days exist; King Rezi confirms any change in the gallery (hard rule 10). (Done: King Rezi approved the design on 2026-12-02, scenarios 14, 26, 27, 30 to 32, 34. The approved Growth is the net day-to-day change of our stored count, not gained and lost.)
- [x] Followers tile with change against the previous range; Followers section with Bar and Line toggle and a per-channel table (At start, Change, Now, % change). Growth view shows only for Instagram, from the net day-to-day change of our stored count (decision 2026-12-02; no gained and lost split, no new table, no new Outstand call).
- [x] Follower numbers for a range come from the daily rows; a range with fewer than two days of data says so instead of showing 0.
- [x] Anything Cook It Real Good cannot show yet (a long history) is recorded as not yet proven.

**Result (2026-12-02):** `AnalyticsService.getRangeFollowers` reads `findDailyFollowerCounts` once for the previous range, the day before the current one and the current range, and `buildRangeFollowers` (pure, `range-metrics.ts`) gives per channel the first and last count of the range (both `null` under two days of data), a total over the channels that have them, the stored series and Growth. A channel without two days is left out of the total and shows "No data yet" in the table, so a channel that reports no count never lowers the total. The tile change is the last count of the range against the last count of the previous range, and has no badge unless every included channel has a count in the previous range. Growth is today minus yesterday over the selected Instagram channels; a day is left out, not guessed, when a count is missing that day or the day before. `AnalyzeRangeService` wires it through a new `getRangeFollowers` method on its analytics port and returns `summary.followers` and `followers` (table rows, series, Growth with `otherChannelsSelected`). UI: `AnalyzeFollowers` (Bar stacked per channel, Line of the total, Growth, table) between "Performance by channel" and "Posts per channel", and a "Total Followers" (one channel: "Followers") tile before Accounts. Bar and Line draw one point per stored day, or per 7-day block above 31 days (the count of the block's last stored day), and only from the first day every included channel has a count. Day keys are UTC days (T-330) and stay so in the table; for a range, each row is placed on the user's calendar day of its `capturedAt` (the latest capture of a user day wins) and the query is one UTC day wider on each side, so "Now" does not lag a day for a user behind or ahead of UTC. A channel whose last stored day is before the range's final day (today, when the range ends in the future) minus one counts as "No data yet" and is left out of the total, and the tile tooltip says so. Weekly Takeaways skip the follower read (`withFollowers: false`). The CSV export (T-327) gets its Followers row in the T-332 commit.

**Not yet proven (T-329):** the page was not opened in a browser in this lane (no dev server with `.env.local` in the worktree). Cook It Real Good has under two days of follower data, so real Growth, the Bar and Line charts with several points, and the change badge against a previous range are covered by unit tests only, not shown on real data.

**Blocked by:** T-322, T-330

---

### T-332 · Analyze Instagram extras for a single-channel view

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (code) 2026-12-02, S-010 Phase B |
| **Mode** | HITL (decide how the numbers reach the page) |
| **Verification** | `staging` |
| **Domain** | analytics, Outstand adapter, UI |
| **Spec** | S-010 |
| **Docs** | ADR-169 addendum, T-320, ADR-097, `ScreenAnalyzeRedesign`, IL-D06 |
| **Depends** | T-322, T-323 |

**What to build:** with exactly Instagram selected, Summary adds Views, Shares, Saves and Stories, and Top 5 shows the post type.

- [x] Decide first, with King Rezi, whether these numbers are stored by the sync or read live from Outstand for the range, given IL-D06 (analytics is pull-based); record the choice in this ticket. A new table needs its own migration review. **Decision (King Rezi, 2026-12-02): read live from Outstand for the range; no migration, no new table.**
- [x] Views, Shares, Saves and Stories (story views) tiles with change against the previous range, only for Instagram; other channels show the multi-channel tiles. Views is the Impressions tile renamed (one tile, our stored per-post numbers), Stories shows story views only.
- [x] Top 5 rows show the post type (Reel, Story, Post) when known.
- [x] Impressions are labelled per channel: Instagram shows Views, Facebook shows Impressions (ADR-169 addendum, point 5).

**Result (2026-12-02):** new adapter method `fetchInstagramRangeMetrics(outstandAccountId, { since, until })` (`packages/shared` contract, `RealOutstandAdapter`) reads `engagement.shares`, `engagement.saves` and `stories.views` from `GET /v1/social-accounts/{id}/metrics` for an arbitrary range (both `data` and `metrics` keys, a field not reported is `null`, a real 0 stays 0). `AnalyticsService.getInstagramRangeExtras` reads the current and the previous range, cuts an end in the future at now, and sums the accounts that report a number; one failed read gives `unavailable` with no numbers, so the tiles say "Couldn't load" and never show a partial sum. `AnalyzeRangeService` calls it only with exactly one channel selected and it is Instagram, and returns `summary.instagram` (shares, saves, stories with a change each), `summary.impressionsLabel` ("Views" for that single Instagram channel, "Impressions" otherwise) and `postType` on every post row (Reel, Story, Post for Instagram and Facebook, from `publishing_post_targets.content_format`; `null` for platforms that publish one format only, where the stored "post" is a default, not a real answer). Weekly Takeaways pass `withInstagramExtras: false`, so they make no live call. The Analyze Server Action gives `AnalyticsService` a lazy port, so a missing `OUTSTAND_API_KEY` only affects the single-Instagram view. The CSV export (T-327) uses the Views label and adds Shares, Saves, Stories (Instagram only) and Followers rows. A live check on 2026-12-02 (`get_account_metrics`, Cook It Real Good Instagram) showed the `engagement` and `stories` keys above, and a 200-day `since` returned larger totals than 30 days, so a long custom range is honoured; Outstand's own lookback limit is still not stated. A custom range that starts after now is not read (the live read gives "No data yet", not "Couldn't load"; only the past range is read). The CSV writes "unavailable" in Shares, Saves and Stories when the live read failed, so it differs from an empty "No data yet" cell.

**Not yet proven (T-329):** the page was not opened in a browser in this lane (no dev server with `.env.local` in the worktree), so the live read through the app's own call, the Instagram-only tile row and the Top 5 type badge are covered by unit tests with local doubles and by the connector check above only. A personal (non-Business) Instagram account reports no shares, saves or story views and shows "No data yet"; Cook It Real Good's Instagram is a Business account.

**Blocked by:** T-322, T-323

---

### T-333 · Facebook engagement counts 0 in the workspace metrics

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (code) 2026-12-01, S-010 wave 1 (with T-321) |
| **Mode** | AFK |
| **Verification** | `local` |
| **Domain** | analytics, Outstand adapter |
| **Spec** | none, fits one session |
| **Docs** | ADR-169 addendum (point 7), T-320 |
| **Depends** | — |

**What to build:** the workspace metrics call sums likes, comments, shares, reposts and quotes. A Facebook page returns `post_engagements` and none of those, so its total engagements are always 0.

- [x] Reproduce on a Facebook account: not reproduced with the adapter's own call. The Facebook shape (`impressions`, `reach`, `post_engagements`, no likes, comments or shares) comes from the T-320 live check; the real response key (`data` in the adapter, `metrics` in the connector) is checked on staging in T-329.
- [x] Count `post_engagements` for Facebook without double-counting another network, and keep the rule in one place with a unit test per network shape.
- [x] Say in the ticket whether stored weekly and monthly snapshots need no correction or a re-sync, and what Analyze (T-322) reads.

Result: Facebook totals `post_engagements` (rule `sumAccountEngagements`, one function, with a test per shape: Facebook, no `network` field, Instagram, TikTok, YouTube, unknown). Stored weekly and monthly `totalEngagements` for workspaces with a connected Facebook page stay wrong until the next `analytics.sync` overwrites them; no backfill (King Rezi, 2026-12-01). Analyze (T-322) reads ranges from stored post metrics (ADR-169 decision 9), so this changes only the account-level total in the workspace snapshot and MCP `get_analytics`. TikTok and YouTube still total 0 engagements: a decided gap (ADR-169 addendum 6), not a bug.

Not yet proven: the live response key and a real Facebook page total after a sync (moved to T-329).

**Blocked by:** none

---

### T-334 · Engage deep link: open one post's comments from `/engage?postId=`

| Field | Value |
| --- | --- |
| **Status** | ✅ Done (code) 2026-12-02, S-010 wave 4 (lane T-334) |
| **Mode** | AFK (HITL if the empty "no comments for this post" state needs a design) |
| **Verification** | `local` |
| **Domain** | engagement, UI |
| **Spec** | S-010 (follow-up of T-323) |
| **Docs** | ADR-169 (decision 5), T-323, KSP-06, ADR-097, ADR-140 |
| **Depends** | T-323 |

**What to build:** the "View comments" button in Analyze Top 5 links to `/engage?postId=…` (`engagePostHref`), but `engage/page.tsx` ignores search params, so it lands on the plain inbox.

- [x] `/engage` reads `postId` and opens the inbox filtered to that post (`engage-queries.ts` already filters by `postId`); a bad or foreign id falls back to the plain inbox without an error.
- [x] A post with no comments is not in Engage's list: decide the state with King Rezi against the design (a short "No comments on this post yet" with a way back to the full inbox) before code, and confirm it in the Postific design (hard rule 10).
- [x] Entry point only parses the param and calls the service (hard rule 3); unit tests for the parse and the filter.

Lane notes: design confirmed by King Rezi 2026-12-02 (Postific Design Review, "Engage: per posting (T-216)", scenarios 20-22). `page.tsx` parses `postId` (`parseEngagePostId`, UUID only) and asks `loadPostGroupsPage` for that one post with `includeEmpty`; `EngagementService.listInboxPostGroupsPage` now also returns a published post with no comments when `postId` and `includeEmpty` are both set. A bad, foreign or failing lookup opens the plain inbox without an error. The view shows the "Showing comments on one post" bar and "Show all comments", or the "No comments on this post yet" empty state with "Back to all comments". Known limits: the bar shows the account only (the design also shows the post date; the group has no publish date); a post is found only if it is among the 50 newest published posts per account (same source as the sync) ("no comments" no longer depends on the 12-month range: after code review the service looks for the post's comments with no date range first, and only then falls back to the published post as an empty group). Not yet proven: browser check (no `.env.local` in the lane worktree), see T-329.

**Blocked by:** T-323

---

### T-329 · Analyze redesign: E2E and staging verification of the wave

> **Tracker:** GitHub issue #368 (ADR-172). Update status there; this section is frozen until the ticket closes.

| Field | Value |
| --- | --- |
| **Status** | 🟡 In progress 2026-12-03: Playwright passed on staging; DB checks, King Rezi's manual pass and the day-2 follower checks open |
| **Mode** | HITL (King Rezi's check on staging) |
| **Verification** | `staging` |
| **Domain** | analytics, QA |
| **Spec** | S-010 |
| **Docs** | ADR-169, ADR-149, ADR-153, ADR-161, S-010 "Test seams" |
| **Depends** | T-322 to T-327, and the integration PR of the wave merged (T-334 does not block it) |

**What to build:** one E2E pass and one staging pass for the whole wave, on Cook It Real Good.

- [ ] Playwright E2E: a preset and a channel filter change the numbers and the URL; a refreshed URL restores the view; Top 5 "Duplicate post" opens the Draft Editor; CSV downloads; light, dark, 768 and 390 px.
- [ ] Carried over from the first wave (T-321, T-333): run the opt-in range-edge integration test against the shared database (`ANALYTICS_DB_TEST=1`), and check on staging that a connected Facebook page shows non-zero engagements after an `analytics.sync`, and which response key the app's own call sees.
- [ ] Carried over from wave 2 (T-322, no browser or `.env.local` in the lane): on staging with real data, check the preset bar and channel filter, a refreshed URL restoring the view, the late-answer guard, 768 and 390 px in light and dark, and a visual comparison with `ScreenAnalyzeRedesign`. Also check the 768 to about 830 px band (the preset bar stays a toggle group above 768 px, narrower than the design's 560 px card), the toggle-group flash before the phone Select on first paint, and that clicking the sidebar "Analyze" link from a filtered URL (`?dateRange=7d`) shows a page that matches the URL.
- [ ] Wave 2 decisions to confirm or reverse (the lane took defaults; the design differs in the first two): the channel filter never lets the last channel go, and Select all is disabled while every channel is on (the design lets the filter reach zero; King Rezi confirmed keeping at least one on 2026-12-02, design artifact still to be matched); "Create a post" sits in the Post Performance empty state until T-323 moves "Create your first post" into Top 5; Posts shows "No data yet" when 0 now and 0 before; the preset bar becomes a Select below 768 px.
- [ ] Carried over from wave 3 (T-323 to T-326, no browser in the lanes): on staging with real data, check Top 5 (toggle, Duplicate with a media post, View comments landing), the channel table (sorting, View More, 390 px scroll), the chart (first and last labels at 390 px, week buckets on a range over 31 days, TikTok in light and dark, two accounts of one platform), and the Takeaways band on real comments and schedule data. Also run the new Takeaways Server Action against the shared database.
- [ ] Wave 3 decisions to confirm or reverse (the lanes took defaults): the create button reads "Create your first post" only when the range and the previous range have no posts and "Create a post" otherwise; Duplicate copies the caption and channel only and skips the unsaved-draft prompt (ADR-058 addendum point 9); the Takeaways band shows a quiet line with channels but no posts (the design hides it); the empty-schedule rule reads as "nothing scheduled in the next 7 days on a channel that posted in the last 14"; the two 7-day windows in Takeaways differ (calendar days against rolling 7 x 24 h); two accounts of one platform share a chart colour; the rules run in the browser, not in a domain service.
- [ ] Row cap: the range post rows are capped at the newest 500, so Top 5 and the chart miss older posts on a long or busy range (a notice now says so in Top 5, the chart and Post Performance). If a real workspace hits it, rank and bucket on the server; record the finding here. Also open: the Takeaways service reads the same capped weekly rows, so a busy channel could be capped there with no notice; and the opt-in range-edge test (`ANALYTICS_DB_TEST=1`) now covers the `LIMIT + 1` query, which has not run against a database.
- [ ] Carried over from wave 4 (T-327, no browser in the lane): on staging, click Export on a real range and channel selection, open the CSV in Excel and in Google Sheets (BOM, line breaks, `up`/`down` change words, a caption that starts with - or +), check the file name and that Export is disabled while a view loads, and check the button at 390 px.
- [ ] Carried over from the S-010 followers and engage wave (T-330, T-334): run `daily-follower-counts.integration.test.ts` (`ANALYTICS_DB_TEST=1`) against the migrated database and check after an `analytics.sync` that one follower row per active account per day exists (none for a null count, none duplicated on a second sync); on staging open `/engage?postId=` for a post with comments, for one without, and for a bad id, at 390 px; confirm or reverse the T-334 gaps (the bar shows the account but not the post date; a post older than an account's 50 newest falls back to the plain inbox, so "View comments" from Analyze Top 5 can land on the inbox).
- [ ] Verified (staging) once for the wave (ADR-161); record what was and was not seen. Failures that existed before the wave get their own tickets.

**Run order (planned 2026-12-02; the items above stay the scope):**

1. Setup: the latest `staging` deploy shows SUCCESS in Railway; trigger an `analytics.sync` on Cook It Real Good (a follower row only exists after a sync).
2. Database checks (read-only): one follower row per active account per day, none for a null count, none duplicated on a second sync; a connected Facebook page shows non-zero engagements and the response key the app's own call sees. State on 2026-12-02: migration `20261202100000_t330_daily_follower_capture` applied, `analytics_daily_follower_counts` has 0 rows, last done `analytics.sync` 2026-12-02 08:56 UTC, 5 active accounts.
3. Playwright pass (spec `apps/web/e2e/analyze-redesign.e2e.ts` written 2026-12-02; 6 tests plus login setup passed 7 of 7 on `local`; the preset and filter tests check the URL and the selection only, so that the numbers follow the range is checked by hand here; not yet run on staging, so the Playwright item above stays open): preset and channel filter (numbers and URL), refreshed URL, Duplicate post to the Draft Editor, CSV download, light and dark, 768 and 390 px; opt-in `ANALYTICS_DB_TEST=1` tests (`daily-follower-counts.integration.test.ts`, range-edge incl. `LIMIT + 1`).
4. King Rezi's staging pass, in the order of the items above: page frame (wave 2), wave 2 decisions, Top 5, channel table, chart, Takeaways, wave 3 decisions, row cap, CSV (Excel and Google Sheets), Engage deep link at 390 px, then Followers and Instagram extras.
5. Record the result here and mark Verified (staging) once for the wave.

**Staging Playwright result (2026-12-03):** manual `e2e-staging.yml` run 47049400438 on `0905051b` (the PR 334 merge): 95 passed, 8 skipped, 0 failed in 9.9 minutes; the 6 Analyze tests passed (the report lists 6, the local run had 7, the gap is not explained). The run also enabled the MCP write tests (draft, upload, schedule), so check the E2E Sandbox for new drafts. The Playwright item above stays open until the numbers-follow-the-range check is done by hand.

**Not coverable on the first pass:** Growth, the Bar and Line charts with several points and the change badge against a previous range need at least 2 days of captured data; mark them not yet proven and re-check on the second day.

**Blocked by:** T-322 to T-327

---

## Catatan Rilis

- T-046–T-049 sengaja dikosongkan sebagai ruang penambahan task v0.3. **Update 2026-09-18:** T-046 (Account Overview) dan T-047 (Summary row /analyze) sudah terpakai — gap perencanaan murni ditemukan saat implementasi T-043 (dua section `analyze-dashboard.html` yang sengaja dikecualikan dari scope T-043 ternyata belum pernah dapat nomor task). **Update 2026-09-28:** T-048 (wire JOB-04 Analytics Sync) sudah terpakai — gap ditemukan saat investigasi Home masih empty state meski T-025/T-027 sudah selesai. Tersisa **T-049** sebagai ruang kosong.
- **Definition of Done rilis ini:** pengguna dapat mengevaluasi hasil publikasi.
- **Yang sengaja di luar rilis ini:** Custom Reports, AI Insights, Enterprise Analytics (`feature-priority.md`).
