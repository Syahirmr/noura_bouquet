# STATE.md — Project Progress

## Current Phase
- Phase 1 (Completed): Core Infrastructure — Neon + Drizzle schema (`budgets`, `receipts`, `receipt_items`, `orders`), idempotent seed (1 budget, 4 receipts, 24 items, total Rp215.144), 6-digit PIN gate (HMAC-SHA256 HttpOnly cookie + Next.js 16 `src/proxy.ts` guard + editorial keypad), and initial Mobile-First Bento Dashboard shell.
- Phase 1.5 (Completed): Visual Overhaul, Tactile Soft-2.5D & Craft Polish — Velvet Hero + 3D Tilt/Glare, Curved-Notch Split Floating Dock (portaled `z-[100]` with keyboard-safe & sheet-safe hiding), Expanding Frosted Vertical Glass Speed-Dial Rail (`z-[90]`/`z-[100]`), Portaled `CenterModal` (`z-[999]`), directional horizontal route transitions (`NavDirectionContext` + `template.tsx`), zero-scroll `/pin`, `profile_settings` + `/api/profile` + `/api/budget`.
- Phase 2 (Completed): Full CRUD Belanja, Katalog Bahan `/pcs`, Order & Laba Bersih —
  - **Speed-Dial Lift & Live Wiring** (`BottomNav.tsx`): Lifted frosted rail (`bottom-[86px]`) for clean clearance above the `Order` tab Active Orb; wired `Catat Belanja` (`/expenses?new=1` / `'noura:open-expense'`), `Catat Order` (`/orders?new=1` / `'noura:open-order'`), `Atur Modal`, and `Scan Struk AI` (`/expenses?scan=1`).
  - **Stateless `neon-http` Zod v4 APIs**: `GET/POST /api/receipts` (sequential writes with cleanup on failure, server-computed `unitPrice` & `totalAmount`), `DELETE /api/receipts/[id]`, `GET/POST /api/orders`, `PATCH/DELETE /api/orders/[id]` with full `revalidatePath` coverage.
  - **Belanja (`/expenses`)**: Live velvet budget/spending summary, funding-source filters, receipt cards opening portaled item-breakdown modal + confirmed delete, and portaled Catat Belanja modal with dynamic item rows + live `/pcs` and total preview.
  - **Katalog Bahan (`/materials`)**: Instant search by name/store, store filter pills, sort toggle (`Terbaru` | `Termurah /pcs` | `Termahal /pcs`), and graceful `qty: null` handling (`Per item · tanpa qty`).
  - **Order & Laba (`/orders`)**: Velvet profit summary (Laba Bersih, Omzet Selesai, Total HPP), status filter pills, 1-tap status switcher (`Pending` / `Selesai` / `Batal`), confirmed delete, and portaled Catat Order modal with collapsible **"Hitung HPP dari Bahan /pcs"** mini-calculator + live net profit preview.
- Phase 3 (Next / Pending): Gemini AI Receipt Scanner + PWA Manifest/SW + Vercel Production Polish

## Decisions Locked
- Auth: 6-digit PIN via HttpOnly signed cookie (30 days), verified in `src/proxy.ts` (Next.js 16 convention; JSON 401 `{ error: "Unauthorized" }` for `/api/*`, redirect `/pin` for pages).
- DB: Neon Serverless Postgres (ap-southeast-1) + Drizzle ORM (`drizzle-orm/neon-http`, stateless sequential queries without interactive `db.transaction`).
- Framework: Next.js 16 (App Router) + Tailwind CSS v4 + TypeScript + `framer-motion` (`LazyMotion` strict `domMax` + `m.*`).
- Typography & Theme: `Cormorant Garamond` (normal + italic) + `Plus Jakarta Sans`, Blush-Ivory cotton canvas + Dark Burgundy Velvet `#3E0911` / `#5B0F1B` + Sculpted Ceramic surfaces (no pure `#000000`), `tabular-nums` on all IDR/percentages.
- Assets ready: `public/images/logo.png`, `public/images/owner-avatar.jpg`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/apple-touch-icon.png`.
