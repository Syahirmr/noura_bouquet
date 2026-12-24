# STATE.md — Project Progress

## Current Phase
- Phase 1 (Completed): Core Infrastructure — Neon + Drizzle schema (`budgets`, `receipts`, `receipt_items`, `orders`), idempotent seed (1 budget, 4 receipts, 24 items, total Rp215.144), 6-digit PIN gate (HMAC-SHA256 HttpOnly cookie + Next.js 16 `src/proxy.ts` guard + editorial keypad), and initial Mobile-First Bento Dashboard shell.
- Phase 1.5 (Completed): Visual Overhaul, Tactile Soft-2.5D & Craft Polish — Velvet Hero + 3D Tilt/Glare, Curved-Notch Split Floating Dock (portaled `z-[100]` with keyboard-safe & sheet-safe hiding), Expanding Frosted Vertical Glass Speed-Dial Rail (`z-[90]`/`z-[100]`), Portaled `CenterModal` (`z-[999]`), directional horizontal route transitions (`NavDirectionContext` + `template.tsx`), zero-scroll `/pin`, `profile_settings` + `/api/profile` + `/api/budget`.
- Phase 2 (Completed): Full CRUD Belanja (`/expenses` + `/api/receipts`), Katalog Bahan `/pcs` (`/materials`), Order & Laba Bersih (`/orders` + `/api/orders` + collapsible HPP mini-calculator), dan live Speed-Dial wiring.
- Phase 3 (Completed): Gemini AI Receipt Scanner, Installable PWA & Vercel Production Polish —
  - **Kompresor Struk Aspect-Preserving** (`src/lib/image-compress.ts`): `compressReceiptImage(file)` menolak SVG, mempertahankan rasio aspek hingga max 1400px sisi terpanjang, ekspor JPEG (`0.82 -> 0.68 -> 0.54`, batas `<= 1.8 MB`).
  - **Server-Side Gemini AI OCR** (`src/app/api/receipts/scan/route.ts`): `maxDuration = 30`, Zod v4 request & response validation, `@google/genai` (`GEMINI_MODEL || "gemini-2.5-flash"`), prompt-injection hardening, normalisasi IDR & klasifikasi `material`/`fee` + `printedTotal` + `confidenceNote`.
  - **Human-in-the-Loop Scan-to-Review** (`ExpensesClient.tsx` & `BottomNav.tsx`): Speed-Dial `Scan Struk AI` aktif (tanpa tag `Segera`), modal kamera/galeri dengan rose-gold scan beam shimmer, mengisi form **Catat Belanja** untuk verifikasi/koreksi manual sebelum simpan + peringatan selisih `printedTotal`.
  - **Installable PWA & Production Headers**: `src/app/manifest.ts`, `src/app/offline/page.tsx`, finance-safe `public/sw.js` (tidak pernah cache `/api/*`, `/pin`, atau HTML terautentikasi), `PwaRegister.tsx`, whitelist PWA di `src/proxy.ts`, serta security headers & `Cache-Control` `/sw.js` di `next.config.ts`.
  - **Hydration & Instant Navigation Polish**: `BottomNav` dipindah persisten ke `src/app/layout.tsx` (hidden pada `/pin` & `/offline`) dengan `pendingHref` 0ms optimistic notch glide + `prefetch={true}`; `src/app/template.tsx` memakai animasi CSS GPU-only (`animate-route-left`/`animate-route-right`, `backwards` fill) agar nol hydration mismatch dan nol transform tersisa; tambahan skeleton `src/app/loading.tsx`.

## Decisions Locked
- Auth: 6-digit PIN via HttpOnly signed cookie (30 days), verified in `src/proxy.ts` (Next.js 16 convention; JSON 401 `{ error: "Unauthorized" }` for `/api/*`, redirect `/pin` for pages; whitelist `/sw.js`, `/offline`, `/manifest.webmanifest`, `/apple-touch-icon.png`).
- DB: Neon Serverless Postgres (ap-southeast-1) + Drizzle ORM (`drizzle-orm/neon-http`, stateless sequential queries without interactive `db.transaction`).
- AI OCR: `@google/genai` server-side only (`/api/receipts/scan`), human-in-the-loop review sebelum simpan.
- Framework: Next.js 16 (App Router) + Tailwind CSS v4 + TypeScript + `framer-motion` (`LazyMotion` strict `domMax` + `m.*`).
- Typography & Theme: `Cormorant Garamond` (normal + italic) + `Plus Jakarta Sans`, Blush-Ivory cotton canvas + Dark Burgundy Velvet `#3E0911` / `#5B0F1B` + Sculpted Ceramic surfaces (no pure `#000000`), `tabular-nums` on all IDR/percentages.
- Assets ready: `public/images/logo.png`, `public/images/owner-avatar.jpg`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/apple-touch-icon.png`, `public/sw.js`.
