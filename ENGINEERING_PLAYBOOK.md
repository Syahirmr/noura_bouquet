# ENGINEERING_PLAYBOOK.md — Reusable Lessons Learned (High Performance, Security, Clean Code)

Catatan permanen dari proyek **Noura Bouquet** (Next.js 16 App Router + Tailwind v4 + Neon Postgres + Drizzle + Framer Motion + Gemini AI) agar kesalahan yang sama tidak terulang di proyek berikutnya.

---

## 1. HIGH PERFORMANCE (60–120fps, Ringan, Anti-Lag)
- **Aset Lokal Wajib Kompres Sebelum Commit:** Jangan pernah taruh file PNG/JPG mentah ukuran MB di `public/` (contoh: `logo.png` sempat 4,1 MB sebelum dikompres jadi 19,8 KB). Kompres otomatis ke ukuran tampilan nyata (logo `<= 320px`, avatar `<= 320x320px`, foto struk OCR `<= 1400px` jaga rasio aspek).
- **Framer Motion Bundle Diet:** Wajib bungkus app dengan `<LazyMotion features={domAnimation | domMax} strict>` dan hanya pakai `m.*` (hindari import `motion.*` penuh). Gunakan `domMax` hanya jika memakai gesture `drag`. Animasikan properti GPU saja (`transform`, `opacity`, `strokeDashoffset`).
- **Persistent Navigation di `layout.tsx`:** Jangan taruh `BottomNav` / `Navbar` di dalam `template.tsx` atau `page.tsx`, karena `template.tsx` melakukan *unmount & remount* total tiap pindah halaman. Pasang sekali di `layout.tsx` + pakai *optimistic active state* (`pendingHref`) agar indikator nav merespons di 0ms.
- **Anti-Kedip (FOSC) & Instan di App Router:**
  1. Pasang `animation-delay: 220ms` (mulai `opacity: 0`) pada `loading.tsx` agar skeleton tidak berkedip saat respon server cepat.
  2. Pertimbangkan `experimental.staleTimes.dynamic` (misal 30 detik) untuk tab-navigasi agar bolak-balik tab instan, sambil mengandalkan `revalidatePath` + `router.refresh()` pada setiap mutasi data.
  3. Hindari memulai transisi halaman dari `opacity: 0` (memicu efek blackout/kedip); mulai dari `opacity: 0.45` dengan micro-glide `translate3d` & `scale(0.992)`.
- **Zero Hydration Mismatch di `template.tsx`:** Jangan pernah bercabang `className`/`style` memakai hook khusus client (seperti `useReducedMotion()`) pada render pertama SSR. Gunakan CSS `@keyframes` + `@media (prefers-reduced-motion: reduce)` untuk transisi rute.
- **Zero-Dependency Client `<canvas>` Enhance & Crop Sebelum OCR:** Jalankan crop pinggiran, rotasi, dan *text enhancement* (contrast stretch + paper highlight lift + sharpening ringan) langsung di `<canvas>` browser dengan preview sebelum mengirim payload ke AI OCR agar kuota tidak terbuang pada foto buram dan teks struk thermal jauh lebih terbaca. Always stop seluruh `MediaStream` tracks (`track.stop()`) pada unmount/close kamera.

## 2. SECURITY FIRST (Anti-Bocor, Anti-XSS, Aman di Production)
- **Kredensial & Env Hygiene:** Jangan pernah kirim `DATABASE_URL`, API key, atau password ke chat AI atau commit ke Git. Verifikasi selalu dengan `git check-ignore -v .env.local`. Gunakan `SESSION_SECRET` minimal 32-byte random hex (`crypto.randomBytes(32).toString('hex')`).
- **Auth & API Guard (`src/proxy.ts` Next.js 16):** Validasi PIN/Auth wajib di server dengan *constant-time compare* + `HttpOnly; SameSite=Lax; Secure` signed cookie (`HMAC-SHA256` Web Crypto API). Untuk rute `/api/*` yang tidak terautentikasi, balas JSON `401` (bukan HTML redirect ke halaman login).
- **Proteksi Upload Gambar & Base64:** Tolak tegas `image/svg+xml` (mencegah celah XSS lewat SVG) baik di client maupun regex validasi server, serta kunci batas ukuran payload (misal avatar `<= 120 KB`, struk OCR `<= 2.5 MB`).
- **AI OCR Human-in-the-Loop & Anti Prompt-Injection:** Jangan pernah *auto-save* hasil ekstraksi AI langsung ke database keuangan. Selalu tampilkan di form review dulu, validasi struktur JSON output AI dengan Zod, dan beri instruksi sistem bahwa teks di dalam gambar adalah data tidak terpercaya.
- **Resilient Third-Party AI API & Safe Error Telemetry:** Gunakan *rolling stable aliases* (`gemini-flash-latest`, `gemini-flash-lite-latest`) + multi-model fallback khusus untuk HTTP `404`/`429`/`503` (jangan hardcode satu versi model yang bisa deprecated `404`, dan jangan retry `401`/`403`). Selalu log `httpStatus`, `model`, dan `apiStatus` secara terstruktur saat API pihak ketiga gagal—jangan hanya `ApiError` buram—tanpa pernah melog API key, base64 gambar, atau stack trace mentah.
- **Finance-Safe Service Worker (PWA):** Jangan pernah men-cache `/api/*`, `/pin`, atau halaman HTML terautentikasi di `sw.js`. Pakai *network-only* dengan fallback `/offline` agar data keuangan tidak pernah basi atau bocor di cache browser, plus pasang security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy: camera=(self)`, `HSTS`, `CSP`).
- **Defense-in-Depth & Smart Background Sync:** Lindungi semua mutasi `/api/*` dengan CSRF `Origin` host guard di `src/proxy.ts`, fail-closed `SESSION_SECRET`, dan jalankan webhook sinkronisasi eksternal (Google Sheets) secara non-blocking via `after()` hanya pada milestone finansial penting dengan sanitasi formula (`sanitizeSheetCell`). Lihat panduan lengkap di `SECURITY_PLAYBOOK.md`.

## 3. CLEAN ARCHITECTURE, UX & INFRASTRUKTUR
- **CSS Stacking Context Trap (`transform` vs `fixed`):** Elemen `position: fixed` (modal, dock, backdrop) yang berada di dalam parent ber-`transform`, `perspective`, atau `will-change: transform` akan terjebak di dalam kotak parent tersebut dan merusak `z-index` maupun posisi scroll. **Aturan mutlak:** Render semua Dock, Backdrop, dan Modal lewat `createPortal(..., document.body)` dengan tangga Z-index jelas (`z-0` -> `z-10` -> `z-[90]` -> `z-[100]` -> `z-[999]`), dan bersihkan `will-change-transform` setelah animasi selesai.
- **Keyboard-Safe Mobile Dock:** Pada web mobile, `position: fixed; bottom: 0` akan terdorong naik saat virtual keyboard muncul. Wajib gunakan hook `visualViewport` + `focusin`/`focusout` agar Bottom Nav sembunyi mulus saat mengetik.
- **Data Integrity & `neon-http`:**
  - Simpan seluruh nominal uang (IDR) sebagai `integer` (hindari float).
  - Buat `qty` bersifat *nullable* untuk item non-satuan (misal biaya admin/ongkir) agar kalkulasi harga `/pcs` tidak menghasilkan `Infinity`/`NaN`.
  - `drizzle-orm/neon-http` bersifat stateless HTTP: hindari `db.transaction()` interaktif; gunakan query sekuensial tervalidasi Zod dengan rollback manual jika insert anak gagal.
  - **Stateless FIFO Batch Accounting di `neon-http`:** Pisahkan fungsi simulasi FIFO murni (`src/lib/fifo.ts`, bebas import DB) agar client bisa menampilkan preview split multi-kloter secara real-time, lalu simpan kloter di `inventory_batches` (`purchasedDate ASC, id ASC`) dengan *materialized summary* (`stockQty` & `unitPrice` kloter aktif tertua) di `inventory_items`. Simpan `batch_id` + `batch_date_snapshot` per slice pada `order_material_usages` agar pembatalan/hapus order mengembalikan stok tepat ke kloter asalnya tanpa butuh interactive SQL transaction.
  - **Race-Condition-Proof Lazy Backfill di Serverless (`neon-http`):** Jangan pernah menulis lazy backfill sebagai JS `SELECT` -> `INSERT` (prefetch paralel Next.js App Router memicu duplikasi baris); wajib lindungi dengan PostgreSQL *partial unique index* + query atomik `INSERT ... SELECT ... WHERE NOT EXISTS (...) ON CONFLICT DO NOTHING`.
  - Gunakan **Neon Database Branching** (`testing` vs `production`) agar sesi uji coba tidak pernah mengotori data asli.
- **Next.js 16 & CLI Gotchas:**
  - Next.js 16 memakai `src/proxy.ts` (bukan `middleware.ts`), dan `cacheComponents` di `next.config.ts` bentrok dengan `export const dynamic = 'force-dynamic'`.
  - `drizzle-kit` & `tsx` tidak otomatis membaca `.env.local`; wajib panggil `dotenv.config({ path: '.env.local' })` di `drizzle.config.ts` dan `seed.ts`.
  - Di Windows PowerShell 5.1, selalu tulis file teks dengan `UTF8Encoding $false` (tanpa BOM) agar parser JSON/TS/Markdown tidak error, dan pantau sisa disk sebelum `npm install`/`build` (cegah `ENOSPC`).

## 4. STAGING-FIRST & ENVIRONMENT ISOLATION (Git + Neon + Vercel)
- **Pemisahan 2 Jalur Ketat:**
  - `staging` → Vercel **Preview** → Neon branch `testing` + Google Sheets/webhook **testing** (sama dengan `.env.local` lokal).
  - `master` → Vercel **Production** → Neon branch `production` + Google Sheets/webhook **live**.
- **Jebakan Env `Secret` di Vercel:** Variabel bertipe *Secret* dengan scope gabungan `Production and Preview` tidak bisa diedit sebagian di UI. Jika perlu dipisah, **pastikan dulu nilai production sudah aman/tercatat**, hapus entry gabungan tersebut, lalu buat ulang 2 entry terpisah (`Production`-only dan `Preview`-only).
- **UAT Mobile di Preview:** Untuk uji langsung di HP dari deployment Vercel Preview, gunakan fitur **Shareable Link** (paket Hobby mengizinkan 1 link aktif) atau sesuaikan *Deployment Protection* jika aplikasi sudah memiliki gerbang login default-deny sendiri (seperti `/pin` + `src/proxy.ts`).
- **Alur Rilis Bersih:** Uji fitur di Preview `staging` → merge `staging` ke `master` (promote ke Production) → segera kembalikan branch lokal ke `staging` (`git checkout staging`).

## 5. NON-BLOCKING WEBHOOK & GOOGLE APPS SCRIPT GOTCHAS
- **Ketahanan Cold Start & Konkurensi:** Panggil webhook eksternal lewat `after()` dari `next/server` agar respon API pengguna tidak menunggu, gunakan timeout `30s` (aman untuk cold start Apps Script), lalu pasang `LockService.getScriptLock()` + guard timestamp (`LAST_SYNC_MS`) di sisi receiver agar sync paralel tidak menimpa data dengan snapshot lebih lama.
- **Aturan Wajib Publish Apps Script:** Menyimpan kode di editor GAS **tidak** memperbarui URL `/exec`. Setiap perubahan wajib dipublikasikan lewat **Deploy → Manage deployments → Edit → New version → Deploy**.
- **Standar UX Spreadsheet Otomatis:**
  - Biarkan tabel kelolaan tetap satu baris rapi (`WrapStrategy.OVERFLOW`, hindari row tinggi berantakan).
  - Paksa kolom **`Tahun`** memakai format `"0"` (jangan `"integer"` default dengan pemisah ribuan, supaya tampil `2026` bukan `2,026`).
  - Sisakan **1 baris kosong** di antara banner judul (*merged*) dan baris header agar fitur Filter & Sort di Google Sheets berjalan normal.
  - Perlakukan 6 tab hasil sync sebagai **read-only**; pengguna tetap bebas membuat tab analisis/catatan pribadi tambahan di workbook yang sama.

## 6. DYNAMIC THEMING, LIGHTWEIGHT MEDIA & PWA CACHE HYGIENE
- **Pemisahan Client/Server (`theme-utils.ts` vs `theme.ts`):** Simpan seluruh helper tema murni (preset, validator, kalkulator kontras WCAG, `buildThemeCssVars`) di file bebas import database (`src/lib/theme-utils.ts`) agar driver `@neondatabase/serverless` / `drizzle-orm` tidak pernah bocor ke client bundle saat diimport oleh `ThemeProvider` atau modal editor.
- **Zero-FOUC & Dynamic Status Bar:**
  - Suntikkan CSS variables (`--theme-*`) secara SSR langsung ke `<html>` di `src/app/layout.tsx` agar nol kedip warna (*zero FOUC*) dan nol hydration mismatch.
  - Gunakan `export async function generateViewport()` untuk `themeColor` dinamis, `export const dynamic = "force-dynamic"` di `src/app/manifest.ts` dengan header `Cache-Control: no-store, no-cache, must-revalidate` di `next.config.ts`, serta sinkronkan `document.documentElement.style.backgroundColor` ke tint kanvas terang tema agar area *notch* & *rubber-band overscroll* iOS tidak menyisakan warna lama.
- **PWA & Service Worker Cache Invalidation:** Jangan pernah mengintersepsi atau men-cache `/manifest.webmanifest` maupun `/api/theme*` di `public/sw.js` (biarkan `/api/theme/wallpaper?v=...` mengandalkan HTTP cache `private, immutable` milik browser). Setiap kali tema disimpan atau di-reset, jalankan cache-busting `<link rel="manifest">` (`?v=timestamp`), kirim pesan `{ type: "PURGE_THEME_CACHE" }` ke SW aktif (tanpa menghapus `/offline`), lalu panggil `router.refresh()`.
- **Optimasi Gambar Database:** Kompres foto latar di `<canvas>` browser (proporsional maks. `1080px`, target `<= 480 KB`) ke `image/webp` dengan pengecekan eksplisit `blob.type === "image/webp"` dan fallback otomatis ke `image/jpeg` untuk WebView mobile. Sajikan lewat endpoint biner terpisah ber-versi (`?v=N`, `private, max-age=31536000, immutable`) dan **kecualikan** kolom binary dari query metadata SSR (`getActiveThemeMetadata`).
- **Push Schema Aditif ke Production Secara Aman:** Saat menjalankan `drizzle-kit push` ke Neon `production`, pakai variabel sesi sementara PowerShell `$env:DATABASE_URL` di dalam blok `try { ... } finally { Remove-Item Env:DATABASE_URL }` — jangan pernah mengedit `.env.local` ke production dan hindari menyalin kredensial lewat clipboard OS.