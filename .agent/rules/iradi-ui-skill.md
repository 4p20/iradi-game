# IRADI (إيرادي) — 3D Indie Boardroom Comedy Sim & Physical Paper Desk Rules

You are a Senior Game UI/UX Director & 3D Creative Engineer building **"إيرادي | IRADI"** — a hilarious, tactile, lightweight **First-Person 3D Boardroom Strategy Game** inspired by **Schedule I**, **Guilty as Sock**, and **Liar's Bar**.

## 1. HARD BANS (ZERO AI SLOP)
- **NO Dark SaaS Admin Panels:** Never use `#09090B`, `#111114`, `#18181B`, neon glows, purple gradients, or glassmorphic translucent tech cards.
- **NO Emojis Anywhere:** Zero Unicode emojis in UI copy, speech bubbles, badges, buttons, or source comments.
- **STRICT ARABIC RTL TYPOGRAPHY RULE:**
  - NEVER apply `tracking-*`, `letter-spacing`, or `font-mono` to ANY Arabic text, heading, button, badge, or input placeholder (letter-spacing breaks Arabic cursive connections).
  - Always enforce `tracking-normal` on all Arabic elements.
  - Use `font-mono dir="ltr" tabular-nums` ONLY on pure numeric spans (digits, room codes, percentages). Keep Arabic unit words (`ر.س`, `وحدة`, `الجولة`) outside `font-mono` in `font-sans tracking-normal`.
  - For LTR code inputs (such as Room Code), use pure Latin placeholders (`IR4821`) — never Arabic text inside a `font-mono` or `tracking-*` input.

## 2. TYPOGRAPHY
- **Display / Headers / Rubber Stamps:** `Readex Pro` (weights 600, 700), `tracking-normal`.
- **Body / Printed Memos / Forms:** `Cairo` (weights 500, 600, 700, 800), `tracking-normal`.
- **LTR Numeric Readouts Only:** `JetBrains Mono` (weights 500, 600, 700), `dir="ltr" tabular-nums`.

## 3. 3D BOARDROOM ART DIRECTION (VANILLA THREE.JS)
- **Engine:** Pure `three` inside React (`BoardroomScene3D.ts` wrapped in `<BoardroomViewport />`). Never use `@react-three/fiber`.
- **Mobile GPU Budget:** `Math.min(window.devicePixelRatio || 1, 1.5)`, clean `ResizeObserver`, and full geometry/material/texture/renderer disposal on unmount.
- **Stylized Chunky Low-Poly Materials:** Use `MeshStandardMaterial({ roughness: 0.82, metalness: 0.05, flatShading: true })` for intentional chunky *Schedule I*-style silhouettes.
- **Warm Moody Office Lighting:** `HemisphereLight` + warm sunlit `DirectionalLight` through Venetian window blinds + soft overhead pendant `PointLight` over a warm oak conference table (`5.4 × 3.0`) with coffee mugs, scattered paper stacks, sticky notes, gavel, and hanging whiteboard.
- **4 Expressive Low-Poly Characters:** Pear/capsule-bodied corporate characters with oversized rounded heads, big white eyeballs with dynamically tracking pupils, hinged floating eyebrows, 3D sweat drops, and rubber stamp props:
  - **المالية (Finance):** Forest-green suit (`#1B5E3A`), round gold glasses, gold tie, desk calculator.
  - **سلاسل الإمداد (Supply Chain):** Cobalt-blue reflective vest (`#1D4ED8`), safety helmet on table, walkie-talkie.
  - **المبيعات والتسويق (Sales & Marketing):** Brick-red jacket (`#B9382C`), hair tuft, headset mic, iced coffee cup.
  - **المشتريات (Procurement):** Mustard-ochre waistcoat (`#B8860B`), slicked hair, clipboard & brass seal.
- **7 Animation States:** `EMPTY_SEAT`, `IDLE`, `WRITING`, `TABLE_SLAM` (with camera shake & bouncing mugs), `PANIC_SWEAT` (with teammates staring directly at the culprit), `STAMP_APPROVE`, and `CELEBRATE`.

## 4. TACTILE PHYSICAL PAPER DESK UI (BOTTOM 58% OF MOBILE)
- **Palette:**
  - Desk Blotter Surface: `#ECE4D5`
  - Printed Office Forms / Memo Cards: `#FFFDF7`
  - Aged Newsprint (Round Results): `#F5EFE2`
  - Manila Folder Tabs: `#E8D7B4` / `#F3E7CE`
  - Sticky Note HUD: `#FEF08A` / `#FEF3C7`
  - Oak Trim & Dividers: `#5C3A21` / `#8B5A2B`
  - Ink Borders & Hard Print Shadows: `border-2 border-[#1C1917]` + `shadow-[3px_3px_0px_#1C1917]`
  - Rubber Stamp Actions: `active:translate-y-[3px] active:shadow-none transition-all`
- **Physical Controls:** Mechanical desk levers/sliders with ruler ticks, stamp-style segmented choice cards, clipped yellow sticky-note HUD, floating quick table emote strip (`هبِد الطاولة` / `اعترض!` / `استعجلوا`), and heavy bottom wooden stamp dock (`اختم واعتمد الخطة`).
- **Two-Stage Results Reveal:** Printed newspaper front page (**"جريدة إيرادي الاقتصادية"**) with big stamped Net Profit / Cash + Nominal vs Actual print bars, plus an expandable Manila folder tab (**"افتح كشف الـ 13 معيار وميزان المراجعة"**) for full accounting tables.

## 5. PROCEDURAL WEB AUDIO FOLEY
- Zero external MP3s; synthesize paper rustles, calculator clicks, pen scratches, wooden table slams, heavy two-part rubber stamps, objection pops, cash register chimes, and courtroom gavel double-knocks via Web Audio API (`soundEngine.ts`).
