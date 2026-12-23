# STATE.md — Project Progress

## Current Phase
- Phase 1 (Completed): Core Infrastructure — Neon + Drizzle schema (`budgets`, `receipts`, `receipt_items`, `orders`), idempotent seed (1 budget, 4 receipts, 24 items, total Rp215.144), 6-digit PIN gate (HMAC-SHA256 HttpOnly cookie + Next.js 16 `src/proxy.ts` guard + editorial keypad), and Mobile-First Bento Dashboard shell with live Neon data.
- Phase 2 (Next / Pending): Full CRUD Belanja (Struk + Item), Katalog Bahan /pcs, Order & Laba Bersih
- Phase 3 (Pending): Gemini AI Receipt Scanner + PWA Manifest/SW + Vercel Production Polish

## Decisions Locked
- Auth: 6-digit PIN via HttpOnly signed cookie (30 days), verified in `src/proxy.ts` (Next.js 16 convention).
- DB: Neon Serverless Postgres (ap-southeast-1) + Drizzle ORM (`drizzle-orm/neon-http`).
- Framework: Next.js 16 (App Router) + Tailwind CSS v4 + TypeScript.
- Typography & Theme: `Cormorant Garamond` + `Plus Jakarta Sans`, Warm Blush White `#FCF8F9`, Burgundy `#5B0F1B`, Dark Burgundy `#3E0911` (no pure `#000000`), `tabular-nums` on all IDR/percentages.
- Assets ready: `public/images/logo.png`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/apple-touch-icon.png`.
