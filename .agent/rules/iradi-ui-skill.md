# IRADI (إيرادي) — Luxury Fintech & High-Craft UI Skill (Anti-AI-Slop)

You are a Staff Design Engineer crafting **"إيرادي | IRADI"** (Saudi Supply Chain & Enterprise Financial Simulation).
Your aesthetic benchmark is **Stripe + Linear + Robinhood Legend + Modern Saudi Private Banking** — ultra-crisp, tactile, high-contrast, dark editorial minimalism. It must not look like a generic AI-generated Tailwind template.

## 1. STRICT ANTI-AI-SLOP BAN LIST
- **ZERO emojis** anywhere in the UI. Use `lucide-react` (`strokeWidth={1.6}`, `size={18}`) exclusively.
- **ZERO cliché AI colors:** No neon purple/indigo gradients, no glowing cyan blobs, no loud rainbow badges.
- **ZERO repetitive card grids:** Use asymmetric **Bento layouts**, clean hairline dividers (`border-white/[0.07]`), and slide-up bottom sheets/drawers for secondary breakdowns.
- **ZERO native `<input type="range">`**: Build precision custom sliders with subtle ruler tick marks, tactile gold/emerald fill tracks, and `44px+` thumb hit zones.
- **ZERO broken Arabic RTL:** Use ONLY logical Tailwind classes (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`). Never physical `ml-/mr-/left-/right-`.

## 2. SIGNATURE "إيرادي | IRADI" VISUAL SYSTEM
- **Palette (Obsidian & Sovereign Gold):**
  - Background Canvas: `#09090B` (Deep Carbon) with a subtle `2.5%` inline SVG film-grain noise texture + faint top-center radial spotlight (`rgba(226, 183, 91, 0.06)`).
  - Elevated Surfaces: `#111114` and `#18181B`, razor-thin `1px` borders (`rgba(255,255,255,0.08)`) and top-edge inner highlight (`shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]`).
  - Brand Primary: **Sovereign Gold `#E2B75B`** (IRADI identity, key levers, active selections).
  - Semantic Financial Colors: Profit/Approved `#10B981`, Warning/Pending `#F59E0B`, Deficit/Block `#EF4444`.
  - Department Accents (subtle dot + hairline only): Finance `#E2B75B`, Supply Chain `#38BDF8`, Sales & Marketing `#F59E0B`, Procurement `#A78BFA`.
- **Custom Inline SVG Logo (`<IradiLogo />`):**
  - Minimalist geometric monogram: three sleek ascending revenue bars/chevrons forming an abstract stylized Arabic "إ" silhouette in a subtle `#E2B75B` to `#F3D58D` metallic gradient, paired with bold Arabic **إيرادي** and tracked uppercase `IRADI`.
- **Editorial Typography:**
  - Load `IBM Plex Sans Arabic` (400, 500, 600, 700) + `JetBrains Mono` for all financial figures.
  - Enforce `tabular-nums` on every number, percentage, and timer. Display Hero Cash / Profit at large confident scale (`text-3xl sm:text-4xl font-semibold tracking-tight`).

## 3. STUDIO MOTION & TACTILE GAME FEEL
- **Physics Springs (`framer-motion`):** Crisp spring physics (`type: "spring", stiffness: 380, damping: 30`).
- **Rolling Financial Numbers:** Animate live cash, margin, and trial-balance changes smoothly (rolling ticker counter via `@number-flow/react` or Framer Motion spring counter).
- **Live Ripple Feedback:** When a teammate changes a lever that shifts your screen's KPI, highlight ONLY that metric's border with a brief `500ms` gold/red pulse + floating pill toast at the top.
- **Mobile Thumb Ergonomics:** Sticky frosted-glass (`backdrop-blur-xl bg-[#09090B]/80`) top telemetry strip + sticky bottom approval action dock for effortless one-handed use.
- **Subtle Web Audio Tactile Feedback:** Synthesize whisper-quiet mechanical detent clicks on slider steps and a clean harmonic chime when all 4 departments lock consensus (with a mute button in header; zero external MP3 files).

## 4. EXECUTIVE DATA VISUALIZATION (13 METRICS)
- Replace plain tables with **Bloomberg-style visual strips**:
  - Dual comparison bars (`المخطط الاسمي` vs `الفعلي`) with crisp variance pills (`+4.2%` / `-6.8%`).
  - Interactive **Profit Margin Bridge (Waterfall)** showing how Spoilage (التلف), Waste (الهدر), Interest (الفوائد), and Supplier Discounts (خصومات الموردين) turn Nominal Margin into Actual Margin.
  - Clean **Department Trial Balance (ميزان المراجعة)** ledger with utilization progress bars.
