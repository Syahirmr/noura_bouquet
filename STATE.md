# STATE.md — Project Progress

## Current Phase
- Phase 1 (Completed): Core Infrastructure — Neon + Drizzle schema (`budgets`, `receipts`, `receipt_items`, `orders`), idempotent seed (1 budget, 4 receipts, 24 items, total Rp215.144), 6-digit PIN gate (HMAC-SHA256 HttpOnly cookie + Next.js 16 `src/proxy.ts` guard + editorial keypad), and initial Mobile-First Bento Dashboard shell.
- Phase 1.5 (Completed): Profile & Budget APIs (`profile_settings`, `/api/profile` with strict base64/SVG-safe validation, atomic `/api/budget` `topup` & `set`, `<canvas>` `320x320` WebP/JPEG compressor, JSON 401 API hardening).
- UI Craft Overhaul & Phase 1.5b Polish (`feat/ui-craft-overhaul`, Completed):
  - **5-Layer Z-Depth & True Portaled Center Modals**: Explicit layering (Canvas `0` -> Content `10` -> Speed-Dial Backdrop `z-[90]` -> Split Dock & Expanding Rail `z-[100]` -> Portaled `CenterModal` / `BottomSheet` via `createPortal(..., document.body)` at `z-[999]`), eliminating transform/perspective clipping inside `TiltCard` and `DashboardStage`.
  - **Zero-Scroll Single-Screen `/pin`**: `h-[100dvh] overflow-hidden` layout balanced for `360×740` and `390×844` with zero scroll, velvet brand medallion, spring PIN dots, and `56px` sculpted ceramic keys.
  - **Optically Centered Curved-Notch Dock + Directional Tab Transitions**: Inactive tab icons & labels optically centered inside the `66px` Dark Burgundy pill; floating Blush/Rose-Gold Active Orb synced cleanly over the concave U-notch; `NavDirectionContext` + `src/app/template.tsx` for directional horizontal slide transitions between tabs; tighter above-the-fold Hero rhythm on `/`.
  - **Expanding Frosted Vertical Glass Speed-Dial Rail**: `+` rotates 45° into `×` over a portaled `z-[90]` dim backdrop, expanding a smoked dark-burgundy frosted glass vertical capsule rail upward with left-aligned floating porcelain labels (`Atur Modal`, `Catat Order`, `Catat Belanja`, `Scan Struk AI` with `Segera` tag) wired via `'noura:open-budget'` and `/?modal=budget`.
  - **Keyboard-Safe & Sheet-Safe Dock**: `useKeyboardOpen` (`visualViewport` + editable focus) + `DockVisibilityContext` smoothly hide the dock on keyboard/modal open.
- Phase 2 (Next / Pending): Full CRUD Belanja (Struk + Item), Katalog Bahan /pcs, Order & Laba Bersih
- Phase 3 (Pending): Gemini AI Receipt Scanner + PWA Manifest/SW + Vercel Production Polish

## Decisions Locked
- Auth: 6-digit PIN via HttpOnly signed cookie (30 days), verified in `src/proxy.ts` (Next.js 16 convention; JSON 401 `{ error: "Unauthorized" }` for `/api/*`, redirect `/pin` for pages).
- DB: Neon Serverless Postgres (ap-southeast-1) + Drizzle ORM (`drizzle-orm/neon-http`).
- Framework: Next.js 16 (App Router) + Tailwind CSS v4 + TypeScript + `framer-motion` (`LazyMotion` strict `domMax` + `m.*`).
- Typography & Theme: `Cormorant Garamond` (normal + italic) + `Plus Jakarta Sans`, Blush-Ivory cotton canvas + Dark Burgundy Velvet `#3E0911` / `#5B0F1B` + Sculpted Ceramic surfaces (no pure `#000000`), `tabular-nums` on all IDR/percentages.
- Assets ready: `public/images/logo.png`, `public/images/owner-avatar.jpg`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/apple-touch-icon.png`.
