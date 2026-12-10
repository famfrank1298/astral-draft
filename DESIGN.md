# Animaestro — Design System & Visual Identity (`DESIGN.md`)

> **Phase 3 Deliverable** — Original Blue-and-Gold visual system, Four-Star Celestial Orb iconography, typography scale, accessibility targets, and mobile-first layout architecture.

---

## 1. Brand Name & Iconography Rationale

- **Brand Name**: **Animaestro** — a blend of *Anime* and *Maestro*, framing the player as the tactical commander orchestrating an elite 8- or 9-slot anime roster.
- **Icon Motif (Replacing All Hearts)**: **The Four-Star Celestial Orb** — a radiant royal-gold spherical relic cradled inside a sapphire cosmic ring, housing four crisp **four-pointed astral sparks** in a balanced diamond-arc constellation.
  - **Why this fits**: Honors classic anime iconography (the four-star sphere motif) while embodying *Limit Break* ascensions, *Fate Rewrite*, and our blue-and-gold palette.
  - **Consistent usage**: App navbar logo, SVG favicon, 192px/512px/maskable PWA app icons, Apple Touch Icon, loading splash emblem, Draft Grade medallions, and Reroll (`Fate Rewrite`) token indicators. **Zero heart icons** appear anywhere in branding or gameplay (`Support` uses a crisp `Sparkles` / `Crosshair` / `Wand2` medical-crest / celestial-ward glyph rather than `💚`).

---

## 2. Color Tokens (CSS Variables)

All colors are defined in `src/styles/tokens.css` and consumed across components and Tailwind utilities.

### Surfaces & Backgrounds (Deep Navy → Royal Sapphire)
| Token | Hex | Usage |
| --- | --- | --- |
| `--bg-abyss` | `#050914` | Root viewport canvas |
| `--bg-navy` | `#0A1229` | Primary elevated panels & header |
| `--bg-royal` | `#101D42` | Card interiors & modals |
| `--bg-indigo-tint` | `#16285A` | Interactive hover/selected surfaces |
| `--border-subtle` | `rgba(147, 197, 253, 0.16)` | Default hairline dividers |
| `--border-gold` | `rgba(245, 196, 81, 0.45)` | Active/selected/synergy highlights |

### Gold Accents & Gradients
| Token | Hex | Usage |
| --- | --- | --- |
| `--gold-400` | `#F5C451` | Primary brand accent, active borders, badges |
| `--gold-300` | `#FDE68A` | Highlight text, numerical power callouts |
| `--gold-500` | `#D99B26` | Pressed states, metallic gradient anchor |
| `--gold-gradient` | `linear-gradient(135deg, #FDE68A 0%, #F5C451 48%, #C88412 100%)` | Primary CTAs & Legendary/Ultra crests |

### Text & Semantic Colors (WCAG AA Verified)
| Token | Hex | Contrast on `#0A1229` | Usage |
| --- | --- | --- | --- |
| `--text-primary` | `#F8FAFC` | `17.3:1` | Headings, character names, primary copy |
| `--text-secondary` | `#CBD5E1` | `11.8:1` | Subtitles, stat labels, descriptions |
| `--text-muted` | `#94A3B8` | `6.5:1` | Metadata, helper text (all >= 4.5:1 AA) |
| `--text-on-gold` | `#071026` | `11.4:1` | Dark navy ink on gold CTA buttons |
| `--semantic-success` | `#34D399` | `9.8:1` | Confirmations, wins, Series Link active |
| `--semantic-warning` | `#FBBF24` | `10.9:1` | Pool warnings, timer alerts |
| `--semantic-danger` | `#FB7185` | `6.7:1` | Validation errors, Disruptions, forfeit |
| `--tier-ultra` | `#E0F2FE` / `#FDE68A` | — | Iridescent sapphire-gold Ultra frame |
| `--tier-s-plus` | `#FB923C` | — | Solar amber Limit Break aura |
| `--tier-s` | `#38BDF8` | — | Celestial cyan Elite Pick aura |

---

## 3. Typography Scale

Paired via Google Fonts (`index.html` with `display=swap` and clean fallbacks):
- **Display / Headings**: `'Cinzel', Georgia, serif` (or `'Chakra Petch'` for tactical numeric badges) — regal, sharp anime-crest authority for titles and grades (`h1`, `h2`, Rank badges).
- **UI & Body**: `'Plus Jakarta Sans', system-ui, sans-serif` — crisp, legible at `12px–18px` on mobile screens.
- **Numeric / Codes**: `'JetBrains Mono', monospace` — tabular-nums for Power counters, percentages, and 6-character room codes.

---

## 4. Layout, Spacing, Touch Targets & Motion

- **Mobile-First Breakpoints**: Designed at `360px` width first (`100dvh`, `env(safe-area-inset-*)`, `overflow-x: hidden`), scaling cleanly through `640px` (`sm`), `768px` (`md`), and `1280px` (`xl`).
- **Touch Targets**: All buttons, anime selection rows, filter pills, and draft position slots enforce `min-height: 44px` (`48px–56px` for primary actions).
- **Thumb-Reachable Primary Actions**: On mobile, the Anime Selection screen pins a sticky bottom action bar (`Selected X anime / N chars` + `Start Draft →`), and the Draft Board uses a bottom-anchored sticky confirm/cancel bar (`Tap again to confirm` / `Cancel`) + 2-column slot grid.
- **Motion System**:
  - Transitions: `150ms` micro-hover, `260ms cubic-bezier(0.16, 1, 0.3, 1)` card lock/modal reveal, `1850ms–2400ms` dramatic overlays (`ELITE PICK`, `LIMIT BREAK`, `ULTRA`, `DYNAMIC DUO`).
  - Wrapped in `@media (prefers-reduced-motion: reduce)` and Framer Motion `<MotionConfig reducedMotion="user">` so users preferring reduced motion see instant, non-flashing transitions.
