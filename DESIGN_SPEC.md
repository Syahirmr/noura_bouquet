# DESIGN_SPEC.md — Noura Bouquet (Mobile-First Soft Editorial)

## Viewport & Layout
- Mobile-first container: `max-w-md mx-auto min-h-[100dvh] pb-24` (looks native on phones, centered clean column on desktop).
- Navigation: Sticky translucent Bottom Navigation Bar (4 tabs: Beranda, Belanja, Bahan, Order) + center Quick Action (`+`) triggering a smooth Bottom Sheet Drawer. NO desktop left sidebar.

## Locked Color Palette
- Canvas Background: `#FCF8F9` (Warm Blush White)
- Card Surface: `#FFFFFF` (Pure White) with 1px border `#F3D7DC` and subtle shadow `0 4px 20px -4px rgba(91,15,27,0.06)`
- Ambient Glow / Soft Tint: `#F3D7DC` (Pale Pink)
- Secondary Badge / Pill Fill: `#F5C7D0` (Piggy Pink)
- Muted Border / Hairline Accent: `#D98D9A` (Warm Rose Gold)
- Primary CTA / Active State: `#5B0F1B` (Burgundy) -> subtle gradient to `#3E0911` on primary CTA/Hero accents
- Primary Text (NO pure `#000000`): `#3E0911` (Dark Burgundy)
- Secondary Text / Captions: `#7A565D` (Muted Plum)
- Positive/Profit accent: `#1F6E4A` on `#EAF6F0` pill; Danger/Low budget: `#9E1C2E` on `#FDECEF` pill.

## Typography
- Display/Brand/Greeting: `Cormorant Garamond` or `Playfair Display` (serif, via `next/font/google`)
- UI & Numbers: `Plus Jakarta Sans` (sans-serif, via `next/font/google`)
- MANDATORY: Apply `tabular-nums` (`font-variant-numeric: tabular-nums`) on ALL IDR currency figures and percentages.

## Anti-AI-Slop Constraints
- FORBIDDEN: neon/purple gradients, pure `#000000` text, heavy drop shadows, emoji spam in nav/labels, card-soup (max 2 metric cards per row).
- Allowed smooth gradients ONLY: soft radial Pale Pink (`#F3D7DC`) ambient glow inside Hero Card and subtle `#5B0F1B` -> `#3E0911` on primary CTA buttons.
- Radius: Bento cards `rounded-[24px]`, inner chips/buttons `rounded-2xl`, pills `rounded-full`.
- Interactive tap targets minimum `44px x 44px`.