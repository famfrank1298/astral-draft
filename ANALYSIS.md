# AnimAid (`https://animaid.fun/`) — Reverse-Engineering & Architecture Analysis

> **Phase 1 Deliverable** — Captured on 2026-12-10 via live browser exploration and static bundle inspection of `https://animaid.fun/`.

---

## 1. Tech Stack & Framework

- **Framework & Bundler**: Next.js (App Router, React Server/Client Components) compiled with **Turbopack**.
- **UI & Styling**: React + **Tailwind CSS** (utility classes + CSS keyframes for card aura/chrome animations) + inline SVG icons.
- **State Management**: Component-local React state (`useState`, `useMemo`, `useRef`, `useEffect`), `sessionStorage` (`anime-draft-result` handoff between `/games/draft` and `/games/draft/results`), and Firebase listeners for persistent/live state.
- **Backend / Persistence / Auth**: **Firebase**
  - **Firebase Auth**: Email/password authentication (`/login`, `/signup`) gating Multiplayer, Friends (`/friends`), Profile (`/profile/me`), and cloud-saved Solo High Scores & Daily Streaks.
  - **Cloud Firestore**:
    - `users/{uid}` (`dailyStreak`, `lastDailyWinDate`)
    - `users/{uid}/draftHighScores/blindDraft` (Solo Draft PB)
    - `users/{uid}/draftMatchHistory/{code-gameNumber}` (last 8 multiplayer results)
    - `dailyDraftProgress/{uid}-{YYYY-MM-DD}` (Daily Draft resume/completion state)
    - `draftQueue/{uid}` (Open matchmaking queue)
    - `draftMatches/{code}` + subcollections `playerStates/{uid}` and `roundReveals/{uid}`
  - **Firebase Realtime Database**: `draftQueuePresence/{uid}` (`onDisconnect().remove()` presence check for open matchmaking).
- **Hosting & Analytics**: Vercel (indicated by Vercel Analytics script references and Next.js `/_next/image` optimization).
- **Audio**: None observed (`<audio>` count = 0; no Web Audio synthesis in inspected chunks).

---

## 2. Data Model & Dataset Extraction

The entire character roster is bundled client-side as a static TypeScript/JS array (`385` characters across `60` anime series).

### Character Schema
```ts
interface OriginalCharacter {
  id: string;           // kebab-case unique slug (e.g. "naruto-uzumaki")
  name: string;
  anime: string;        // Exact series title (used for Series Link grouping)
  imageUrl?: string;    // Single portrait path (e.g. "/draft/naruto/naruto.png")
  imageUrls?: string[]; // Variant portrait list (used by Riki Nendou)
  stats: {
    leadership: number; // 1–99
    power: number;      // 1–99
    utility: number;    // 1–99
    speed: number;      // 1–99
    iq: number;         // 1–99
    defense: number;    // 1–99
  };
  rarity?: {
    type: "Ultra";
    position: CorePosition; // Forces Power = 99 & Grade = "U" when placed here
  };
  dynamicDuos?: Array<{
    partnerId: string;
    tier: "Linked" | "Iconic" | "Dynamic"; // +3, +4, or +5 Power
    revealImageUrl: string;
  }>;
}
```

### Extracted Original Dataset Inventory
- **Total Characters**: `385` (extracted verbatim from `chunks__1e27--kic6lql.js`).
- **Total Anime**: `60` series.
  - **20 characters each (8 anime)**: Bleach, Demon Slayer, Dragon Ball, Fairy Tail, Hunter x Hunter, My Hero Academia, Naruto, One Piece.
  - **10–19 characters each (9 anime)**: Jujutsu Kaisen (19), Attack on Titan (18), Black Clover (16), Fire Force (15), Fullmetal Alchemist: Brotherhood (14), Seven Deadly Sins (14), JoJo's Bizarre Adventure (13), One Punch Man (12), Chainsaw Man (10).
  - **2–8 characters each (24 anime)**: Soul Eater (8), Solo Leveling (5), Cyberpunk: Edgerunners (4), Dandadan (4), Fate (4), Frieren: Beyond Journey's End (4), Re:Zero (4), Akame ga Kill! (3), Blue Lock (3), Gintama (3), High School DxD (3), Neon Genesis Evangelion (3), Spy x Family (3), Tokyo Revengers (3), Baki (2), Berserk (2), Blue Exorcist (2), Death Note (2), Gurren Lagann (2), Hell's Paradise (2), No Game No Life (2), Overlord (2), That Time I Got Reincarnated as a Slime (2), The Disastrous Life of Saiki K. (2), Vinland Saga (2).
  - **1 character each (18 anime)**: Assassination Classroom, Classroom of the Elite, Code Geass, Cowboy Bebop, Dr. Stone, Gachiakuta, Kaiju No. 8, Kingdom, Mob Psycho 100, Monster, Mushoku Tensei, Nippon Sangoku, Sailor Moon, Sword Art Online, The God of High School, The Misfit of Demon King Academy, Tokyo Ghoul, Yu Yu Hakusho.
- **Ultra Rarities (`19` characters)**:
  - Minato Namikaze (`Scout`), Tsunade (`Support`), Monkey D. Luffy (`Captain`), Roronoa Zoro (`Vice Captain`), Kaido (`Vanguard`), Sosuke Aizen (`Strategist`), Jugram Haschwalth (`Vice Captain`), Orihime Inoue (`Support`), Son Goku (`Ace`), Hit (`Assassin`), L (`Strategist`), Erwin Smith (`Captain`), Hawks (`Scout`), Saitama (`Ace`), Killua Zoldyck (`Assassin`), Lelouch Lamperouge (`Strategist`), Josuke Higashikata (`Support`), Albedo (`Vanguard`), Simon (`Ace`).
- **Dynamic Duos**: `54` characters define bidirectional/paired links across `Linked` (+3), `Iconic` (+4), and `Dynamic` (+5) tiers.
- **Stat Averages across the 385 characters**: Leadership `77.5`, Power `83.7`, Utility `78.6`, Speed `79.7`, IQ `81.5`, Defense `79.3` (range `1–99`; Riki Nendou is a `1` across all 6 stats as a comedic outlier paired with Kusuo Saiki's `+5` Dynamic link).

---

## 3. Core Mechanics & Exact Formulas

### 3.1 Core Positions (8 Slots — All Modes)
| Position | Icon | Exact Attribute Weights |
| --- | --- | --- |
| **Captain** | 👑 | 80% Leadership, 10% IQ, 10% Power |
| **Vice Captain** | ⚔️ | 60% Leadership, 20% Power, 15% IQ, 5% Defense |
| **Support** | 💚 | 70% Utility, 20% IQ, 10% Defense |
| **Scout** | 👁️ | 60% Speed, 30% IQ, 10% Utility |
| **Strategist** | 🧠 | 80% IQ, 15% Leadership, 5% Utility |
| **Assassin** | 🗡️ | 60% Speed, 35% Power, 5% Utility |
| **Ace** | 🔥 | 65% Power, 20% Speed, 10% Defense, 5% IQ |
| **Vanguard** | 🛡️ | 70% Defense, 25% Power, 5% Leadership |

### 3.2 Power Positions (9th Slot — Multiplayer Only)
Each player chooses **1 of 3** randomly offered Power Positions before Round 1:
- **Juggernaut**: `50% Power + 40% Defense + 10% Speed` (1 matchup pt)
- **Guardian**: `40% Defense + 30% Utility + 20% Leadership + 10% Power` (1 matchup pt)
- **Battle Genius**: `40% IQ + 25% Power + 25% Speed + 10% Utility` (1 matchup pt)
- **Wildcard**: Average of **3 random distinct attributes** rolled once when committed (1 matchup pt)
- **Specialist**: `55% highest + 45% 2nd highest + min(3, floor((2nd - 3rd) / 5))` (1 matchup pt)
- **Prodigy**: `60% (6-stat average) + 40% (weakest stat)` (**2 matchup pts**)
- **Apex**: `45% weakest + 35% 2nd weakest + 20% 3rd weakest` (**2 matchup pts**)
- **One Man Army**: `(6-stat average) + sum(stat >= 90 ? 2 : stat >= 85 ? 1 : 0)` (**2 matchup pts**)
- **Decoy**: `max(Speed, Utility)` base, then after Disruptions siphons Power from opponent's Power Position (`85–89 => +1`, `90–94 => +2`, `95–99 => +3`, capped `[0, 99]`) (1 matchup pt)

### 3.3 Base Power, Ultra Override & Individual Grades
1. **Base Power**: `Math.min(99, Math.round(weightedSum))`.
2. **Ultra Override**: If `character.rarity?.type === "Ultra" && character.rarity.position === position`, Base Power is forced to `99` and Grade to `"U"` (immune to Disruption penalties).
3. **Individual Grade Thresholds**:
   - `U`: Ultra match
   - `S+`: `>= 95`
   - `S`: `>= 90`
   - `A+`: `>= 85`
   - `A`: `>= 80`
   - `B+`: `>= 75`
   - `B`: `>= 70`
   - `C`: `>= 60`
   - `D`: `>= 50`
   - `F`: `< 50`

### 3.4 Synergies: Series Link & Dynamic Duos
Recomputed dynamically across all placed picks after each lock:
- **Series Link**: Count characters sharing the same `anime`. If `count >= 2`, each receives `Math.min(count - 1, 3)` bonus Power (`+1` for 2, `+2` for 3, `+3` for 4+).
- **Dynamic Duo**: If both partner characters are placed on the same team, each receives their **highest** qualifying partner tier bonus (`Linked: +3`, `Iconic: +4`, `Dynamic: +5`). Note: definitions are checked symmetrically (if A lists B, both A and B receive the bonus).
- **Final Synergy Power**: `Math.min(99, basePower + seriesLinkBonus + dynamicDuoBonus)`.

### 3.5 Ascensions (24 Perks — Multiplayer Phase 4)
Offered as 3 random choices; applied post-draft to the player's own 9 picks (all increments capped at `99` and rounded with `Math.round(power * pct)`):
- *Comeback Story* (lowest-rated gains `round(0.25 * (99 - power))`, ties broken by first pick)
- *Perfect Chemistry* (`round(0.75 * (power - basePower))` extra synergy boost)
- *Elite Core* (top 3 +3%), *Second Wind* (up to 4 below 75 +4%), *Power Surge* (Power Position +8%)
- *Master Tactician* (Captain & Strategist +5%), *Balanced Formation* (within 10 of team avg +2%)
- *Underdogs* (bottom 3 +5%), *Momentum* (all >= 80 +2%), *Star Player* (single highest +8%)
- *Chain Reaction* (Series Link chars +2%, or +3% if 3+ share anime), *Command Structure* (Captain/VC/Strategist +3%)
- *Unstoppable Force* (Vanguard/Ace/Power Position +3%), *Utility Network* (Support/Scout/Strategist +3%)
- *Last Stand* (all < 70 +25%), *Dynamic Duo* (top 2 +4%), *Perfect Fit* (up to 3 >= 90 +2%)
- *Power Through Numbers* (if 0 picks >= 95, all +1.5%), *Anime Alliance* (largest same-series group >= 2 gets +3%, tie-break by group sum)
- *Anchor Point* (Vanguard +5%, Support +3%), *Strike Team* (Assassin/Scout/Ace +3%)
- *Wide Formation* (if max - min across 8 core slots <= 20, all +1.5%)
- *One for All* (Captain +1% per lower teammate, max +6%), *All for One* (Captain +1% per higher teammate, max +7%)

### 3.6 Disruptions (14 Debuffs — Multiplayer Phase 5)
Offered as 3 random choices; applied after Ascensions to the **opponent's** team (`Math.max(0, power - round(power * pct))`; `U`-grade Ultra placements remain immune at `99`):
- *Sabotage* (highest -6%), *Pressure Point* (lowest -8%), *Disrupt Formation* (Captain/VC/Strategist -3%)
- *Break the Line* (Vanguard/Ace/Power Position -3%), *Cut the Supply* (Support/Scout/Strategist -3%)
- *Target Lock* (Power Position -8%), *Anti-Synergy* (strips Series Link bonuses, recalculates from `basePower` + `Dynamic Duo` + `Ascension` without Series Link)
- *Crush Momentum* (all >= 80 -2%), *Expose Weakness* (bottom 3 -4%), *Level the Field* (top 3 -3%)
- *Isolation* (largest same-series group >= 2 -3%), *Decapitation Strike* (Captain -8%)
- *Disarm* (Assassin/Ace/Scout -3%), *Fortress Breaker* (Vanguard/Support -4%)

### 3.7 Randomness & Constraints
- No character may be drawn twice within a single draft (including the character discarded by `Fate Rewrite` / Reroll).
- Placements are permanent once confirmed.
- Solo Draft & Multiplayer allow **1 Reroll (`Fate Rewrite`)** per match; Daily Draft allows **0 Rerolls**.

---

## 4. Game Mode Breakdown

### 4.1 Solo Draft (`/games/draft` → `/games/draft/results`)
- **Player Count**: 1 player.
- **Setup Flow**: Launches directly into Round 1 of 8 with a random character (no anime pre-selection in original).
- **Turn Structure**: 8 rounds. Each round presents 1 random unseen character. Player may use `Fate Rewrite` (once per game, before selecting a position) or place the character into any open core slot (desktop drag-and-drop; mobile tap-to-select + "Tap again to confirm").
- **Overlays**: Triggers `DYNAMIC DUO` (2400ms), `ULTRA` (2100ms), `LIMIT BREAK` (`S+`, 2050ms), or `ELITE PICK` (`S`, 1850ms) overlays on lock.
- **End-of-Game & Team Grade**: Stores result in `sessionStorage("anime-draft-result")` and navigates to `/games/draft/results`:
  - `>= 750`: **Legendary**
  - `>= 704`: **S**
  - `>= 656`: **A**
  - `>= 592`: **B**
  - `>= 528`: **C**
  - `< 528`: **D**
- **Results Screen**: Sequential slot-by-slot card reveal (`850ms` normal, `1200ms` for `S`, `1500ms` for `S+`) with `⏭ Skip Reveal` button, then shows `New Record` badge (if signed in & > personal best), Grade, Team Power, Average Power, Draft MVP, `Share Draft` (Web Share API / clipboard fallback), `Draft Again`, and `Back to Games`.

### 4.2 Daily Draft (`/daily`)
- **Player Count**: 1 player (shared daily puzzle).
- **Seeding Algorithm**: Date string in `America/Los_Angeles` (`YYYY-MM-DD`) → FNV-1a 32-bit hash of `"animaid-daily-draft-${date}"` → Mulberry32 PRNG → Fisher-Yates shuffle → first `8` characters.
- **Rules Differences from Solo**:
  - **No `Fate Rewrite` rerolls**.
  - Displays `Character X / 8`, `Same Draft for Everyone`, `Guest Progress Won't Save` (for guests), and live `Current Team Power`.
  - Hovering/inspecting positions shows a `Position Breakdown` tooltip with exact percentages.
  - Cloud-saves incremental picks per round for signed-in users.
- **Win Condition / End Screen**:
  - Brute-forces all $8! = 40,320$ permutations of the 8 daily characters (including Series Link & Dynamic Duos) to compute the **Optimal Lineup**.
  - Reports **Optimal Efficiency**: `Math.round((userTotal / optimalTotal) * 1000) / 10` (e.g. `94.2% Optimal`), exact optimal slot matches (`X of 8`), side-by-side / toggleable `Reveal Optimal Lineup`, and increments `Daily Streak` on consecutive Pacific-date completions.

### 4.3 Multiplayer Draft (`/games/draft/multiplayer` → `/games/draft/multiplayer/[code]`)
- **Player Count**: 2 players (1v1). Originally gated behind Firebase email/password authentication.
- **Setup Flow**:
  - **Open Matchmaking (`Find Opponent`)**: Joins `draftQueue` + RTDB `draftQueuePresence`; pairs two connected waiting players into a generated 6-char room code (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`).
  - **Private Match**: `Create Match` (generates 6-char code) or `Join Match` (enter code).
  - **Match History Sidebar**: Displays last 8 matches (Win/Loss/Draw, position score, total power).
- **Turn Structure (5 Phases)**:
  1. **Lobby**: Both players ready up (`10s` ready window before lobby expires if unready).
  2. **Power Position Selection**: Each player picks 1 of 3 random Power Positions (`status: "power-selection"`).
  3. **9-Round Simultaneous Draft**: Both players draw independently from the pool (no duplicate characters within a player's own board), may use 1 Reroll before locking roll, lock/reveal roll, and place into 8 core + 1 Power Position (`9` rounds total).
  4. **Ascension Phase**: Pick 1 of 3 random team buffs.
  5. **Disruption Phase**: Pick 1 of 3 random opponent debuffs.
- **Win Condition & Tiebreakers**:
  - Apply Disruptions + Decoy Siphons.
  - Score each of the 8 core positions (`+1` matchup point to whichever player has higher Power in that slot; `0` on tie).
  - Compare each player's Power Position slot (`+1` or `+2` matchup points depending on whether their chosen Power Position is a 2-pt role: `Prodigy`, `Apex`, `One Man Army`).
  - Highest matchup points wins; tiebreaker is highest **Total Team Power**; if still tied, **Draw**.
  - Supports **Forfeit** (awarding instant win to opponent) and **Rematch** (`gameNumber + 1` in same room).

---

## 5. UI/UX Inventory

- **Global Shell**: Top navigation bar (`AnimAid` logo, `Play` → `/games`, `Log In` → `/login`), dark `#0a0a0f` canvas with pink/purple radial gradients and scattered blurred heart SVGs.
- **Original Heart Icon Usage (to replace completely)**:
  - `AnimAid` logo icon (`/icons/animaid.png`: anime face inside a heart).
  - Floating background SVG heart pattern across all pages.
  - `💚` emoji on the `Support` position.
- **Landing Page (`/`)**: Hero CTA, feature pills, 4-step "How It Works", Solo vs Multiplayer mode cards, "Strategy Changes Every Draft" showcase (`Fate Rewrite`, `Power Position`, `Anime Synergy`, `Ascensions`), Daily Quest CTA.
- **Games Hub (`/games`)**: Featured `Draft` card (opens "Choose Your Mode" modal: Solo vs Multiplayer) and `Daily Draft` card.
- **Draft Board Interactions**:
  - Desktop: HTML5/pointer drag-and-drop from active character card onto 8 position drop-zones.
  - Mobile: Tap position to select (`Position Selected` badge), then `"Tap again to confirm"` + `"Cancel"` bar.
  - `?` / `How to Play` rules modal.
  - Full-screen reveal overlays (`ELITE PICK`, `LIMIT BREAK`, `ULTRA`, `DYNAMIC DUO`).
- **Results Page**: Sequential reveal animation, `⏭ Skip Reveal`, `Final Draft Report`, `Share Draft`, `Draft Again`, `Back to Games`.

---

## 6. Undetermined Details & Explicit Assumptions

1. **Multiplayer Room JSX (`[code]`)**: Accessing `/games/draft/multiplayer/TEST01` unauthenticated returned HTTP `500` during SSR, so the exact visual layout of the active 1v1 room screen was not directly rendered. However, **100% of the multiplayer data model, phase machine, scoring rules, and actions** were extracted directly from `chunks__1e1gv9wm2-1gz.js` and `chunks__1e27--kic6lql.js`. We assume standard side-by-side / tabbed lineup comparison and phase modals matching the rest of the app.
2. **Landing Page Copy vs. Code**: Landing page copy says *"9 Draft Rounds"* while Solo/Daily have **8 rounds** and Multiplayer has **9 rounds** (8 core + 1 Power Position). We replicate both accurately: 8 rounds for Solo & Daily, 9 rounds for Multiplayer.
3. **Multiplayer Infrastructure Adaptation**: Original uses Firebase Auth + Firestore + RTDB gated behind email/password sign-in. Per project requirements, our rebuild replaces the login wall with **guest-friendly online multiplayer** (6-char room codes + quick match) powered by **Cloudflare Workers + Durable Objects WebSockets**, plus a **local Pass-and-Play** mode for offline play.
4. **Anime Selection & Daily Seeding**: Because our rebuild adds pre-match anime selection before every mode, Daily Draft dynamically seeds its 8-character daily sequence deterministically from the user's selected anime pool using the same FNV-1a + Mulberry32 + America/Los_Angeles date algorithm.
