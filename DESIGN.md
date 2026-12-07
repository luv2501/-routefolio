# Design System Specification (`DESIGN.md`) — `Routefolio.`

**Version:** `1.1 (M3.1 Component & Token Finalization)` · **Design Benchmark:** `planning/previews/landing-page.html` & `planning/previews/login-signup.html`

## 1. Brand Identity & Approved Assets
- **Brand Wordmark:** `Routefolio.` *(always includes trailing period)*
- **Tagline:** `Carving routes, creating memories.`
- **Official SVG Logo (`routefolio-brand-assets/`):** Flowing R-monogram with destination dot (`viewBox="0 0 80 80"`, `logo-mark-black.svg` `#151515`, `logo-mark-white.svg` `#FFFFFF`). **Geometry must never be altered or redesigned.**
- **Local Design Archive:** All approved offline previews, fonts, photos, attributions, and screenshots live in `planning/`.

## 2. Typography (Two Approved Google Fonts Only via `next/font/google`, SIL OFL)
- **Display & Wordmark:** `Bricolage Grotesque` (`600`, `700`) — Headings (`H1–H3`) and `Routefolio.` wordmark only.
- **Body, UI & Numerals:** `Plus Jakarta Sans` (`400`, `500`, `600`, `700`) — All body text, navigation, buttons, forms, labels, dashboards, and `font-variant-numeric: tabular-nums` on prices/dates/timings.
- **Eyebrow Standard:** `Plus Jakarta Sans`, `12px` mobile / `13px` desktop, weight `600`, `letter-spacing: 0.10em`, uppercase, natural word spacing (zero manual letter spaces), color `#B45324` (light) / `#E08A5E` (dark).

## 3. Color Palette — Deccan Forest & Limestone (WCAG 2.1 AA Verified)

| Semantic Token | Light Mode | Dark Mode | Contrast / Role |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#FAF8F4` (Warm Ivory) | `#0F1412` | Primary page background |
| `--bg-surface` | `#FFFFFF` | `#161E1B` | Cards, inputs, navbar, auth panel |
| `--bg-muted` | `#F1EFE9` | `#1F2924` | Tab tracks, secondary wells |
| `--border-subtle` / `--border-strong` | `#E2DED4` / `#C9C2B4` | `#32403A` / `#485C53` | `1px` crisp structural & hover borders |
| `--skeleton-bg` | `#EAE6DC` | `#2A3832` | Loading skeleton blocks (`1px` subtle border edge) |
| `--text-primary` | `#161A18` (Ink Black) | `#F4F2EC` | Headings & primary copy (`>15:1`) |
| `--text-muted` | `#525C56` | `#B8C2BC` | Subtitles, attributions, hints (`>= 6.5:1` light, `>= 8.2:1` dark) |
| `--primary` / `--primary-fg` | `#173F35` / `#FFFFFF` | `#4FB396` / `#0F1412` | Primary buttons & light hero H1 (`11.6:1` / `6.6:1`) |
| `--secondary` / `--secondary-fg` | `#E6EDE9` / `#173F35` | `#1E332C` / `#D7ECE4` | Soft Sage active tabs & `Demo Only` badges (`9.8:1`) |
| `--accent` / `--accent-fg` | `#B45324` / `#FFFFFF` | `#E08A5E` / `#161A18` | Eyebrows & warm highlights (`4.74:1` / `6.45:1`) |
| `--success` / `--warning` / `--danger` / `--info` | `#1D6F42` / `#A16207` / `#B91C1C` / `#1D4ED8` | `#4ADE80` / `#FACC15` / `#F87171` / `#60A5FA` | Always paired with explicit text labels |

- **Official Google Sign-In Button:** Always preserves official 4-color `'G'` SVG (`#EA4335`, `#4285F4`, `#FBBC05`, `#34A853`); Light `#FFFFFF` / `#1F1F1F` / `#747775` border; Dark `#131314` / `#E3E3E3` / `#8E918F` border.

## 4. Approved Layout & Copy Lock
- **Aesthetic Rules:** Editorial travel magazine + calm SaaS workspace; `1px` borders instead of heavy shadows; max `12px` (`rounded-xl`) border radius; **zero** gradients, glassmorphism, AI sparkle icons, or promotional OTA clutter; restrained transitions (`150–300ms ease-out`, respects `prefers-reduced-motion`).
- **Locked Landing Copy (`/`):**
  - Eyebrow: `THE ART OF EXPLORING INDIA`
  - Hero Heading: `Go somewhere. Make it yours.` *(Light mode color `#173F35`)*
  - Hero Description: `Personalized journeys. Thoughtful trip plans. One place to plan it all.`
  - Primary CTA: `Plan my trip`
  - Destinations Eyebrow / Heading: `DISCOVER INDIA` / `Somewhere worth going.`
  - AI Intro Heading / CTA: `Less planning. More exploring.` / `Start AI trip planner`
  - 3-Step Guide: `Three calm steps from idea to trip plan.` (`1. Pick a place or a budget` -> `2. Shape your trip plan` -> `3. Browse stays, travel & maps`)
- **Locked Auth Copy (`/login`):**
  - Split card with Munnar tea-road photography (`planning/images/munnar-tea-fields-auth.jpg`, CC0, swappable in M3 via `HERO_AUTH_IMAGE`), subtle bottom dark gradient, `"Carving routes, creating memories."` + `"Discover India. Plan your trip. Make memories."`
  - Collapsed-by-default `Try a demo account` box with Soft Sage `Demo Only` badge and **`"Get demo code"`** action.
- **Global Copy Standard:** Always use **`"Trip Plan"`** instead of `"Itinerary"` in customer-facing text; keep language simple, friendly, and jargon-free; include transparent stay-and-travel-only budget notes and sandbox labels.

## 5. Finalized UI Component System (`frontend/src/components/ui/`)
- **Primitives & Icons:** Built with Radix UI (`@radix-ui/react-dialog`, `dropdown-menu`, `select`, `tooltip` — MIT), Lucide Icons (ISC), and strict Tailwind CSS tokens.
- **Radius & Borders:** `6px` (`rounded-md`) for buttons, inputs, and selects; `8px` (`rounded-lg`) for cards, dropdowns, and feedback states; `12px` (`rounded-xl`) maximum for modals and hero frames; `rounded-full` reserved for semantic status pills and circular icon buttons.
- **Buttons & Inputs:** High-contrast `.rf-focus` `2px` outline ring; `Button` supports `primary`, `secondary`, `accent`, `outline`, `ghost`, `danger`, and official `google` variants plus `isLoading` (`aria-busy`). `Field` + `Input` / `Textarea` connect accessible labels, hints, and `role="alert"` error text.
- **Cards & Pricing Disclosures:** Editorial destination cards use `p-5` body padding, `aspect-[4/3]` pre-sized local JPEGs with responsive `sizes` and `unoptimized: true` (preserving Vercel Hobby transform quota at `₹0`), explicit sample metadata (`nights`, `adults`), `tabular-nums`, and photographer attributions.
- **Loading, Empty & Error States:** Skeletons use `--skeleton-bg` for visibility in both themes (`prefers-reduced-motion` compliant); `LoadingState`, `EmptyState`, and `ErrorState` use calm, traveller-friendly copy free of technical jargon.
- **Development-Only Component Preview:** `/dev/design-system` showcases all tokens and primitives in light/dark themes and calls `notFound()` in production (`NODE_ENV === "production"`).

## 6. Approved Component Library References (License Verified)
`shadcn/ui` (MIT), `Radix UI` (MIT), `Lucide Icons` (ISC), `Origin UI` patterns (MIT), `Tailark` (MIT), `Kiranism Next Shadcn Dashboard Starter` patterns (MIT), `assistant-ui` patterns (MIT), `mapcn` (MIT), `Medusa` checkout patterns (MIT), `React Bits` free components only if restrained (`MIT + Commons Clause`; Pro excluded).
