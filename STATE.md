# STATE.md — Project Progress

## Current Phase
- Phase 1 (Completed): Core Infrastructure — Neon + Drizzle schema (`budgets`, `receipts`, `receipt_items`, `orders`), idempotent seed (1 budget, 4 receipts, 24 items, total Rp215.144), 6-digit PIN gate (HMAC-SHA256 HttpOnly cookie + Next.js 16 `src/proxy.ts` guard + editorial keypad), and initial Mobile-First Bento Dashboard shell.
- Phase 1.5 (Completed): Visual Overhaul, Tactile Soft-2.5D & Craft Polish — Velvet Hero + 3D Tilt/Glare, Curved-Notch Split Floating Dock (portaled `z-[100]` with keyboard-safe & sheet-safe hiding), Expanding Frosted Vertical Glass Speed-Dial Rail (`z-[90]`/`z-[100]`), Portaled `CenterModal` (`z-[999]`), directional horizontal route transitions (`NavDirectionContext` + `template.tsx`), zero-scroll `/pin`, `profile_settings` + `/api/profile` + `/api/budget`.
- Phase 2 (Completed): Full CRUD Belanja (`/expenses` + `/api/receipts`), Katalog Bahan `/pcs` (`/materials`), Order & Laba Bersih (`/orders` + `/api/orders` + collapsible HPP mini-calculator), dan live Speed-Dial wiring.
- Phase 3 (Completed): Gemini AI Receipt Scanner (`/api/receipts/scan` + human-in-the-loop Scan-to-Review UX), Installable PWA (`manifest.ts`, finance-safe `public/sw.js`, `/offline`, security headers), persistent `BottomNav` + anti-flash navigation (`staleTimes.dynamic`, 220ms delayed skeleton).
- Phase 4A (Completed): Inventory Stock Engine (`inventory_items`, `bouquet_recipes`, `bouquet_recipe_items`, `order_material_usages`), auto-backfill & receipt auto-sync, `/api/inventory` CRUD, `"Bahan"` -> `"Stok"` rename, and Excel-aligned `/materials` ("Stok Bahan") page.
- Phase 4B (Completed): Stok UX Polish (`.scrollbar-rose`, custom dynamic `inventory_categories` CRUD + modal, configurable `10/20/50/Semua` rows & pagination) & Velvet Split-Stage `/pin` with `sticker-cat.png` mascot perched on the curved porcelain seam.
- Phase 4C (Completed): Bouquet Recipes Auto-HPP, Order Auto-Deduct & Safe Stock Rollback —
  - **Bouquet Recipes API & Helper**: `src/lib/recipes.ts`, `GET/POST /api/recipes` (live computed `estimatedCogs` from current `inventory_items` unit prices + `miscCost`, case-insensitive upsert), and `DELETE /api/recipes/[id]`.
  - **Orders Auto-Deduct & Stock Rollback**: Upgraded `GET/POST /api/orders` (material snapshots in `order_material_usages`, sequential stock deduction for non-cancelled orders, optional `saveAsRecipe` upsert) and `PATCH/DELETE /api/orders/[id]` (automatic stock restoration when cancelling or deleting an order, re-deduction when reviving from `cancelled` to `pending`/`done`, stateless `neon-http` safe).
  - **Upgraded `/orders` UI**: Live `"Resep Buket Tersimpan"` quick-start strip + recipe manager modal, expandable material usage & stock status pill on each order card, and portaled `Catat Order` modal with 1-tap recipe fill, fraction quick-chips (`¼`, `½`, `¾`, `1`, `+1`) for glue/ribbon, `Biaya Pendukung` (`Rp500`, `Rp1.000`, `Rp2.000`), live auto-HPP & net profit preview, and `"Simpan sebagai Resep Buket"` toggle.

## Decisions Locked
- Auth: 6-digit PIN via HttpOnly signed cookie (30 days), verified in `src/proxy.ts` (Next.js 16 convention; JSON 401 `{ error: "Unauthorized" }` for `/api/*`, redirect `/pin` for pages; whitelist `/sw.js`, `/offline`, `/manifest.webmanifest`, `/apple-touch-icon.png`).
- DB: Neon Serverless Postgres (ap-southeast-1) + Drizzle ORM (`drizzle-orm/neon-http`, stateless sequential queries without interactive `db.transaction`).
- AI OCR: `@google/genai` server-side only (`/api/receipts/scan`), human-in-the-loop review sebelum simpan.
- Framework: Next.js 16 (App Router) + Tailwind CSS v4 + TypeScript + `framer-motion` (`LazyMotion` strict `domMax` + `m.*`).
- Typography & Theme: `Cormorant Garamond` (normal + italic) + `Plus Jakarta Sans`, Blush-Ivory cotton canvas + Dark Burgundy Velvet `#3E0911` / `#5B0F1B` + Sculpted Ceramic surfaces (no pure `#000000`), `tabular-nums` on all IDR/percentages.
- Assets ready: `public/images/logo.png`, `public/images/owner-avatar.jpg`, `public/images/atelier/sticker-cat.png`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/apple-touch-icon.png`, `public/sw.js`.
