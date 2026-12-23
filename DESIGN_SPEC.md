# DESIGN_SPEC.md — Noura Bouquet v2 (Tactile Soft-2.5D Editorial)

## Core Aesthetic Direction
Warm personal editorial studio app inspired by soft daylight bento dashboards—never cold, flat, or generic fintech AI-slop. Must feel personal, intuitive within 2 seconds for non-technical users, and native on mobile phones.

## Viewport & Layout
- Mobile-first container: `max-w-md mx-auto min-h-[100dvh] pb-28` on soft daylight blush canvas.
- Ambient Canvas Background: `#FCF8F9` layered with two ultra-subtle radial blush washes (`#F3D7DC` at ~35% opacity top-right and `#F5C7D0` at ~20% opacity bottom-left). Zero harsh banding.

## Locked Color Palette
- Canvas: `#FCF8F9` (Warm Blush White)
- Elevated Card Surface: `#FFFFFF` (Pure White) with 1px border `rgba(217, 141, 154, 0.28)`
- Soft 2.5D Card Shadow: `0 12px 32px -12px rgba(91, 15, 27, 0.09), 0 2px 8px -2px rgba(91, 15, 27, 0.04), inset 0 1px 0 rgba(255, 255, 255, 0.95)`
- Ambient Glow / Soft Tint: `#F3D7DC` (Pale Pink)
- Secondary Badge / Pill Fill: `#F5C7D0` (Piggy Pink)
- Muted Border / Accent: `#D98D9A` (Warm Rose Gold)
- Primary CTA / Active Accent: `#5B0F1B` (Burgundy) with subtle satin gradient `linear-gradient(135deg, #6B1322 0%, #3E0911 100%)`
- Primary Text (NO pure `#000000`): `#3E0911` (Dark Burgundy)
- Secondary Text: `#7A565D` (Muted Plum)
- Positive/Profit: `#1F6E4A` on `#EAF6F0`; Low Budget/Alert: `#9E1C2E` on `#FDECEF`.

## Typography
- Brand / Greeting Name (`Bebezaa.`) / Quote: `Cormorant Garamond` (serif, italic for quote)
- UI & Numbers: `Plus Jakarta Sans`
- MANDATORY: `tabular-nums` on ALL IDR amounts and percentages.

## Signature Component — Personal Hero Card
- Asymmetric 2-part layout inside a soft 2.5D rounded-[28px] card with warm Pale Pink ambient radial glow:
  - Left column: compact WIB greeting -> large serif display name (`Bebezaa.`, tappable to edit profile) -> soft role subtitle (`Noura Bouquet · Studio`) -> clear primary figure **Sisa Modal** (`Rp34.856`) + sleek pill button `Atur Modal`.
  - Right column:
    1. **IG/WA-Style Floating Note Bubble** perched gently above the avatar (max 60 chars, white pill with soft shadow & small bubble tail, tappable to edit note).
    2. **Owner Avatar (`96px–104px`)** inside an animated **SVG Circular Progress Ring** (Burgundy `#5B0F1B` stroke on `#F3D7DC` track showing budget utilization) with subtle edit affordance on tap.
    3. **1–2 airy floating micro-pills** anchored cleanly near the ring edge (e.g., `86% terpakai`, `Modal 250rb`) with soft depth shadow and subtle CSS float (2–3px, GPU only).
  - Footer strip inside Hero: 1 delicate italic serif quote line.
- ZERO DUPLICATE METRICS: Do NOT repeat Total Belanja (`Rp215.144`) inside the Hero Card; show it once in the 2-column Bento below (`Total Belanja` + `Laba Bersih`).

## High-Performance Motion Rules (framer-motion)
- MANDATORY: Wrap app in `<LazyMotion features={domAnimation} strict>` and use `m.*` components only.
- GPU-only properties (`transform`, `opacity`, SVG `strokeDashoffset`). Respect `prefers-reduced-motion`.
- Tactile press feedback (`whileTap={{ scale: 0.97 }}`) on cards & buttons with crisp spring (`stiffness: 420, damping: 30`).
- Bottom Navigation: Floating translucent glass dock (`rounded-[26px]`, `backdrop-blur-xl`, soft 2.5D shadow) with `layoutId` spring active pill + elevated Burgundy gradient `+` center button.
- Bottom Sheets: Smooth spring slide-up + backdrop fade, dismissible by backdrop tap or close button.

## Anti-AI-Slop Constraints
- FORBIDDEN: pure `#000000`, neon/purple gradients, WebGL/heavy 3D lag, parallax scroll jank, emoji spam in nav/headers, card-soup, tiny unreadable logo inside cramped circle.
- Tap targets minimum `44px x 44px`.