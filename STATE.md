# STATE.md — Project Progress

## Current Phase
- Phase 1 (Completed): Core Infrastructure — Neon + Drizzle schema (`budgets`, `receipts`, `receipt_items`, `orders`), idempotent seed (1 budget, 4 receipts, 24 items, total Rp215.144), 6-digit PIN gate (HMAC-SHA256 HttpOnly cookie + Next.js 16 `src/proxy.ts` guard + editorial keypad), and initial Mobile-First Bento Dashboard shell.
- Phase 1.5 (Completed): Visual Overhaul, Tactile Soft-2.5D & Craft Polish — Velvet Hero + 3D Tilt/Glare, Curved-Notch Split Floating Dock (portaled `z-[100]` with keyboard-safe & sheet-safe hiding), Expanding Frosted Vertical Glass Speed-Dial Rail (`z-[90]`/`z-[100]`), Portaled `CenterModal` (`z-[999]`), directional horizontal route transitions (`NavDirectionContext` + `template.tsx`), zero-scroll `/pin`, `profile_settings` + `/api/profile` + `/api/budget`.
- Phase 2 (Completed): Full CRUD Belanja (`/expenses` + `/api/receipts`), Katalog Bahan `/pcs` (`/materials`), Order & Laba Bersih (`/orders` + `/api/orders` + collapsible HPP mini-calculator), dan live Speed-Dial wiring.
- Phase 3 (Completed): Gemini AI Receipt Scanner (`/api/receipts/scan` + human-in-the-loop Scan-to-Review UX), Installable PWA (`manifest.ts`, finance-safe `public/sw.js`, `/offline`, security headers), persistent `BottomNav` + anti-flash navigation (`staleTimes.dynamic`, 220ms delayed skeleton), and Coquette Atelier `/pin` transparent PNG stickers.
- Phase 4A (Completed): Inventory Stock Engine, Auto-Sync from Receipts, & Excel-Aligned "Stok Bahan" —
  - **Schema Expansion**: Added `inventory_items`, `bouquet_recipes`, `bouquet_recipe_items`, `order_material_usages`, plus `orders.recipe_id` and `orders.misc_cost` (ready for Phase 4B).
  - **Inventory Helpers & Auto-Sync**: `src/lib/inventory.ts` (categories, decimal `roundQty`/`formatQty`, smart Indonesian florist category/unit inference, idempotent `syncInventoryFromReceiptsIfEmpty()`, and sequential `syncPurchasedMaterialsToInventory()` wired into `POST /api/receipts`).
  - **Inventory APIs**: `GET/POST /api/inventory` and `PATCH/DELETE /api/inventory/[id]` (Zod v4 validated, supports decimal `adjustDelta`, stateless `neon-http` safe).
  - **Navigation & Beranda**: Renamed `"Bahan"` -> `"Stok"` in `BottomNav` (keeping `/materials` route), upgraded Beranda `"Stok Bahan"` preview to query `inventory_items` live with low/empty alerts.
  - **Excel-Aligned `/materials` ("Stok Bahan")**: Velvet summary + `+ Tambah Stok`, instant search, category pills (`Bunga`, `Kertas`, `Pita`, `Peralatan`, `Lainnya`), status/sort pills (`Semua`, `Habis / Menipis`, `Baru Ditambah`, `Terbanyak`), strict 4-column aligned spreadsheet rows (`Bahan` | `Sisa` | `Total` | `/satuan`), and portaled `CenterModal` **Kelola Stok** (quick `-1 / -0,5 / +0,5 / +1 / +10`, full edit, confirmed delete).
- Phase 4B (Next / Pending): Bouquet Recipes, Order Auto-Deduct Stock & Restock-on-Cancel, `/pin` Polish.

## Decisions Locked
- Auth: 6-digit PIN via HttpOnly signed cookie (30 days), verified in `src/proxy.ts` (Next.js 16 convention; JSON 401 `{ error: "Unauthorized" }` for `/api/*`, redirect `/pin` for pages; whitelist `/sw.js`, `/offline`, `/manifest.webmanifest`, `/apple-touch-icon.png`).
- DB: Neon Serverless Postgres (ap-southeast-1) + Drizzle ORM (`drizzle-orm/neon-http`, stateless sequential queries without interactive `db.transaction`).
- AI OCR: `@google/genai` server-side only (`/api/receipts/scan`), human-in-the-loop review sebelum simpan.
- Framework: Next.js 16 (App Router) + Tailwind CSS v4 + TypeScript + `framer-motion` (`LazyMotion` strict `domMax` + `m.*`).
- Typography & Theme: `Cormorant Garamond` (normal + italic) + `Plus Jakarta Sans`, Blush-Ivory cotton canvas + Dark Burgundy Velvet `#3E0911` / `#5B0F1B` + Sculpted Ceramic surfaces (no pure `#000000`), `tabular-nums` on all IDR/percentages.
- Assets ready: `public/images/logo.png`, `public/images/owner-avatar.jpg`, `public/images/atelier/corner-floral.png`, `public/images/atelier/sticker-cat.png`, `public/images/atelier/sticker-bouquet.png`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/apple-touch-icon.png`, `public/sw.js`.
