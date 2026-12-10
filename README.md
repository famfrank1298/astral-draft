# Animaestro — Blue & Gold Anime Squad Draft

> A ground-up reverse-engineering and premium rebuild of [animaid.fun](https://animaid.fun/) featuring an original blue-and-gold design system, Four-Star Celestial Orb branding, pre-match Shonen roster filtering with saved defaults, an expanded 85-anime / 635-character database, real-time 1v1 multiplayer + offline Pass-and-Play, and an installable Progressive Web App.

- **Live App (GitHub Pages):** https://famfrank1298.github.io/astral-draft/
- **Repository:** https://github.com/famfrank1298/astral-draft

---

## Key Features

- **Full Functional Parity with `animaid.fun`**:
  - **Solo Blind Draft**: 8 rounds, 8 Core Positions (`Captain`, `Vice Captain`, `Support`, `Scout`, `Strategist`, `Assassin`, `Ace`, `Vanguard`), `1 Fate Rewrite` reroll, `Series Link` (+1/+2/+3), `Dynamic Duos` (+3/+4/+5), `Ultra` 99-Power overrides, `ELITE PICK` / `LIMIT BREAK` / `ULTRA` / `DYNAMIC DUO` reveal animations, sequential results reveal with `Skip Reveal`, and Web Share / clipboard export.
  - **Daily Draft**: Deterministic `America/Los_Angeles` date-seeded 8-character puzzle (FNV-1a + Mulberry32) seeded from your chosen anime pool, 0 rerolls, $8! = 40{,}320$ permutation Optimal Lineup solver, Optimal Efficiency `%`, exact optimal slot count, and Daily Streak tracking.
  - **1v1 Multiplayer Arena**: 5-phase competitive mode (`Lobby` → `1-of-3 Power Position` → `9-round Simultaneous Draft` → `1-of-3 Ascension` (24 perks) → `1-of-3 Disruption` (14 debuffs) → `Decoy Siphon` & Matchup Scoreboard), Forfeit, Rematch, and Match History — playable **guest-friendly online** (via the included Cloudflare Durable Objects WebSocket worker) or **100% offline via Local Pass-and-Play** with privacy handoff screens.
- **Pre-Match Anime Selection & Saved Defaults**:
  - Required pre-match pool builder before every mode with instant search, Shonen-only / genre / era filters, alphabetical or character-count sort, collapsible category accordions, minimum pool-size enforcement, and versioned `localStorage` saved defaults + quick-start links.
- **Expanded Shonen Catalog & Uniform Portraits**:
  - Preserves all **385 original characters across 60 anime** with exact original stats, rarities, and Dynamic Duos.
  - Adds **25 Shonen anime × 10 top main characters each** (**250 new characters** -> **85 anime / 635 characters total**) calibrated in [SCORING.md](./SCORING.md).
  - All 635 portraits are locally bundled as uniform `360×480` WebP images (preferring iconic transformations such as Gohan Beast, Ultra Instinct Goku, Gear 5 Luffy, and Baryon Mode Naruto, or base form when none exists) with zero third-party hotlinking.
- **Blue-and-Gold Design System & Installable PWA**:
  - Original **Four-Star Celestial Orb** SVG icon across logo, favicon, splash screen, and maskable PWA icons (zero heart icons).
  - Mutable Web Audio API sound effects, `prefers-reduced-motion` support, `360px` mobile-first ergonomics, Workbox offline caching + one-tap `"Download All Portraits for Offline"`, `"Update ready"` prompt, and native Android/Chrome install + iOS Safari Add to Home Screen guide.

---

## Screenshots

| Desktop Home (`1280×800`) | Mobile Home (`360×780`) |
| --- | --- |
| ![Home Desktop](docs/screenshots/home-desktop.png) | ![Home Mobile](docs/screenshots/home-mobile.png) |

| Pre-Match Anime Selection (`1280×800`) | Solo Results (`360×780`) |
| --- | --- |
| ![Anime Select Desktop](docs/screenshots/anime-select-desktop.png) | ![Solo Results Mobile](docs/screenshots/solo-results-mobile.png) |

| Daily Draft Results (`1280×800`) | 1v1 Multiplayer Arena (`360×780`) |
| --- | --- |
| ![Daily Results Desktop](docs/screenshots/daily-results-desktop.png) | ![Multiplayer Mobile](docs/screenshots/multiplayer-mobile.png) |

---

## Lighthouse Audit Results (Production Build)

Measured against `npm run preview` (`http://localhost:4173/`) using `lighthouse@11`:

| Category | Score |
| --- | --- |
| **Performance** | **99** |
| **Accessibility** | **100** |
| **Best Practices** | **100** |
| **PWA** | **100** |

---

## Tech Stack & Justifications

| Library / Tool | Purpose & Justification |
| --- | --- |
| **React 19 + TypeScript** | Functional component architecture with strict static typing across character schemas, scoring rules, and WebSocket payloads. |
| **Vite 8** | Fast HMR dev server, route-level code splitting, and lean production bundling with base-path support for GitHub Pages. |
| **React Router DOM** | Client-side routing across `/`, `/games`, `/select/:mode`, `/games/draft`, `/games/draft/results`, `/daily`, and `/games/draft/multiplayer`. |
| **Tailwind CSS v4 + CSS Variables** | Rapid utility styling paired with semantic blue-and-gold design tokens in `src/styles/tokens.css`. |
| **Framer Motion** | Smooth, reduced-motion-aware overlays for `ELITE PICK`, `LIMIT BREAK`, `ULTRA`, and `DYNAMIC DUO` reveals (lazy-loaded off the critical path). |
| **Lucide React** | Crisp tree-shaken geometric UI & position icons with zero heart icons. |
| **vite-plugin-pwa (Workbox)** | Generates the web app manifest, precaches app shell & assets, applies `CacheFirst` runtime caching for all 635 portraits, and surfaces update prompts. |
| **Vitest + React Testing Library** | Fast unit tests for pure game logic (`src/engine/*`) and UI integration tests (`src/__tests__/ui.test.tsx`). |
| **Cloudflare Workers + Durable Objects (`worker/`)** | Serverless WebSocket rooms (`DraftRoom`) and matchmaking (`Matchmaker`) for guest-friendly 1v1 online multiplayer. |

---

## Documentation

- [ANALYSIS.md](./ANALYSIS.md) — Phase 1 reverse-engineering report of `https://animaid.fun/`
- [DESIGN.md](./DESIGN.md) — Blue-and-gold tokens, Four-Star Celestial Orb rationale, typography & accessibility guidelines
- [SCORING.md](./SCORING.md) — Attribute rubric and calibration methodology for the 250 expanded Shonen characters
- [PARITY.md](./PARITY.md) — Feature-by-feature parity & acceptance checklist

---

## Setup & Scripts

```bash
# Install dependencies
npm install

# Run local dev server
npm run dev

# Validate dataset schema & portrait existence
npm run validate:data

# Run linter, unit/UI tests, and production build
npm run lint
npm test
npm run build

# Preview production build locally
npm run preview
```

### Optional: Deploying the Online Multiplayer Worker
Offline Pass-and-Play 1v1 works out of the box with zero backend configuration. To enable online room codes & quick match:

```bash
cd worker
npm install
npx wrangler deploy
```

Set `VITE_MULTIPLAYER_WS_URL` (e.g., as a GitHub Repository Variable) to your deployed `wss://<worker>.workers.dev` URL before building.

---

## Project Structure

```text
├── .github/workflows/
│   ├── ci.yml                 # Lint, Vitest, dataset validation, production build
│   └── deploy.yml             # Automated GitHub Pages deployment from main
├── docs/screenshots/          # Mobile & desktop QA screenshots
├── public/
│   ├── characters/            # 635 uniform 360x480 WebP portraits
│   ├── icons/                 # 180px, 192px, 512px, maskable-512px PNG icons
│   └── favicon.svg            # Four-Star Celestial Orb SVG favicon
├── scripts/
│   ├── generate-dataset.mjs   # Merges verbatim originals + 25 Shonen expansions
│   ├── fetch-portraits.mjs    # Fetches transformation/base portraits & resizes via sharp
│   ├── generate-pwa-icons.mjs # Generates PNG PWA icons from SVG
│   └── validate-dataset.mjs   # Schema, Duo, Shonen-10, and image existence validator
├── src/
│   ├── __tests__/             # Unit & React Testing Library test suites
│   ├── components/            # Layout, FourStarOrb, CharacterCard, PositionSlotCard, RevealOverlays
│   ├── context/               # DraftConfigContext (anime selection & saved defaults)
│   ├── data/dataset.json      # 85 anime & 635 character records
│   ├── engine/                # Pure scoring, daily seeding/solver, pool, and multiplayer logic
│   ├── pages/                 # Home, GamesHub, AnimeSelect, SoloDraft, SoloResults, DailyDraft, Multiplayer
│   ├── styles/tokens.css      # Blue & gold design tokens
│   ├── types/game.ts          # Shared TypeScript interfaces
│   └── utils/sfx.ts           # Mutable Web Audio API synthesizer
└── worker/                    # Cloudflare Workers + Durable Objects WebSocket backend
```

---

## License

[MIT](./LICENSE) © 2026 Frank Mensah
