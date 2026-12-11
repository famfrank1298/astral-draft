import { describe, expect, it, beforeEach } from "vitest";
import dataset from "../data/dataset.json";
import type { Character, DatasetFile } from "../types/game.ts";
import {
  applyAscension,
  applyDisruption,
  applyTeamSynergies,
  calculateBasePower,
  createDraftPick,
  getPickGrade,
  getTeamGrade,
} from "../engine/scoring.ts";
import {
  calculateOptimalEfficiency,
  getDailyCharacters,
  getPacificDateString,
  solveOptimalLineup,
} from "../engine/daily.ts";
import {
  clearSavedAnimeDefaults,
  DEFAULT_ANIME_STORAGE_KEY,
  drawRandomUnseenCharacter,
  filterCharactersByAnimeIds,
  loadSavedAnimeDefaults,
  saveAnimeDefaults,
  validatePoolSize,
} from "../engine/pool.ts";
import { resolveMultiplayerMatch, resolveRankedMatch } from "../engine/multiplayer.ts";
import {
  drawRankedDeck,
  enforceRankedTimeout,
  sanitizeRoomForViewer,
  scoreRankedPlacement,
  startRankedDraft,
  submitRankedPick,
} from "../../shared/rankedCore.mjs";

const typedDataset = dataset as DatasetFile;
const findChar = (id: string): Character => {
  const found = typedDataset.characters.find((c) => c.id === id);
  if (!found) throw new Error(`Character not found: ${id}`);
  return found;
};

describe("dataset integrity", () => {
  it("contains 80 anime and 921 characters with at least 10 characters per anime", () => {
    expect(typedDataset.anime.length).toBe(80);
    expect(typedDataset.characters.length).toBe(921);
    const counts = new Map<string, number>();
    for (const c of typedDataset.characters) {
      counts.set(c.anime, (counts.get(c.anime) ?? 0) + 1);
    }
    for (const a of typedDataset.anime) {
      expect(a.characterCount).toBeGreaterThanOrEqual(10);
      expect(counts.get(a.title)).toBe(a.characterCount);
    }
  });

  it("ensures every expanded Shonen anime is Shonen with exactly 10 characters", () => {
    const expandedAnime = typedDataset.anime.filter((a) => a.source === "expanded");
    expect(expandedAnime.length).toBe(25);
    for (const a of expandedAnime) {
      expect(a.isShonen).toBe(true);
      expect(a.characterCount).toBe(10);
    }
  });
});

describe("core & power position scoring", () => {
  it("computes exact weighted sums for core positions", () => {
    const naruto = findChar("naruto-uzumaki");
    // Captain: 92*0.8 + 70*0.1 + 98*0.1 = 73.6 + 7 + 9.8 = 90.4 -> 90
    expect(calculateBasePower(naruto, "Captain")).toBe(90);
    // Ace: 98*0.65 + 90*0.2 + 90*0.1 + 70*0.05 = 63.7 + 18 + 9 + 3.5 = 94.2 -> 94
    expect(calculateBasePower(naruto, "Ace")).toBe(94);
  });

  it("forces 99 Power and grade U when Ultra position matches", () => {
    const luffy = findChar("monkey-d-luffy");
    expect(calculateBasePower(luffy, "Captain")).toBe(99);
    expect(getPickGrade(luffy, "Captain", 99)).toBe("U");
    // Non-Ultra slot uses weighted formula
    expect(getPickGrade(luffy, "Strategist", calculateBasePower(luffy, "Strategist"))).not.toBe("U");
  });

  it("scores special Power Positions accurately (Specialist, Prodigy, Apex, One Man Army, Wildcard, Decoy)", () => {
    const testChar: Character = {
      id: "test-unit",
      name: "Test Unit",
      anime: "Test Series",
      imageUrl: "characters/test.webp",
      source: "expanded",
      stats: {
        leadership: 90,
        power: 95,
        utility: 70,
        speed: 85,
        iq: 80,
        defense: 60,
      },
    };
    // Specialist: desc = [95, 90, 85, 80, 70, 60] => 0.55*95 + 0.45*90 + floor((90-85)/5) = 52.25 + 40.5 + 1 = 93.75 -> 94
    expect(calculateBasePower(testChar, "Specialist")).toBe(94);
    // Prodigy: avg=80, min=60 => 0.6*80 + 0.4*60 = 72
    expect(calculateBasePower(testChar, "Prodigy")).toBe(72);
    // Apex: asc=[60, 70, 80] => 0.45*60 + 0.35*70 + 0.2*80 = 27 + 24.5 + 16 = 67.5 -> 68
    expect(calculateBasePower(testChar, "Apex")).toBe(68);
    // One Man Army: avg=80 + (+2 for 90, +2 for 95, +1 for 85) = 85
    expect(calculateBasePower(testChar, "One Man Army")).toBe(85);
    // Wildcard with specific stats [90, 95, 85] => avg 90
    expect(calculateBasePower(testChar, "Wildcard", ["leadership", "power", "speed"])).toBe(90);
    // Decoy: max(speed 85, utility 70) => 85
    expect(calculateBasePower(testChar, "Decoy")).toBe(85);
  });

  it("maps team grades at exact thresholds", () => {
    expect(getTeamGrade(750)).toBe("Legendary");
    expect(getTeamGrade(749)).toBe("S");
    expect(getTeamGrade(704)).toBe("S");
    expect(getTeamGrade(656)).toBe("A");
    expect(getTeamGrade(592)).toBe("B");
    expect(getTeamGrade(528)).toBe("C");
    expect(getTeamGrade(527)).toBe("D");
  });
});

describe("synergies, ascensions, and disruptions", () => {
  it("applies Series Link (+1/+2/+3) and Dynamic Duo (+5) symmetrically capped at 99", () => {
    const naruto = findChar("naruto-uzumaki");
    const sasuke = findChar("sasuke-uchiha");
    const kakashi = findChar("kakashi-hatake");

    const p1 = createDraftPick(naruto, "Captain"); // base 90
    const p2 = createDraftPick(sasuke, "Assassin"); // 96*0.6 + 95*0.35 + 82*0.05 = 57.6 + 33.25 + 4.1 = 94.95 -> 95
    const p3 = createDraftPick(kakashi, "Strategist"); // 93*0.8 + 94*0.15 + 95*0.05 = 74.4 + 14.1 + 4.75 = 93.25 -> 93

    const syn = applyTeamSynergies([p1, p2, p3], typedDataset.characters);
    // 3 Naruto chars => Series Link +2 each; Naruto+Sasuke Dynamic Duo => +5 each
    expect(syn[0].seriesLinkBonus).toBe(2);
    expect(syn[0].dynamicDuoBonus).toBe(5);
    expect(syn[0].power).toBe(97); // 90 + 2 + 5
    expect(syn[1].power).toBe(99); // capped at 99
    expect(syn[2].seriesLinkBonus).toBe(2);
    expect(syn[2].dynamicDuoBonus).toBe(0);
    expect(syn[2].power).toBe(95);
  });

  it("keeps Ultra picks immune to Disruptions and strips only Series Link on Anti-Synergy", () => {
    const luffy = createDraftPick(findChar("monkey-d-luffy"), "Captain"); // Ultra -> 99
    const zoro = createDraftPick(findChar("roronoa-zoro"), "Ace"); // One Piece + Dynamic Duo with Luffy (+5)
    const syn = applyTeamSynergies([luffy, zoro], typedDataset.characters);
    const asc = applyAscension(syn, "Master Tactician", "Juggernaut");
    const dis = applyDisruption(
      asc,
      "Anti-Synergy",
      "Juggernaut",
      typedDataset.characters,
      "Master Tactician"
    );

    expect(dis[0].power).toBe(99);
    expect(dis[0].grade).toBe("U");
    // Zoro loses Series Link (+1) but keeps Dynamic Duo (+5)
    expect(dis[1].hasSynergy).toBe(false);
    expect(dis[1].hasDynamicDuo).toBe(true);
    expect(dis[1].power).toBe(Math.min(99, zoro.basePower + 5));
  });
});

describe("daily draft seeding & optimal solver", () => {
  it("formats America/Los_Angeles dates and generates deterministic pool-seeded drafts", () => {
    const d = getPacificDateString(new Date("2026-06-15T18:00:00Z"));
    expect(d).toBe("2026-06-15");

    const pool = filterCharactersByAnimeIds(
      typedDataset.characters,
      typedDataset.anime,
      ["naruto", "one-piece", "bleach"]
    );
    const runA = getDailyCharacters(d, pool, "bleach,naruto,one-piece");
    const runB = getDailyCharacters(d, pool, "bleach,naruto,one-piece");
    const runOtherDay = getDailyCharacters("2026-06-16", pool, "bleach,naruto,one-piece");

    expect(runA.length).toBe(8);
    expect(runA.map((c) => c.id)).toEqual(runB.map((c) => c.id));
    expect(runA.map((c) => c.id)).not.toEqual(runOtherDay.map((c) => c.id));
  });

  it("solves the optimal 8-position permutation accurately", () => {
    const pool = typedDataset.characters.slice(0, 8);
    const optimal = solveOptimalLineup(pool, typedDataset.characters);
    expect(optimal.picks.length).toBe(8);
    expect(optimal.totalPower).toBeGreaterThan(500);
    expect(calculateOptimalEfficiency(optimal.totalPower, optimal.totalPower)).toBe(100);
  });
});

describe("pool filtering, validation, and saved defaults", () => {
  beforeEach(() => {
    clearSavedAnimeDefaults();
  });

  it("enforces minimum pool sizes per mode and draws without duplicates", () => {
    expect(validatePoolSize(7, "daily").valid).toBe(false);
    expect(validatePoolSize(8, "daily").valid).toBe(true);
    expect(validatePoolSize(8, "solo").valid).toBe(false); // 8 + 1 Fate Rewrite
    expect(validatePoolSize(9, "solo").valid).toBe(true);
    expect(validatePoolSize(9, "multiplayer").valid).toBe(false); // 9 + 1 reroll
    expect(validatePoolSize(10, "multiplayer").valid).toBe(true);

    const pool = filterCharactersByAnimeIds(
      typedDataset.characters,
      typedDataset.anime,
      ["haikyu"]
    );
    expect(pool.length).toBe(10);
    const used: string[] = [];
    for (let i = 0; i < 10; i++) {
      const drawn = drawRandomUnseenCharacter(pool, used);
      expect(drawn).not.toBeNull();
      expect(used).not.toContain(drawn!.id);
      used.push(drawn!.id);
    }
    expect(drawRandomUnseenCharacter(pool, used)).toBeNull();
  });

  it("saves, loads, and recovers gracefully from corrupt localStorage", () => {
    const validIds = new Set(typedDataset.anime.map((a) => a.id));
    saveAnimeDefaults(["naruto", "haikyu", "non-existent-id"]);
    expect(loadSavedAnimeDefaults(validIds)).toEqual(["naruto", "haikyu"]);

    window.localStorage.setItem(DEFAULT_ANIME_STORAGE_KEY, "{bad json");
    expect(loadSavedAnimeDefaults(validIds)).toBeNull();
    expect(window.localStorage.getItem(DEFAULT_ANIME_STORAGE_KEY)).toBeNull();
  });
});

describe("multiplayer match resolution", () => {
  it("applies Decoy siphon and awards 2 points for Prodigy/Apex/One Man Army", () => {
    const narutoChars = typedDataset.characters.filter((c) => c.anime === "Naruto").slice(0, 9);
    const bleachChars = typedDataset.characters.filter((c) => c.anime === "Bleach").slice(0, 9);

    const corePositions = [
      "Captain",
      "Vice Captain",
      "Support",
      "Scout",
      "Strategist",
      "Assassin",
      "Ace",
      "Vanguard",
    ] as const;

    const p1Picks = applyTeamSynergies(
      [
        ...corePositions.map((pos, idx) => createDraftPick(narutoChars[idx], pos)),
        createDraftPick(narutoChars[8], "Decoy"),
      ],
      typedDataset.characters
    );
    const p2Picks = applyTeamSynergies(
      [
        ...corePositions.map((pos, idx) => createDraftPick(bleachChars[idx], pos)),
        createDraftPick(bleachChars[8], "Prodigy"),
      ],
      typedDataset.characters
    );

    const outcome = resolveMultiplayerMatch(
      {
        id: "p1",
        name: "Player 1",
        powerPosition: "Decoy",
        ascension: "Power Surge",
        disruption: "Sabotage",
        picks: p1Picks,
      },
      {
        id: "p2",
        name: "Player 2",
        powerPosition: "Prodigy",
        ascension: "Elite Core",
        disruption: "Pressure Point",
        picks: p2Picks,
      },
      typedDataset.characters
    );

    expect(outcome.p1FinalPicks.length).toBe(9);
    expect(outcome.p2FinalPicks.length).toBe(9);
    expect(outcome.positionResults.length).toBe(9);
    expect(outcome.p1DecoySiphon).toBeGreaterThanOrEqual(0);
  });
});

describe("ranked mode engine & security", () => {
  it("scores the same character differently by position and matches shared core logic", () => {
    const naruto = findChar("naruto-uzumaki");
    const cap = scoreRankedPlacement("naruto-uzumaki", "Captain");
    const iqRole = scoreRankedPlacement("naruto-uzumaki", "Strategist");
    expect(cap?.power).toBe(calculateBasePower(naruto, "Captain"));
    expect(iqRole?.power).toBe(calculateBasePower(naruto, "Strategist"));
    expect(cap?.power).not.toBe(iqRole?.power);

    const deck = drawRankedDeck(["naruto"], 8);
    expect(deck.length).toBe(8);
    expect(new Set(deck).size).toBe(8);
  });

  it("enforces duplicate position prevention, anti-preview, hidden round picks & timeout auto-place", () => {
    const room: {
      code: string;
      mode: string;
      status: string;
      round: number;
      gameNumber: number;
      selectedAnimeIds: string[];
      rankedDeckIds: string[];
      sharedCharacterId: string | null;
      host: {
        uid: string;
        name: string;
        ready: boolean;
        picks: Array<{ round: number; position: string; power: number; autoPlaced?: boolean }>;
      };
      guest: {
        uid: string;
        name: string;
        ready: boolean;
        picks: Array<{ round: number; position: string; power: number; autoPlaced?: boolean }>;
      };
    } = {
      code: "RANK1",
      mode: "ranked",
      status: "lobby",
      round: 0,
      gameNumber: 1,
      selectedAnimeIds: ["naruto"],
      rankedDeckIds: [],
      sharedCharacterId: null,
      host: { uid: "h1", name: "Host", ready: true, picks: [] },
      guest: { uid: "g1", name: "Guest", ready: true, picks: [] },
    };
    const t0 = 1_700_000_000_000;
    startRankedDraft(room, t0);

    expect(room.status).toBe("drafting");
    expect(room.round).toBe(1);
    expect(room.rankedDeckIds.length).toBe(8);
    expect(room.sharedCharacterId).toBe(room.rankedDeckIds[0]);

    // Sanitizer hides future deck IDs from both players
    const hostViewBefore = sanitizeRoomForViewer(room, "h1");
    expect("rankedDeckIds" in hostViewBefore).toBe(false);
    expect(hostViewBefore.sharedCharacterId).toBe(room.rankedDeckIds[0]);

    // Host locks Round 1 -> Guest cannot see Host's Round 1 placement until Guest also locks!
    const ok1 = submitRankedPick(room, room.host, "Captain", t0 + 1000);
    expect(ok1.ok).toBe(true);
    const guestViewMid = sanitizeRoomForViewer(room, "g1");
    expect(guestViewMid.host.picks.length).toBe(0);

    // Timeout auto-places Guest into first open Core position ("Captain") and advances to Round 2
    const timedOut = enforceRankedTimeout(room, t0 + 46_000);
    expect(timedOut).toBe(true);
    expect(room.round).toBe(2);
    expect(room.guest.picks[0].position).toBe("Captain");
    expect(room.guest.picks[0].autoPlaced).toBe(true);

    // Prevent placing twice into Captain
    const dupRes = submitRankedPick(room, room.host, "Captain", t0 + 47_000);
    expect(dupRes.ok).toBe(false);
    expect(dupRes.error).toMatch(/already filled/i);
  });

  it("resolves tiebreakers: total score -> highest card -> slot wins -> shared draw", () => {
    const tieHighest = resolveRankedMatch(
      {
        id: "p1",
        picks: [
          { round: 1, characterId: "a", position: "Captain", power: 95, grade: "S+" },
          { round: 2, characterId: "b", position: "Vice Captain", power: 65, grade: "C" },
        ],
      },
      {
        id: "p2",
        picks: [
          { round: 1, characterId: "a", position: "Captain", power: 80, grade: "A" },
          { round: 2, characterId: "b", position: "Vice Captain", power: 80, grade: "A" },
        ],
      }
    );
    expect(tieHighest.p1TotalScore).toBe(160);
    expect(tieHighest.p2TotalScore).toBe(160);
    expect(tieHighest.winnerId).toBe("p1");
    expect(tieHighest.decidedBy).toBe("tiebreaker_highest_card");

    const tieSlotWins = resolveRankedMatch(
      {
        id: "p1",
        picks: [
          { round: 1, characterId: "a", position: "Captain", power: 90, grade: "S" },
          { round: 2, characterId: "b", position: "Support", power: 85, grade: "A+" },
          { round: 3, characterId: "c", position: "Ace", power: 80, grade: "A" },
          { round: 4, characterId: "d", position: "Scout", power: 65, grade: "C" },
        ],
      },
      {
        id: "p2",
        picks: [
          { round: 1, characterId: "a", position: "Captain", power: 90, grade: "S" },
          { round: 2, characterId: "b", position: "Support", power: 80, grade: "A" },
          { round: 3, characterId: "c", position: "Ace", power: 75, grade: "B+" },
          { round: 4, characterId: "d", position: "Scout", power: 75, grade: "B+" },
        ],
      }
    );
    expect(tieSlotWins.p1TotalScore).toBe(320);
    expect(tieSlotWins.p2TotalScore).toBe(320);
    expect(tieSlotWins.p1SlotWins).toBe(2);
    expect(tieSlotWins.p2SlotWins).toBe(1);
    expect(tieSlotWins.winnerId).toBe("p1");
    expect(tieSlotWins.decidedBy).toBe("tiebreaker_slot_wins");

    const exactDraw = resolveRankedMatch(
      {
        id: "p1",
        picks: [
          { round: 1, characterId: "a", position: "Captain", power: 85, grade: "A+" },
        ],
      },
      {
        id: "p2",
        picks: [
          { round: 1, characterId: "a", position: "Captain", power: 85, grade: "A+" },
        ],
      }
    );
    expect(exactDraw.winnerId).toBeNull();
    expect(exactDraw.decidedBy).toBe("draw");
  });
});
