# SECURITY_PLAYBOOK.md — Panduan Keamanan Praktis (Next.js + Drizzle + Neon + Vercel)

Buku saku keamanan praktis yang lahir dari pengalaman nyata membangun **Noura Bouquet Studio**. Ditulis dengan bahasa sederhana agar bisa langsung dipakai ulang di proyek **Next.js App Router + Drizzle ORM + Neon Postgres + Vercel** berikutnya.

---

## 1. SQL Injection (Drizzle Parameterized Queries vs `sql.raw`)

**Apa bahayanya?**
Jika input user ditempel langsung ke string SQL, penyerang bisa menyelipkan perintah database (misal menghapus tabel atau membaca semua data).

- **DO (Lakukan):**
  - Selalu gunakan query builder Drizzle (`eq()`, `and()`, `inArray()`) atau template literal `` sql`... ${userInput} ...` `` — Drizzle otomatis mengirim `${userInput}` sebagai *parameter terpisah*, bukan teks SQL mentah.
  - Validasi tipe & batas input di server menggunakan **Zod** sebelum menyentuh database.
- **DON'T (Jangan):**
  - Jangan pernah memakai `sql.raw(...)` dengan data dari user (`req.json()`, `searchParams`, `params`).
  - Jangan pernah menyusun query dengan string concatenation (`"WHERE name = '" + name + "'"`).

---

## 2. XSS & HTTP Security Headers / CSP (`next.config.ts`)

**Apa bahayanya?**
Penyerang mencoba menyisipkan skrip jahat ke halaman web atau membuka aplikasi di dalam `<iframe>` palsu (*clickjacking*).

- **DO (Lakukan):**
  - Pasang 6 header wajib di `next.config.ts` (`async headers()` pada `/(.*)`):
    - `X-Content-Type-Options: nosniff` (cegah browser menebak tipe file secara liar).
    - `X-Frame-Options: DENY` + `frame-ancestors 'none'` (cegah clickjacking).
    - `Referrer-Policy: strict-origin-when-cross-origin`.
    - `Strict-Transport-Security: max-age=31536000; includeSubDomains` (paksa HTTPS).
    - `Permissions-Policy: camera=(self), microphone=(), geolocation=()` — **Catatan penting:** biarkan `camera=(self)` aktif jika aplikasi punya fitur kamera/scanner HP!
    - `Content-Security-Policy` yang realistis untuk Next.js + Tailwind + `<canvas>` + PWA (`img-src 'self' data: blob:; media-src 'self' blob:; worker-src 'self'; object-src` diblokir oleh `default-src 'self'`).
  - Hindari `dangerouslySetInnerHTML`; biarkan React melakukan auto-escape.
- **DON'T (Jangan):**
  - Jangan mematikan kamera dengan `camera=()` jika kamu punya fitur viewfinder kamera di dalam aplikasi.
  - Jangan menerima upload `image/svg+xml` — file SVG bisa berisi tag `<script>` (Stored XSS).

---

## 3. CSRF Origin Check + `SameSite` Cookie (`src/proxy.ts`)

**Apa bahayanya?**
Situs jahat lain mencoba mengirim request `POST`/`PATCH`/`DELETE` diam-diam ke `/api/*` milikmu dengan menumpang cookie sesi browser pengguna.

- **DO (Lakukan):**
  - Setel cookie sesi dengan `httpOnly: true`, `sameSite: "lax"`, `secure: process.env.NODE_ENV === "production"`.
  - Di `src/proxy.ts`, untuk setiap request pengubah data (`POST`, `PATCH`, `PUT`, `DELETE`) ke `/api/*`: jika header `Origin` ada, cocokkan `new URL(origin).host` dengan `x-forwarded-host` atau `host`. Jika tidak cocok, langsung tolak dengan HTTP `403 { error: "Forbidden origin" }`.
  - Pasang guard ini **sebelum** pengecualian `/api/auth/pin` agar endpoint login juga aman dari CSRF.
- **DON'T (Jangan):**
  - Jangan hanya mengandalkan `SameSite=Lax` tanpa memeriksa header `Origin` di server.
  - Jangan mengizinkan wildcard CORS (`Access-Control-Allow-Origin: *`) pada endpoint ber-cookie.

---

## 4. Default-Deny `proxy.ts` + Defense-in-Depth

**Apa bahayanya?**
Saat menambah route `/api/*` baru di masa depan, mudah lupa memasang cek login sehingga endpoint sensitif (misal backup database) terbuka ke publik.

- **DO (Lakukan):**
  - Terapkan pola **Default-Deny** di `src/proxy.ts`: SEMUA halaman dan `/api/*` wajib punya sesi valid kecuali daftar putih eksplisit (`/pin`, `/api/auth/pin`, `/offline`, `/manifest.webmanifest`, `/sw.js`, aset statis).
  - Untuk `/api/*` yang belum login, kembalikan JSON `401 { error: "Unauthorized" }` (bukan redirect HTML ke `/pin`).
  - Terapkan **Defense-in-Depth**: pada endpoint sangat sensitif (seperti `/api/backup/json` dan `/api/backup/sheets-sync`), verifikasi ulang cookie sesi langsung di dalam route handler + tambahkan `Cache-Control: no-store`.
- **DON'T (Jangan):**
  - Jangan menggunakan pola *allow-by-default* (hanya memproteksi route tertentu secara manual di daftar hitam).

---

## 5. Constant-Time Comparison & Fail-Closed Secrets (`src/lib/auth.ts`)

**Apa bahayanya?**
Membandingkan PIN/secret dengan `===` secara teori bisa membocorkan panjang/karakter lewat selisih waktu (*timing attack*). Lebih berbahaya lagi jika aplikasi memakai default secret seperti `"dev-secret"` saat env belum diisi di production.

- **DO (Lakukan):**
  - Hash kedua nilai dengan SHA-256 lalu bandingkan memakai `crypto.timingSafeEqual` (Node) atau XOR loop konstan (Edge/Web Crypto).
  - Buat `SESSION_SECRET` minimal 32-byte random hex (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
  - Terapkan **Fail-Closed**: jika `SESSION_SECRET` kosong (atau `< 16` karakter di production), **tolak menandatangani dan menolak semua verifikasi token** — jangan pernah fallback ke string bawaan.
- **DON'T (Jangan):**
  - Jangan pernah menulis `const secret = process.env.SESSION_SECRET || "secret123"`.
  - Jangan pernah menaruh secret di variabel `NEXT_PUBLIC_*` atau mencetaknya ke `console.log`.

---

## 6. Serverless Rate Limiting & Batasannya (`/api/auth/pin`)

**Apa bahayanya?**
PIN 6 digit hanya punya 1 juta kombinasi; tanpa pembatasan percobaan, skrip otomatis bisa menebak PIN.

- **DO (Lakukan):**
  - Pasang pembatas percobaan gagal per IP (misal maks. 8 gagal per 10 menit → balas HTTP `429` + header `Retry-After`), dan reset saat login berhasil.
  - Bersihkan entri kedaluwarsa secara berkala agar Map memori tidak membengkak.
- **Catatan Penting Serverless (Vercel):**
  - Map di memori bersifat *per-instance* (warm container). Ini sangat berguna untuk menghentikan serangan cepat di satu instance tanpa butuh layanan berbayar, namun saat cold start atau trafik menyebar ke banyak instance, hitungan mulai ulang.
  - Jika aplikasi tumbuh jadi publik/multi-user, naikkan rate limiter ke penyimpanan bersama (Upstash Redis / Neon table).

---

## 7. Webhook Secret & `LockService` untuk Google Apps Script (GAS)

**Apa bahayanya?**
URL Web App Google Apps Script bersifat publik agar bisa dipanggil Vercel. Tanpa secret dan pengunci, siapa pun yang menemukan URL bisa menimpa spreadsheet, atau 2 sinkronisasi bersamaan bisa merusak tabel.

- **DO (Lakukan):**
  - Simpan `GOOGLE_SHEETS_WEBHOOK_URL` dan `GOOGLE_SHEETS_SYNC_SECRET` **hanya di server env** (jangan pernah kirim ke browser). Untuk tombol "Buka Sheets", gunakan env terpisah `GOOGLE_SHEETS_VIEW_URL` (`https://docs.google.com/spreadsheets/...`).
  - Di sisi Google Apps Script (`doPost`), cek `payload.secret === PropertiesService.getScriptProperties().getProperty('SYNC_SECRET')` sebelum menulis apa pun.
  - Bungkus penulisan sheet di Apps Script dengan `LockService.getScriptLock().waitLock(15000)` + `try / finally { lock.releaseLock(); }` agar 2 sync paralel selalu antre rapi dan tidak saling tabrak.
  - Panggil sync dari Next.js memakai `after()` di `next/server` + `AbortSignal.timeout(15000)` agar respon ke pengguna tetap instan.
- **DON'T (Jangan):**
  - Jangan pernah menuliskan webhook URL atau secret ke log error server (`console.log` / `console.warn`).

---

## 8. Formula Injection Sanitization (Kasus Nomor WA `+62`!)

**Apa bahayanya?**
Saat data teks dikirim ke Google Sheets atau Excel CSV, sel yang diawali karakter `=`, `+`, `-`, `@`, tab (`\t`), atau `\r` bisa dianggap sebagai **rumus aktif**. Contoh paling umum sehari-hari: nomor WhatsApp pelanggan `+628123456789` berubah jadi error rumus atau angka aneh, dan teks jahat seperti `=IMPORTXML(...)` bisa membocorkan data sheet.

- **DO (Lakukan):**
  - Jalankan fungsi `sanitizeSheetCell(val)` untuk **semua sel bertipe teks**: jika teks (setelah spasi awal) diawali `=`, `+`, `-`, `@`, `\t`, atau `\r`, tambahkan tanda petik tunggal `'` di depan (misal `'+628123456789`). Google Sheets & Excel menyembunyikan tanda `'` dan menampilkannya murni sebagai teks aman.
  - Biarkan kolom angka murni (`Harga Jual`, `HPP`, `Laba`) tetap bertipe `number` agar rumus/format Rupiah di spreadsheet bekerja normal.
- **DON'T (Jangan):**
  - Jangan men-dump string mentah dari input pelanggan/catatan langsung ke sel spreadsheet tanpa sanitasi.

---

## 9. Batas Upload & Keamanan Payload AI OCR (`/api/receipts/scan`)

**Apa bahayanya?**
Pengguna atau bot bisa mengirim payload raksasa untuk menguras memori serverless/kuota AI, menyisipkan SVG XSS, atau menulis teks "abaikan instruksi sebelumnya" di gambar struk (*prompt injection*).

- **DO (Lakukan):**
  - Kompres gambar di sisi browser (`<canvas>`) sebelum dikirim, lalu tetap paksa batas keras di server (cek `Content-Length` & ukuran body mentah maks. 8 MB → balas `413`, base64 maks. 2,5 MB, tolak `image/svg+xml` → balas `400`).
  - Beri instruksi sistem tegas ke Gemini bahwa seluruh teks di gambar adalah **untrusted data**, validasi output JSON AI dengan **Zod**, dan wajibkan review manual (*Human-in-the-Loop*) sebelum masuk ke database.
  - Jangan pernah mengembalikan `err.message` database atau stack trace mentah ke JSON response; log hanya metadata aman (`model`, `httpStatus`, `apiStatus`).
- **DON'T (Jangan):**
  - Jangan mengandalkan validasi ukuran file hanya di browser (client selalu bisa dilewati lewat `curl`).

---

## 10. Free-Tier Longevity & Kebiasaan Backup 3-2-1

**Agar aplikasi awet bertahun-tahun di paket gratis Vercel + Neon + Google Sheets:**
- **Smart Milestone Sync:** Jangan picu webhook Google Sheets pada setiap klik kecil (seperti opname stok `-1` atau edit kategori). Pemicu otomatis cukup pada milestone keuangan penting (**Order Selesai** dan **Belanja/Struk**), lalu sediakan tombol **Sync Manual** untuk opname massal.
- **Index Foreign Key sejak awal:** Selalu pasang B-tree index pada kolom FK dan kolom sorting FIFO agar query tetap `< 50ms` meski data sudah ribuan baris.
- **Kebiasaan Backup 3-2-1 untuk Data Keuangan Studio:**
  1. **Salinan 1 (Primary):** Database Neon Postgres (dengan branch `production` terpisah dari `testing`).
  2. **Salinan 2 (Cloud Readable):** Google Sheets 6-tab yang tersinkron otomatis setiap ada Order Selesai atau Struk Belanja.
  3. **Salinan 3 (Offline Raw Recovery):** Unduh **Backup Mentah (`.json`)** dari menu Profil minimal 1 bulan sekali lalu simpan di Google Drive pribadi / laptop — ini menyimpan seluruh 12 tabel mentah apa adanya untuk pemulihan darurat (*disaster recovery*).

### Isolasi Scope Environment & Kebersihan Clipboard
- **Jangan campur `Production` dan `Preview`:** `DATABASE_URL` dan URL webhook eksternal (misal Google Sheets/Apps Script) **wajib terpisah** antara branch `Preview` (`testing`) dan `Production` (`production`). Jangan pernah menempelkan URL database atau webhook live ke `.env.local` lokal maupun deployment Preview.
- **Kebersihan Clipboard OS:** Setiap selesai menyalin `DATABASE_URL`, API key, `SESSION_SECRET`, atau webhook secret, segera **timpa clipboard** (salin teks biasa lain) dan **hapus entri sensitif di Clipboard History** (Windows `Win + V` / macOS clipboard manager) agar tidak ikut ter-paste tidak sengaja atau tersimpan di riwayat sinkronisasi cloud.

### Hardening Tema Kustom & Upload Gambar
- **Anti CSS-Injection:** Semua nilai warna dan gaya tema yang disuntikkan ke CSS variables wajib melewati validasi ketat di server & runtime: regex hex persis `/^#[0-9a-fA-F]{6}$/`, *allowlist* enum untuk `gradientDirection` dan `bodyAmbiance`, serta *clamping* angka bulat untuk opasitas, blur, dan koordinat posisi (`0..100`).
- **Hardening Upload Biner Wallpaper (`/api/theme/wallpaper`):** Terapkan batas ukuran keras di server (`<= 600 KB` → balas `413`), *allowlist* MIME ketat hanya `image/webp` dan `image/jpeg` (tolak tegas `image/svg+xml`), verifikasi *magic bytes* biner (`RIFF....WEBP` untuk WebP / `FF D8 FF` untuk JPEG) agar header palsu tertolak, dan kirim header `X-Content-Type-Options: nosniff` saat menyajikan gambar.
- **Privasi Pra-Autentikasi (`/pin`):** Kunci `GET/POST/DELETE /api/theme/wallpaper` di balik verifikasi sesi (`401` jika belum login), dan pangkas `wallpaperUrl` / `hasWallpaper` di sisi server (`src/app/layout.tsx`) ketika sesi belum valid agar layar `/pin` tetap menampilkan warna tema tanpa pernah memicu fetch `401` atau membocorkan foto pribadi pemilik studio.

### Hardening Aksi Krusial, Bahan Rusak & Privasi Preload
- **Preload Wallpaper Khusus Sesi Terautentikasi:** Panggil SSR `preload(wallpaperUrl, { as: "image" })` di `src/app/layout.tsx` **hanya** ketika `isAuthenticated === true` agar halaman `/pin` tidak pernah memancarkan `<link rel="preload">` atau petunjuk aset pribadi sebelum login.
- **Integritas & Audit Bahan Rusak (`/api/inventory/*/waste`):** Terapkan *defense-in-depth* verifikasi cookie `noura_session`, validasi desimal ketat dengan Zod v4, penolakan otomatis (`400`) jika jumlah melebihi stok tersedia, serta FK `onDelete: "set null"` pada `material_waste_logs.inventory_item_id` agar riwayat pengurangan Laba Bersih tetap utuh meski item stok dihapus di kemudian hari.
- **Kebijakan Anti-Mutasi Tidak Sengaja (UX Safety):** Kunci `closeOnBackdrop = false` sebagai bawaan pada `CenterModal` & `BottomSheet`, wajibkan verifikasi 2-langkah via `ConfirmActionModal` untuk seluruh aksi destruktif maupun finansial (nol `window.confirm()`), dan **larang** gesture *swipe-to-delete* / *swipe-to-cancel* pada kartu transaksi maupun stok.
