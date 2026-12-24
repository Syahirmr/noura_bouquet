# DESIGN_SPEC.md — Noura Bouquet (Creative Art Direction Brief)

## Creative Mandate (Anti-AI-Slop)
You have FULL creative freedom to elevate Noura Bouquet from a flat generic template into an unforgettable, tactile, luxury floral-studio mobile app made for a real person (`Bebezaa.`).
Do NOT build another timid "white card on pale white background with Lucide icons in pastel circles" dashboard. Think like a senior Apple Design Award / boutique editorial product designer.

## Brand Palette Anchor (Use With Rich Contrast & Depth)
- Pale Pink `#F3D7DC`, Piggy Pink `#F5C7D0`, Warm Rose Gold `#D98D9A`, Burgundy `#5B0F1B`, Dark Burgundy `#3E0911`, Warm Ivory/Blush `#FCF8F9`, Crisp White `#FFFFFF`.
- Use real tonal contrast and atmospheric depth (e.g., rich Dark Burgundy velvet/satin hero centerpiece OR layered luminous glass/ceramic surfaces, subtle cotton-paper SVG noise texture, delicate custom botanical line-art watermarks, specular top-edge highlights, and deep realistic multi-layer shadows). Never use pure `#000000` or generic neon purple gradients.

## Tangible Motion & Spatial Feel (Must Be Felt & Seen)
Make the app feel genuinely alive, responsive, and tactile at 60–120fps (GPU-only `transform`, `opacity`, `filter`/`clip-path` sparingly; respect `prefers-reduced-motion`):
- Interactive 3D tactile tilt + subtle light-sheen/glare on the main Hero Card (pointer/touch-responsive perspective tilt with smooth spring return).
- Animated spring number counters (`tabular-nums`) for primary currency metrics & animated SVG progress ring.
- Scroll-linked spatial depth (`useScroll` + `useTransform`) so the header/hero responds smoothly as the user scrolls.
- Real swipe-to-dismiss spring Bottom Sheets (`drag="y"` via `LazyMotion` with `domMax`) and fluid morphing Bottom Dock transitions.
- Subtle ambient life (e.g., delicate botanical accent sway / luminous aura pulse) without causing visual noise or jank.

## Non-Negotiable UX & Engineering Guardrails
1. **Zero Face Overlap:** Owner photo (`owner-avatar.jpg` / custom avatar) MUST stay crystal clear—never place floating badges or pills over the face. Keep the IG/WA-style tappable Note Bubble perched cleanly above/beside the avatar with breathing room.
2. **Keyboard-Safe Bottom Nav:** Detect mobile virtual keyboard open (`window.visualViewport` shrink + input/textarea focus) and smoothly hide/slide down the Bottom Dock so it NEVER floats on top of the keyboard or covers forms.
3. **2-Second Clarity for Non-Technical Users:** Immediate visual hierarchy (Sisa Modal, Total Belanja, Laba Bersih — zero duplicate figures).
4. **High Performance & Self-Contained Assets:** Craft bespoke inline SVG botanical illustrations, textures, and micro-details locally. Do NOT hotlink unstable/heavy external image URLs or install heavy 3D WebGL libraries (Three.js). Keep `npm run build` fast and light.
5. **Security & Existing Features Intact:** Preserve PIN Gate (`src/proxy.ts`), Zod v4 validation, `/api/profile` (compressed avatar/note/name), and `/api/budget` (top-up/set).
## Signature Navigation — Curved-Notch Split Floating Dock
- Layout: Floating Split Dock at bottom (`max-w-md` centered, keyboard-safe & sheet-safe):
  1. Left/Main (`flex-1`): **4-Tab Curved-Notch Dock** (`Beranda`, `Belanja`, `Bahan`, `Order`) in rich **Dark Burgundy (`#3E0911`)**.
  2. Right: Dedicated circular **Quick Action `+` Orb** (`56px`, satin Burgundy-to-Rose-Gold accent or matching dark burgundy tactile pill) opening the Quick Action Bottom Sheet.
- Curved-Notch Mechanics (GPU-Only, Smooth Spring):
  - Top edge of the Dark Burgundy dock has a smooth concave U-shaped cutout (transparent so canvas peeks through) that glides smoothly to the active tab position.
  - Use a GPU-accelerated sliding wide SVG cutout (`translateX` inside `overflow-hidden rounded-[26px]`) synced with the floating circular **Active Orb** (`#F5C7D0` -> `#D98D9A` luminous blush-rose-gold fill, `#3E0911` crisp icon, soft glow) that pops slightly above the concave cradle with matching spring physics.
  - Inactive icons inside the dark bar use soft Pale Pink (`rgba(243, 215, 220, 0.62)`) and elevate smoothly when selected.