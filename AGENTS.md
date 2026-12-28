# AGENTS.md — Noura Bouquet Ops & Finance PWA

## Stack
- Next.js (App Router, src/), TypeScript (strict), Tailwind CSS, lucide-react, zod
- DB: Neon Serverless Postgres (`@neondatabase/serverless`) + Drizzle ORM (`drizzle-orm/neon-http`)
- Auth: 6-digit PIN Gate -> HttpOnly signed cookie (HMAC-SHA256 via Web Crypto API for Edge/Node compatibility)
- AI OCR (Phase 3): `@google/genai` server-side route only

## Hard Engineering Rules
1. NEVER read `node_modules/`, `.next/`, or `package-lock.json`.
2. NEVER expose `APP_PIN`, `DATABASE_URL`, `SESSION_SECRET`, or `GEMINI_API_KEY` to client components (`NEXT_PUBLIC_*` forbidden for secrets).
3. All money stored in PostgreSQL as `integer` (IDR, no floating point).
4. `qty` on receipt items MUST be nullable (`integer`); `unit_price` calculated safely (`qty && qty > 0 ? Math.round(totalPrice / qty) : null`) to prevent `Infinity`/`NaN`.
5. Validate all API/Server Action payloads with `zod`.
6. Follow `DESIGN_SPEC.md` strictly (Mobile-First, Anti-AI-Slop).
7. Fail-Fast: Max 2 retries on the same error, then STOP and report exact error.

## Branch & Environment Guardrail
- All feature work, experiments, and fixes MUST happen on `staging` (never develop directly on `master`). Promote to `master` only after verification on Vercel Preview, then switch local back to `staging`.
- Keep local `.env.local` pointed strictly at Neon `testing` and testing external webhooks (never production URLs/sheets).
- Keep `.neon` gitignored so local CLI branch state is never committed.

## Commands
- Push schema: `npm run db:push`
- Seed DB: `npm run db:seed`
- Build check: `npm run build`

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Phase 1 Learnings (DO NOT REGRESS)
- Next.js 16.5.3 uses src/proxy.ts (NOT middleware.ts). Keep cacheComponents disabled in 
ext.config.ts so orce-dynamic pages compile cleanly.
- Zod v4 is installed; use Zod v4-compatible error/schema APIs.
- For /api/* routes in src/proxy.ts, return JSON 401 when unauthenticated (do not HTML-redirect API calls).

## Non-Negotiable Pillars (ALL PHASES)
1. **High Performance**: Always use LazyMotion + domAnimation (m.*) for framer-motion; animate GPU-only properties (	ransform, opacity); always client-compress user-uploaded images (<= 320x320 WebP/JPEG via <canvas>) before sending to API; keep Server Components as default.
2. **Clean Architecture**: Keep components small, modular, strictly typed (zero ny), clear visual hierarchy for non-technical users, zero duplicate metrics.
3. **Security First**: Validate every API payload with Zod v4; enforce auth in src/proxy.ts (JSON 401 for /api/*, redirect /pin for pages); reject image/svg+xml and enforce strict MIME + byte-size caps on uploaded image data URIs; never expose secrets to client bundles.

## Phase 1.5 Learnings (DO NOT REGRESS)
- NEVER place position: fixed docks, backdrops, or modals inside transformed or will-change-transform wrappers (	emplate.tsx, TiltCard, DashboardStage). Always render them via createPortal(..., document.body) with the 5-layer Z-stack (z-0 canvas, z-10 content, z-[90] speed-dial backdrop, z-[100] dock/rail, z-[999] center modals/sheets).
- Keep `BottomNav` mounted once in `src/app/layout.tsx` (never inside `template.tsx` or `AppShell`) so its portal and `ResizeObserver` never remount on tab switches.
- src/app/template.tsx must reset scroll to top on route entry and clear inline transform / will-change-transform after slide completion.
- drizzle-orm/neon-http is stateless HTTP: do NOT use interactive db.transaction(...); execute sequential queries with proper Zod validation and cleanup on partial failure.
- Anti-flash tab navigation: delay `loading.tsx` fade-in (`220ms` CSS delay), start directional CSS route glide at `opacity: 0.42` (`240ms`, `backwards` fill, zero lingering `transform`), and keep `experimental.staleTimes.dynamic` enabled in `next.config.ts` so cached tab switches are instant while mutations invalidate via `revalidatePath()` + `router.refresh()`.
- Gemini OCR resilience & camera safety: use rolling aliases + multi-model fallback (`gemini-flash-latest` -> `gemini-flash-lite-latest` -> `gemini-3.5-flash` -> `gemini-3.1-flash-lite`) retrying only on HTTP `404`/`429`/`503`, log only `{ model, httpStatus, apiStatus }` (never API keys/base64), and always stop `MediaStream` tracks (`track.stop()`) on viewfinder capture/close/unmount.
- Dynamic Theme & Client-Bundle Guardrail: always use semantic `--theme-*` CSS variables or `@theme inline` tokens in `globals.css` for new UI accents (avoid hardcoded burgundy hexes), and keep `src/lib/theme-utils.ts` strictly client-safe (ZERO DB/server imports).
- PWA Manifest & Theme Cache Guardrail: NEVER intercept or cache `/manifest.webmanifest` or `/api/theme*` inside `public/sw.js`.
- Client-Safe Domain Helpers Guardrail: keep `src/lib/pricing-utils.ts`, `src/lib/po-utils.ts`, and `src/lib/unit-utils.ts` strictly client-safe (ZERO DB/server imports).
- Crucial Action & Modal Safety Guardrail: guard every destructive or financial-impact action with `ConfirmActionModal` (ZERO `window.confirm()`, ZERO swipe-to-delete on transaction cards) and keep `closeOnBackdrop = false` on form modals.
- Small-Screen Mobile Ergonomics (360px–375px): maintain symmetrical Velvet action rows, `.scroll-fade-x` on horizontal rails, `pb-32` dock clearance in `AppShell`, and full `prefers-reduced-motion` support.
