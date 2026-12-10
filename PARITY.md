# Animaestro — Functional Parity & Feature Verification Checklist (`PARITY.md`)

> Maps every feature, mechanic, and mode observed on `https://animaid.fun/` (documented in `ANALYSIS.md`) plus all newly requested enhancements.

## 1. Original Functional Parity

| Area / Feature | Original Behavior (`animaid.fun`) | Rebuild Implementation (`Animaestro`) | Status |
| --- | --- | --- | --- |
| **Core Positions (8)** | Captain, Vice Captain, Support, Scout, Strategist, Assassin, Ace, Vanguard with exact attribute weights | Exact weight tables in `src/engine/positions.ts` & `calculateBasePower` | **PASS** |
| **Power Positions (9)** | Juggernaut, Guardian, Battle Genius, Wildcard, Specialist, Prodigy, Apex, One Man Army, Decoy | Exact formulas + 1pt/2pt weights + Wildcard 3-stat roll + Decoy siphon (`+1/+2/+3`) | **PASS** |
| **Original Roster (385 chars / 60 anime)** | 385 characters with exact `stats`, `rarity`, and `dynamicDuos` | Preserved verbatim (`source: "original"`) in `src/data/dataset.json` + validated by Vitest | **PASS** |
| **Ultra Rarities** | `rarity.type === "Ultra"` matching `position` forces Power `99` & Grade `U`, immune to Disruptions | Implemented in `isUltraMatch`, `calculateBasePower`, `applyDisruption` | **PASS** |
| **Pick Grade Thresholds** | `U`, `S+` (>=95), `S` (>=90), `A+` (>=85), `A` (>=80), `B+` (>=75), `B` (>=70), `C` (>=60), `D` (>=50), `F` (<50) | Exact thresholds in `getPickGradeFromPower` | **PASS** |
| **Team Grades (Solo)** | `Legendary` (>=750), `S` (>=704), `A` (>=656), `B` (>=592), `C` (>=528), `D` (<528) | Exact thresholds in `getTeamGrade` | **PASS** |
| **Series Link Synergy** | Same-anime picks (`>=2`) gain `+1`, `+2`, or `+3` (`Math.min(count - 1, 3)`), capped at `99` | Implemented in `applyTeamSynergies` | **PASS** |
| **Dynamic Duos** | Symmetric pair detection (`Linked: +3`, `Iconic: +4`, `Dynamic: +5`) + 2400ms reveal overlay | Implemented in `findPendingDynamicDuo`, `applyTeamSynergies`, `DynamicDuoOverlay` | **PASS** |
| **Solo Draft** | 8 rounds, no duplicate characters, 1 `Fate Rewrite` reroll, desktop drag-drop + mobile tap-confirm, PB tracking | Implemented in `src/pages/SoloDraftPage.tsx` | **PASS** |
| **Solo Results** | Sequential slot reveal (`Skip Reveal` button), New Record badge, Team Grade, Total/Avg Power, Draft MVP, Share Draft | Implemented in `src/pages/SoloResultsPage.tsx` | **PASS** |
| **Daily Draft** | Pacific date (`America/Los_Angeles`), FNV-1a + Mulberry32 deterministic draw, 0 rerolls, 8! Optimal solver, Efficiency %, Streak | Implemented in `src/engine/daily.ts` & `src/pages/DailyDraftPage.tsx` | **PASS** |
| **Multiplayer (5 Phases)** | Lobby -> 1 of 3 Power Position -> 9 rounds (1 reroll + roll lock) -> 1 of 3 Ascensions (24) -> 1 of 3 Disruptions (14) -> Decoy siphon -> Matchup points + Total Power tiebreak, Forfeit, Rematch, Match History | Implemented in `src/engine/multiplayer.ts`, `src/pages/MultiplayerPage.tsx`, and `worker/src/index.ts` | **PASS** |
| **Multiplayer Accessibility** | Original gated behind email/password sign-in | Guest-friendly online rooms/quick-match (Cloudflare Durable Objects) + instant offline Pass-and-Play 1v1 | **PASS** |

---

## 2. New Features & Design Requirements

| Requirement | Implementation | Status |
| --- | --- | --- |
| **Blue & Gold Design System** | CSS variables in `src/styles/tokens.css`, `Cinzel` + `Plus Jakarta Sans` + `JetBrains Mono`, WCAG AA contrast | **PASS** |
| **Original Brand & Icon** | Renamed **Animaestro**; **Four-Star Celestial Orb** SVG replaces all hearts across logo, favicon, PWA icons, splash | **PASS** |
| **Uniform Character Portraits** | Locally bundled `360x480` WebP portraits in `public/characters/` (transformation-preferring, else base; zero hotlinking) | **PASS** |
| **Pre-Match Anime Selection** | `/select/:mode` gate before Solo, Daily, and Multiplayer with search, Shonen/category/era filters, sort, collapsible groups, sticky bar, min-pool enforcement | **PASS** |
| **Saved Defaults** | Versioned `localStorage` persistence (`Save as My Default`, `Load My Defaults`, `Reset Default`, quick-start links) | **PASS** |
| **Expanded Shonen Database** | +25 Shonen anime × top 10 main characters each (`+250` chars -> `85` anime / `635` total chars), calibrated in `SCORING.md` | **PASS** |
| **PWA & Mobile-First** | Manifest, Service Worker (`prompt` update banner), offline portrait pack pre-caching, `beforeinstallprompt` + iOS Safari instructions, `360px` mobile-first layout | **PASS** |
| **Mutable SFX** | Synthesized Web Audio API SFX with persistent mute toggle in header | **PASS** |
