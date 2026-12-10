import type { Character, DraftPick } from "../types/game.ts";
import { CORE_POSITIONS } from "./positions.ts";
import { applyTeamSynergies, createDraftPick } from "./scoring.ts";

/**
 * Exact America/Los_Angeles YYYY-MM-DD date string used by the original Daily Draft.
 */
export function getPacificDateString(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function fnv1aHash(seedString: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seedString.length; i++) {
    hash ^= seedString.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };
}

/**
 * Generates the deterministic 8-character Daily Draft sequence from the user's
 * selected anime pool, seeded by Pacific date + sorted selected anime IDs.
 */
export function getDailyCharacters(
  dateStr: string,
  poolCharacters: readonly Character[],
  poolKey = "all"
): Character[] {
  if (poolCharacters.length < CORE_POSITIONS.length) {
    throw new Error(
      `Daily Draft requires at least ${CORE_POSITIONS.length} characters in the pool.`
    );
  }
  const seed = fnv1aHash(`animaid-daily-draft-${dateStr}-${poolKey}`);
  const rng = createMulberry32(seed);
  const copy = [...poolCharacters].sort((a, b) => a.id.localeCompare(b.id));
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, CORE_POSITIONS.length);
}

/**
 * Solves all 8! = 40,320 permutations to find the mathematically highest
 * total-power lineup including Series Link and Dynamic Duo synergies.
 */
export function solveOptimalLineup(
  dailyCharacters: readonly Character[],
  allCharacters: readonly Character[]
): { picks: DraftPick[]; totalPower: number } {
  if (dailyCharacters.length !== CORE_POSITIONS.length) {
    throw new Error(
      `Optimal lineup solver requires exactly ${CORE_POSITIONS.length} characters.`
    );
  }

  const matrix = dailyCharacters.map((ch) =>
    CORE_POSITIONS.map((pos) => createDraftPick(ch, pos))
  );

  let bestTotal = -Infinity;
  let bestPicks: DraftPick[] = [];
  const current: DraftPick[] = [];
  const usedSlots = new Set<number>();

  function backtrack(charIdx: number) {
    if (charIdx === dailyCharacters.length) {
      const synergized = applyTeamSynergies([...current], allCharacters);
      const total = synergized.reduce((sum, p) => sum + p.power, 0);
      if (total > bestTotal) {
        bestTotal = total;
        bestPicks = synergized.map((p) => ({ ...p }));
      }
      return;
    }

    for (let slotIdx = 0; slotIdx < CORE_POSITIONS.length; slotIdx++) {
      if (usedSlots.has(slotIdx)) continue;
      usedSlots.add(slotIdx);
      current.push(matrix[charIdx][slotIdx]);
      backtrack(charIdx + 1);
      current.pop();
      usedSlots.delete(slotIdx);
    }
  }

  backtrack(0);
  return { picks: bestPicks, totalPower: bestTotal };
}

export function calculateOptimalEfficiency(
  userTotal: number,
  optimalTotal: number
): number {
  if (optimalTotal <= 0) return 0;
  return Math.round((userTotal / optimalTotal) * 1000) / 10;
}
