import type { AnimeSeries, Character } from "../types/game.ts";

export const MIN_POOL_SOLO = 8;
export const MIN_POOL_DAILY = 8;
export const MIN_POOL_MULTIPLAYER = 9;
// Plus 1 extra character to guarantee a Fate Rewrite reroll never hits an empty pool
export const RECOMMENDED_POOL_WITH_REROLL = 10;

export const STORAGE_SCHEMA_VERSION = 1;
export const DEFAULT_ANIME_STORAGE_KEY = "animaestro.default-anime-selection.v1";

export interface SavedAnimeDefaults {
  version: number;
  selectedAnimeIds: string[];
  updatedAt: string;
}

export function filterCharactersByAnimeIds(
  characters: readonly Character[],
  animeList: readonly AnimeSeries[],
  selectedAnimeIds: readonly string[]
): Character[] {
  const idSet = new Set(selectedAnimeIds);
  const allowedTitles = new Set(
    animeList.filter((a) => idSet.has(a.id)).map((a) => a.title)
  );
  return characters.filter((c) => allowedTitles.has(c.anime));
}

export function drawRandomUnseenCharacter(
  pool: readonly Character[],
  usedCharacterIds: readonly string[],
  rng: () => number = Math.random
): Character | null {
  const used = new Set(usedCharacterIds);
  const available = pool.filter((c) => !used.has(c.id));
  if (available.length === 0) return null;
  return available[Math.floor(rng() * available.length)];
}

export function validatePoolSize(
  poolSize: number,
  mode: "solo" | "daily" | "multiplayer"
): { valid: boolean; minimum: number; reason?: string } {
  const minimum =
    mode === "multiplayer"
      ? MIN_POOL_MULTIPLAYER + 1 // 9 picks + 1 reroll safety
      : mode === "solo"
      ? MIN_POOL_SOLO + 1 // 8 picks + 1 Fate Rewrite safety
      : MIN_POOL_DAILY; // Daily has no reroll

  if (poolSize < minimum) {
    return {
      valid: false,
      minimum,
      reason: `Select at least ${minimum} characters to start ${
        mode === "multiplayer"
          ? "Multiplayer (9 positions + 1 reroll)"
          : mode === "solo"
          ? "Solo Draft (8 positions + 1 Fate Rewrite)"
          : "Daily Draft (8 positions)"
      }. Currently selected: ${poolSize}.`,
    };
  }
  return { valid: true, minimum };
}

export function createPoolHashKey(
  selectedAnimeIds: readonly string[],
  totalAnimeCount: number
): string {
  if (selectedAnimeIds.length === totalAnimeCount) return "all";
  return [...selectedAnimeIds].sort().join(",");
}

export function loadSavedAnimeDefaults(
  validAnimeIds: ReadonlySet<string>
): string[] | null {
  try {
    const raw = window.localStorage.getItem(DEFAULT_ANIME_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedAnimeDefaults>;
    if (
      parsed.version !== STORAGE_SCHEMA_VERSION ||
      !Array.isArray(parsed.selectedAnimeIds)
    ) {
      window.localStorage.removeItem(DEFAULT_ANIME_STORAGE_KEY);
      return null;
    }
    const filtered = parsed.selectedAnimeIds.filter(
      (id): id is string => typeof id === "string" && validAnimeIds.has(id)
    );
    return filtered.length > 0 ? filtered : null;
  } catch {
    try {
      window.localStorage.removeItem(DEFAULT_ANIME_STORAGE_KEY);
    } catch {
      // ignore storage access failure
    }
    return null;
  }
}

export function saveAnimeDefaults(selectedAnimeIds: readonly string[]): boolean {
  try {
    const payload: SavedAnimeDefaults = {
      version: STORAGE_SCHEMA_VERSION,
      selectedAnimeIds: [...new Set(selectedAnimeIds)],
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(
      DEFAULT_ANIME_STORAGE_KEY,
      JSON.stringify(payload)
    );
    return true;
  } catch {
    return false;
  }
}

export function clearSavedAnimeDefaults(): void {
  try {
    window.localStorage.removeItem(DEFAULT_ANIME_STORAGE_KEY);
  } catch {
    // ignore
  }
}
