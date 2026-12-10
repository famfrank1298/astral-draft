# Animaestro — Character Scoring & Calibration Methodology (`SCORING.md`)

> **Phase 5C Deliverable** — Explains how all **250 expanded Shonen characters** (25 new Shonen anime × top 10 main characters each) were scored and calibrated against the **385 original characters** extracted from `https://animaid.fun/`.

---

## 1. Non-Negotiable Preservation Rule

Every character with `source: "original"` (`385` characters across `60` anime) retains **100% of its exact original attributes** (`leadership`, `power`, `utility`, `speed`, `iq`, `defense`), `rarity`, and `dynamicDuos` without modification, rounding, or rebalancing.

---

## 2. Original Dataset Baseline & Calibration Anchors

Across the `385` original characters, the 6 attributes (`1–99`) follow a role-focused, universe-normalized scale rather than raw cross-verse power scaling:

| Attribute | Original Min | Original Max | Original Mean | Design Interpretation |
| --- | --- | --- | --- | --- |
| **Leadership** | 1 | 99 | 77.5 | Command authority, inspiring allies, captaincy |
| **Power** | 1 | 99 | 83.7 | Peak offensive/athletic/destructive impact within series |
| **Utility** | 1 | 99 | 78.6 | Support, healing, versatility, tools, technical playmaking |
| **Speed** | 1 | 99 | 79.7 | Mobility, reaction tempo, blitzing/stealth pace |
| **IQ** | 1 | 99 | 81.5 | Battle IQ, tactical planning, deduction, adaptability |
| **Defense** | 1 | 99 | 79.3 | Durability, guarding, endurance, defensive anchoring |

### Representative Calibration Anchors (Original Dataset)
- **Non-powered / Sports Shonen** (*Blue Lock*: Isagi Yoichi `L80/P45/U88/S70/I98/D40`, Rin Itoshi `L75/P72/U82/S88/I95/D65`, Jinpachi Ego `L99/P5/U50/S5/I99/D10`):
  - Relevant athletic/tactical stats scale into `75–98`, while literal destructive `Power` sits lower (`40–89` for sports strikers/aces, `25–55` for pure coaches/managers) so tactical/speed/defense slots stay competitive without inflating physical combat stats.
- **Peak Human / Swordplay / Martial Arts** (*Attack on Titan* Levi `L93/P85/U45/S95/I90/D78`, *Baki* / *Tokyo Revengers*):
  - Elite human martial artists sit around `82–95` Power/Speed and `78–94` Defense, reserving `96–99` Power for mythic or superhuman peaks.
- **Tactical / Non-Combat Masterminds** (*Death Note* L `L85/P20/U60/S25/I99/D20`, *Dr. Stone* Senku `L92/P5/U95/S20/I99/D15`):
  - High `IQ` (`94–99`), `Leadership` (`86–96`), and `Utility` (`88–97`), balanced by low `Power`/`Defense` (`20–58`).
- **Flagship Shonen Protagonists & Pinnacle Legends** (*Naruto* `L92/P98/U90/S90/I70/D90`, *Luffy* `L99/P95/U70/S88/I60/D95`, *Goku* `L80/P99/U55/S98/I55/D97`):
  - Peak stats (`93–99`) paired with authentic character flaws (e.g., impulsive brawlers have `58–74` IQ; pure strikers have `50–68` Utility).

---

## 3. Attribute Scoring Rubric (1–99)

| Tier | Range | Meaning |
| --- | --- | --- |
| **Mythic / Defining** | `95–99` | Series pinnacle or unmatched archetype exemplar (e.g., Seijuro Akashi Leadership `99`, Kenshiro Power `98`, Norman IQ `99`) |
| **Elite** | `88–94` | Top-tier captain, ace, tactician, or speedster within their verse |
| **Strong / Proficient** | `78–87` | Dependable starter / high-performing specialist |
| **Average / Functional** | `65–77` | Competent contributor with clear ceiling |
| **Weakness / Non-Focus** | `45–64` | Explicit vulnerability (e.g., glass-cannon defense, low combat power for managers) |
| **Non-Combatant / Liability** | `1–44` | Pure support/coach with negligible direct combat power |

---

## 4. Expansion Roster Design (25 New Shonen Anime × 10 Characters = 250)

All 25 new additions are **Shonen** series spanning Classic, Golden Era, Modern New-Gen, Dark, Supernatural, and Sports Shonen:

1. **Sports Shonen (50 chars)**: *Haikyu!!*, *Kuroko's Basketball*, *Slam Dunk*, *Hajime no Ippo*, *Eyeshield 21*
2. **Classic Battle Shonen (40 chars)**: *Rurouni Kenshin*, *Inuyasha*, *Saint Seiya*, *Fist of the North Star*
3. **Golden Era & Tactical Battle Shonen (70 chars)**: *D.Gray-man*, *Katekyo Hitman Reborn!*, *Magi: The Labyrinth of Magic*, *World Trigger*, *Toriko*, *Claymore*, *Noragami*
4. **Supernatural & Dark Shonen (50 chars)**: *Shaman King*, *The Promised Neverland*, *Seraph of the End*, *Zatch Bell!*, *Food Wars!: Shokugeki no Soma*
5. **New-Gen Shonen (40 chars)**: *Mashle: Magic and Muscles*, *Undead Unluck*, *Sakamoto Days*, *Wind Breaker*

### Ultra Rarities & Dynamic Duos Added
- **7 Expanded Ultra Rarities** (proportional to the original `19 / 385` ≈ `4.9%` rate vs `7 / 250` = `2.8%`, keeping Ultra rare and exciting):
  - *Shoyo Hinata* (`Scout`), *Tetsuya Kuroko* (`Support`), *Ippo Makunouchi* (`Ace`), *Kenshin Himura* (`Assassin`), *Kenshiro* (`Vanguard`), *Sinbad* (`Captain`), *Norman* (`Strategist`).
- **26 Expanded Dynamic Duos** using the exact original bonus tiers (`Linked: +3`, `Iconic: +4`, `Dynamic: +5`) for signature pairs (e.g., Hinata & Kageyama, Kuroko & Kagami, Toriko & Komatsu, Andy & Fuuko, Sakamoto & Shin, Emma & Norman).

---

## 5. Automated Schema Validation

`scripts/validate-dataset.mjs` runs on every `npm run build` and CI check, verifying:
- Unique anime IDs/titles and unique character IDs.
- All 6 stats are integers in `[1, 99]`.
- Every `source: "expanded"` anime has `isShonen: true` and `characterCount === 10`.
- Every `dynamicDuos[].partnerId` resolves to an existing character and never self-references.
- `rarity` objects only reference valid `CorePosition` values.
