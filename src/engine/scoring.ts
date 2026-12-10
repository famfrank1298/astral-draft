import type {
  AscensionId,
  Character,
  DisruptionId,
  DraftPick,
  DraftPosition,
  DynamicDuoTier,
  PickGrade,
  PowerPosition,
  StatKey,
  TeamGrade,
} from "../types/game.ts";
import {
  ALL_STAT_KEYS,
  CORE_POSITIONS,
  CORE_POSITION_WEIGHTS,
  POWER_POSITION_META,
  POWER_POSITION_WEIGHTS,
} from "./positions.ts";

export const DYNAMIC_DUO_BONUSES: Record<DynamicDuoTier, number> = {
  Linked: 3,
  Iconic: 4,
  Dynamic: 5,
};

export function isUltraMatch(
  character: Character,
  position: DraftPosition
): boolean {
  return (
    character.rarity?.type === "Ultra" &&
    character.rarity.position === position
  );
}

export function getPickGradeFromPower(power: number): PickGrade {
  if (power >= 95) return "S+";
  if (power >= 90) return "S";
  if (power >= 85) return "A+";
  if (power >= 80) return "A";
  if (power >= 75) return "B+";
  if (power >= 70) return "B";
  if (power >= 60) return "C";
  if (power >= 50) return "D";
  return "F";
}

export function getPickGrade(
  character: Character,
  position: DraftPosition,
  power: number
): PickGrade {
  return isUltraMatch(character, position) ? "U" : getPickGradeFromPower(power);
}

export function getTeamGrade(totalPower: number): TeamGrade {
  if (totalPower >= 750) return "Legendary";
  if (totalPower >= 704) return "S";
  if (totalPower >= 656) return "A";
  if (totalPower >= 592) return "B";
  if (totalPower >= 528) return "C";
  return "D";
}

function weightedSum(
  character: Character,
  weights: Partial<Record<StatKey, number>>
): number {
  return Object.entries(weights).reduce(
    (sum, [key, weight]) =>
      sum + character.stats[key as StatKey] * (weight ?? 0),
    0
  );
}

export function rollWildcardStats(rng: () => number = Math.random): StatKey[] {
  const keys = [...ALL_STAT_KEYS];
  for (let i = keys.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [keys[i], keys[j]] = [keys[j], keys[i]];
  }
  return keys.slice(0, 3);
}

export function calculateBasePower(
  character: Character,
  position: DraftPosition,
  wildcardStats?: StatKey[]
): number {
  if (isUltraMatch(character, position)) {
    return 99;
  }

  let raw: number;
  if (position in CORE_POSITION_WEIGHTS) {
    raw = weightedSum(
      character,
      CORE_POSITION_WEIGHTS[position as keyof typeof CORE_POSITION_WEIGHTS]
    );
  } else if (position in POWER_POSITION_WEIGHTS) {
    const weights =
      POWER_POSITION_WEIGHTS[position as keyof typeof POWER_POSITION_WEIGHTS];
    raw = weightedSum(character, weights ?? {});
  } else {
    const statValues = Object.values(character.stats);
    switch (position) {
      case "Wildcard": {
        if (wildcardStats && wildcardStats.length === 3) {
          const picked = wildcardStats.map((k) => character.stats[k]);
          raw = picked.reduce((a, b) => a + b, 0) / picked.length;
        } else {
          raw = statValues.reduce((a, b) => a + b, 0) / statValues.length;
        }
        break;
      }
      case "Specialist": {
        const desc = [...statValues].sort((a, b) => b - a);
        raw =
          0.55 * desc[0] +
          0.45 * desc[1] +
          Math.min(3, Math.floor((desc[1] - desc[2]) / 5));
        break;
      }
      case "Prodigy": {
        const avg = statValues.reduce((a, b) => a + b, 0) / statValues.length;
        raw = 0.6 * avg + 0.4 * Math.min(...statValues);
        break;
      }
      case "Apex": {
        const asc = [...statValues].sort((a, b) => a - b);
        raw = 0.45 * asc[0] + 0.35 * asc[1] + 0.2 * asc[2];
        break;
      }
      case "One Man Army": {
        const avg = statValues.reduce((a, b) => a + b, 0) / statValues.length;
        const eliteBonus = statValues.reduce(
          (acc, val) => (val >= 90 ? acc + 2 : val >= 85 ? acc + 1 : acc),
          0
        );
        raw = avg + eliteBonus;
        break;
      }
      case "Decoy": {
        raw = Math.max(character.stats.speed, character.stats.utility);
        break;
      }
      default: {
        throw new Error(`Unknown draft position: ${String(position)}`);
      }
    }
  }

  return Math.min(99, Math.round(raw));
}

export function createDraftPick(
  character: Character,
  position: DraftPosition,
  wildcardStats?: StatKey[]
): DraftPick {
  const basePower = calculateBasePower(character, position, wildcardStats);
  return {
    character,
    position,
    basePower,
    power: basePower,
    grade: getPickGrade(character, position, basePower),
    hasSynergy: false,
    seriesLinkBonus: 0,
    hasDynamicDuo: false,
    dynamicDuoBonus: 0,
    dynamicDuoTier: null,
    dynamicDuoPartnerId: null,
    ascensionBonus: 0,
    disruptionPenalty: 0,
    ...(wildcardStats ? { wildcardStats } : {}),
  };
}

interface DuoBonusMatch {
  tier: DynamicDuoTier;
  bonus: number;
  partnerId: string;
}

function setIfHigherDuo(
  map: Map<string, DuoBonusMatch>,
  charId: string,
  candidate: DuoBonusMatch
) {
  const prev = map.get(charId);
  if (!prev || candidate.bonus > prev.bonus) {
    map.set(charId, candidate);
  }
}

export function findPendingDynamicDuo(
  candidateId: string,
  placedIds: string[],
  allCharacters: readonly Character[]
): DuoBonusMatch | null {
  const placed = new Set(placedIds);
  const matches: DuoBonusMatch[] = [];
  for (const ch of allCharacters) {
    for (const duo of ch.dynamicDuos ?? []) {
      const isSource = ch.id === candidateId;
      const isPartner = duo.partnerId === candidateId;
      if (!isSource && !isPartner) continue;
      const otherId = isSource ? duo.partnerId : ch.id;
      if (placed.has(otherId)) {
        matches.push({
          tier: duo.tier,
          bonus: DYNAMIC_DUO_BONUSES[duo.tier],
          partnerId: otherId,
        });
      }
    }
  }
  if (matches.length === 0) return null;
  return matches.sort((a, b) => b.bonus - a.bonus)[0];
}

export function applyTeamSynergies(
  picks: DraftPick[],
  allCharacters: readonly Character[],
  options: { disableSeriesLink?: boolean } = {}
): DraftPick[] {
  const animeCounts: Record<string, number> = {};
  for (const p of picks) {
    animeCounts[p.character.anime] = (animeCounts[p.character.anime] ?? 0) + 1;
  }

  const placedIds = new Set(picks.map((p) => p.character.id));
  const duoMap = new Map<string, DuoBonusMatch>();
  for (const ch of allCharacters) {
    for (const duo of ch.dynamicDuos ?? []) {
      if (!placedIds.has(ch.id) || !placedIds.has(duo.partnerId)) continue;
      const bonus = DYNAMIC_DUO_BONUSES[duo.tier];
      setIfHigherDuo(duoMap, ch.id, {
        tier: duo.tier,
        bonus,
        partnerId: duo.partnerId,
      });
      setIfHigherDuo(duoMap, duo.partnerId, {
        tier: duo.tier,
        bonus,
        partnerId: ch.id,
      });
    }
  }

  return picks.map((p) => {
    const sameCount = animeCounts[p.character.anime] ?? 1;
    const hasSynergy = !options.disableSeriesLink && sameCount >= 2;
    const seriesLinkBonus = hasSynergy ? Math.min(sameCount - 1, 3) : 0;
    const duo = duoMap.get(p.character.id);
    const dynamicDuoBonus = duo?.bonus ?? 0;
    const power = Math.min(99, p.basePower + seriesLinkBonus + dynamicDuoBonus);
    return {
      ...p,
      power,
      grade: getPickGrade(p.character, p.position, power),
      hasSynergy,
      seriesLinkBonus,
      hasDynamicDuo: Boolean(duo),
      dynamicDuoBonus,
      dynamicDuoTier: duo?.tier ?? null,
      dynamicDuoPartnerId: duo?.partnerId ?? null,
    };
  });
}

export const ASCENSIONS: Record<AscensionId, { description: string }> = {
  "Comeback Story": {
    description: "Your lowest-rated character gains 25% of their missing Power to 99.",
  },
  "Perfect Chemistry": {
    description: "Your existing Series Link bonuses gain 75% additional effectiveness.",
  },
  "Elite Core": {
    description: "Your 3 highest-rated characters gain 3% Power.",
  },
  "Second Wind": {
    description: "Up to 4 characters below 75 Power gain 4% Power.",
  },
  "Power Surge": {
    description: "Your Power Position character gains 8% Power.",
  },
  "Master Tactician": {
    description: "Your Captain and Strategist gain 5% Power.",
  },
  "Balanced Formation": {
    description: "Characters within 10 Power of your team average gain 2% Power.",
  },
  Underdogs: {
    description: "Your 3 lowest-rated characters gain 5% Power.",
  },
  Momentum: {
    description: "All characters rated A or higher gain 2% Power.",
  },
  "Star Player": {
    description: "Your highest-rated character gains 8% Power.",
  },
  "Chain Reaction": {
    description:
      "Every Series Link character gains 2% Power, plus another 1% if 3 or more characters share their anime.",
  },
  "Command Structure": {
    description: "Your Captain, Vice Captain, and Strategist each gain 3% Power.",
  },
  "Unstoppable Force": {
    description: "Your Vanguard, Ace, and Power Position each gain 3% Power.",
  },
  "Utility Network": {
    description: "Your Support, Scout, and Strategist each gain 3% Power.",
  },
  "Last Stand": {
    description: "All characters below 70 Power gain 25% Power.",
  },
  "Dynamic Duo": {
    description: "Your 2 highest-rated characters gain 4% Power.",
  },
  "Perfect Fit": {
    description: "Up to 3 S or S+ characters gain 2% Power.",
  },
  "Power Through Numbers": {
    description: "If your team has no S+ characters, everyone gains 1.5% Power.",
  },
  "Anime Alliance": {
    description: "Characters from your largest same-series group gain 3% Power.",
  },
  "Anchor Point": {
    description: "Your Vanguard gains 5% Power and your Support gains 3% Power.",
  },
  "Strike Team": {
    description: "Your Assassin, Scout, and Ace each gain 3% Power.",
  },
  "Wide Formation": {
    description: "If all 8 core positions are within 20 Power of each other, everyone gains 1.5% Power.",
  },
  "One for All": {
    description: "Your Captain gains 1% Power for each teammate rated below them, up to 6%.",
  },
  "All for One": {
    description: "Your Captain gains 1% Power for each teammate rated above them, up to 7%.",
  },
};

function addAscensionDelta(pick: DraftPick, delta: number): DraftPick {
  const nextPower = Math.min(99, pick.power + delta);
  const gained = nextPower - pick.power;
  return {
    ...pick,
    power: nextPower,
    grade: getPickGrade(pick.character, pick.position, nextPower),
    ascensionBonus: (pick.ascensionBonus ?? 0) + gained,
  };
}

function addAscensionPercent(pick: DraftPick, pct: number): DraftPick {
  return addAscensionDelta(pick, Math.round(pick.power * pct));
}

export function applyAscension(
  picks: DraftPick[],
  ascension: AscensionId,
  powerPosition: PowerPosition | null
): DraftPick[] {
  switch (ascension) {
    case "Comeback Story": {
      if (picks.length === 0) return picks;
      const minP = Math.min(...picks.map((p) => p.power));
      let applied = false;
      return picks.map((p) => {
        if (applied || p.power !== minP) return p;
        applied = true;
        return addAscensionDelta(p, Math.round(0.25 * (99 - p.power)));
      });
    }
    case "Perfect Chemistry":
      return picks.map((p) => {
        const synGain = p.power - p.basePower;
        return synGain <= 0 ? p : addAscensionDelta(p, Math.round(0.75 * synGain));
      });
    case "Elite Core": {
      const top = new Set(
        [...picks]
          .sort((a, b) => b.power - a.power)
          .slice(0, 3)
          .map((p) => p.position)
      );
      return picks.map((p) =>
        top.has(p.position) ? addAscensionPercent(p, 0.03) : p
      );
    }
    case "Second Wind": {
      const targets = new Set(
        picks
          .filter((p) => p.power < 75)
          .sort((a, b) => a.power - b.power)
          .slice(0, 4)
          .map((p) => p.position)
      );
      return picks.map((p) =>
        targets.has(p.position) ? addAscensionPercent(p, 0.04) : p
      );
    }
    case "Power Surge":
      if (!powerPosition) return picks;
      return picks.map((p) =>
        p.position === powerPosition ? addAscensionPercent(p, 0.08) : p
      );
    case "Master Tactician":
      return picks.map((p) =>
        p.position === "Captain" || p.position === "Strategist"
          ? addAscensionPercent(p, 0.05)
          : p
      );
    case "Balanced Formation": {
      if (picks.length === 0) return picks;
      const avg = picks.reduce((s, p) => s + p.power, 0) / picks.length;
      return picks.map((p) =>
        Math.abs(p.power - avg) <= 10 ? addAscensionPercent(p, 0.02) : p
      );
    }
    case "Underdogs": {
      const low = new Set(
        [...picks]
          .sort((a, b) => a.power - b.power)
          .slice(0, 3)
          .map((p) => p.position)
      );
      return picks.map((p) =>
        low.has(p.position) ? addAscensionPercent(p, 0.05) : p
      );
    }
    case "Momentum":
      return picks.map((p) =>
        p.power >= 80 ? addAscensionPercent(p, 0.02) : p
      );
    case "Star Player": {
      if (picks.length === 0) return picks;
      const maxP = Math.max(...picks.map((p) => p.power));
      let applied = false;
      return picks.map((p) => {
        if (applied || p.power !== maxP) return p;
        applied = true;
        return addAscensionPercent(p, 0.08);
      });
    }
    case "Chain Reaction": {
      const counts = picks.reduce<Record<string, number>>((acc, p) => {
        acc[p.character.anime] = (acc[p.character.anime] ?? 0) + 1;
        return acc;
      }, {});
      return picks.map((p) => {
        const cnt = counts[p.character.anime] ?? 1;
        if (cnt < 2) return p;
        return addAscensionPercent(p, cnt >= 3 ? 0.03 : 0.02);
      });
    }
    case "Command Structure":
      return picks.map((p) =>
        p.position === "Captain" ||
        p.position === "Vice Captain" ||
        p.position === "Strategist"
          ? addAscensionPercent(p, 0.03)
          : p
      );
    case "Unstoppable Force":
      return picks.map((p) =>
        p.position === "Vanguard" ||
        p.position === "Ace" ||
        (powerPosition !== null && p.position === powerPosition)
          ? addAscensionPercent(p, 0.03)
          : p
      );
    case "Utility Network":
      return picks.map((p) =>
        p.position === "Support" ||
        p.position === "Scout" ||
        p.position === "Strategist"
          ? addAscensionPercent(p, 0.03)
          : p
      );
    case "Last Stand":
      return picks.map((p) =>
        p.power < 70 ? addAscensionPercent(p, 0.25) : p
      );
    case "Dynamic Duo": {
      const top = new Set(
        [...picks]
          .sort((a, b) => b.power - a.power)
          .slice(0, 2)
          .map((p) => p.position)
      );
      return picks.map((p) =>
        top.has(p.position) ? addAscensionPercent(p, 0.04) : p
      );
    }
    case "Perfect Fit": {
      const targets = new Set(
        picks
          .filter((p) => p.power >= 90)
          .sort((a, b) => b.power - a.power)
          .slice(0, 3)
          .map((p) => p.position)
      );
      return picks.map((p) =>
        targets.has(p.position) ? addAscensionPercent(p, 0.02) : p
      );
    }
    case "Power Through Numbers":
      if (picks.some((p) => p.power >= 95)) return picks;
      return picks.map((p) => addAscensionPercent(p, 0.015));
    case "Anime Alliance": {
      const groups = new Map<string, DraftPick[]>();
      for (const p of picks) {
        const arr = groups.get(p.character.anime) ?? [];
        arr.push(p);
        groups.set(p.character.anime, arr);
      }
      const best = [...groups.entries()]
        .filter(([, arr]) => arr.length >= 2)
        .sort((a, b) => {
          if (b[1].length !== a[1].length) return b[1].length - a[1].length;
          const sumA = a[1].reduce((s, p) => s + p.power, 0);
          const sumB = b[1].reduce((s, p) => s + p.power, 0);
          return sumB - sumA;
        })[0];
      if (!best) return picks;
      return picks.map((p) =>
        p.character.anime === best[0] ? addAscensionPercent(p, 0.03) : p
      );
    }
    case "Anchor Point":
      return picks.map((p) =>
        p.position === "Vanguard"
          ? addAscensionPercent(p, 0.05)
          : p.position === "Support"
          ? addAscensionPercent(p, 0.03)
          : p
      );
    case "Strike Team":
      return picks.map((p) =>
        p.position === "Assassin" || p.position === "Scout" || p.position === "Ace"
          ? addAscensionPercent(p, 0.03)
          : p
      );
    case "Wide Formation": {
      const core = picks.filter((p) =>
        (CORE_POSITIONS as readonly string[]).includes(p.position)
      );
      if (core.length !== CORE_POSITIONS.length) return picks;
      const vals = core.map((p) => p.power);
      if (Math.max(...vals) - Math.min(...vals) > 20) return picks;
      return picks.map((p) => addAscensionPercent(p, 0.015));
    }
    case "One for All": {
      const captain = picks.find((p) => p.position === "Captain");
      if (!captain) return picks;
      const pct = Math.min(
        0.01 * picks.filter((p) => p.position !== "Captain" && p.power < captain.power).length,
        0.06
      );
      if (pct <= 0) return picks;
      return picks.map((p) =>
        p.position === "Captain" ? addAscensionPercent(p, pct) : p
      );
    }
    case "All for One": {
      const captain = picks.find((p) => p.position === "Captain");
      if (!captain) return picks;
      const pct = Math.min(
        0.01 * picks.filter((p) => p.position !== "Captain" && p.power > captain.power).length,
        0.07
      );
      if (pct <= 0) return picks;
      return picks.map((p) =>
        p.position === "Captain" ? addAscensionPercent(p, pct) : p
      );
    }
    default:
      return picks;
  }
}

export const DISRUPTIONS: Record<DisruptionId, { description: string }> = {
  Sabotage: { description: "Enemy's highest-rated character loses 6% Power." },
  "Pressure Point": { description: "Enemy's lowest-rated character loses 8% Power." },
  "Disrupt Formation": {
    description: "Enemy Captain, Vice Captain, and Strategist lose 3% Power.",
  },
  "Break the Line": {
    description: "Enemy Vanguard, Ace, and Power Position lose 3% Power.",
  },
  "Cut the Supply": {
    description: "Enemy Support, Scout, and Strategist lose 3% Power.",
  },
  "Target Lock": { description: "Enemy Power Position loses 8% Power." },
  "Anti-Synergy": { description: "Enemy loses all Series Link bonuses." },
  "Crush Momentum": { description: "Enemy characters rated A or higher lose 2% Power." },
  "Expose Weakness": { description: "Enemy's bottom 3 characters lose 4% Power." },
  "Level the Field": { description: "Enemy's top 3 characters lose 3% Power." },
  Isolation: { description: "Enemy's largest same-series group loses 3% Power." },
  "Decapitation Strike": { description: "Enemy Captain loses 8% Power." },
  Disarm: { description: "Enemy Assassin, Ace, and Scout lose 3% Power." },
  "Fortress Breaker": { description: "Enemy Vanguard and Support lose 4% Power." },
};

function applyDisruptionDelta(pick: DraftPick, delta: number): DraftPick {
  if (isUltraMatch(pick.character, pick.position)) {
    return {
      ...pick,
      power: 99,
      grade: "U",
      disruptionPenalty: pick.disruptionPenalty ?? 0,
    };
  }
  const nextPower = Math.max(0, pick.power - delta);
  const lost = pick.power - nextPower;
  return {
    ...pick,
    power: nextPower,
    grade: getPickGrade(pick.character, pick.position, nextPower),
    disruptionPenalty: (pick.disruptionPenalty ?? 0) + lost,
  };
}

function applyDisruptionPercent(pick: DraftPick, pct: number): DraftPick {
  return applyDisruptionDelta(pick, Math.round(pick.power * pct));
}

export function applyDisruption(
  picks: DraftPick[],
  disruption: DisruptionId,
  powerPosition: PowerPosition | null,
  allCharacters: readonly Character[],
  enemyAscension: AscensionId | null = null
): DraftPick[] {
  switch (disruption) {
    case "Sabotage": {
      if (picks.length === 0) return picks;
      const maxP = Math.max(...picks.map((p) => p.power));
      let hit = false;
      return picks.map((p) => {
        if (hit || p.power !== maxP) return p;
        hit = true;
        return applyDisruptionPercent(p, 0.06);
      });
    }
    case "Pressure Point": {
      if (picks.length === 0) return picks;
      const minP = Math.min(...picks.map((p) => p.power));
      let hit = false;
      return picks.map((p) => {
        if (hit || p.power !== minP) return p;
        hit = true;
        return applyDisruptionPercent(p, 0.08);
      });
    }
    case "Disrupt Formation":
      return picks.map((p) =>
        p.position === "Captain" ||
        p.position === "Vice Captain" ||
        p.position === "Strategist"
          ? applyDisruptionPercent(p, 0.03)
          : p
      );
    case "Break the Line":
      return picks.map((p) =>
        p.position === "Vanguard" ||
        p.position === "Ace" ||
        (powerPosition !== null && p.position === powerPosition)
          ? applyDisruptionPercent(p, 0.03)
          : p
      );
    case "Cut the Supply":
      return picks.map((p) =>
        p.position === "Support" ||
        p.position === "Scout" ||
        p.position === "Strategist"
          ? applyDisruptionPercent(p, 0.03)
          : p
      );
    case "Target Lock":
      if (!powerPosition) return picks;
      return picks.map((p) =>
        p.position === powerPosition ? applyDisruptionPercent(p, 0.08) : p
      );
    case "Anti-Synergy": {
      const stripped = applyTeamSynergies(
        picks.map((p) => ({
          ...p,
          power: p.basePower,
          ascensionBonus: 0,
          disruptionPenalty: 0,
        })),
        allCharacters,
        { disableSeriesLink: true }
      );
      const reAscended = enemyAscension
        ? applyAscension(stripped, enemyAscension, powerPosition)
        : stripped;
      return reAscended.map((p, idx) => {
        const before = picks[idx]?.power ?? p.power;
        const penalty = Math.max(0, before - p.power);
        return { ...p, disruptionPenalty: penalty };
      });
    }
    case "Crush Momentum":
      return picks.map((p) =>
        p.power >= 80 ? applyDisruptionPercent(p, 0.02) : p
      );
    case "Expose Weakness": {
      const bot = new Set(
        [...picks]
          .sort((a, b) => a.power - b.power)
          .slice(0, 3)
          .map((p) => p.position)
      );
      return picks.map((p) =>
        bot.has(p.position) ? applyDisruptionPercent(p, 0.04) : p
      );
    }
    case "Level the Field": {
      const top = new Set(
        [...picks]
          .sort((a, b) => b.power - a.power)
          .slice(0, 3)
          .map((p) => p.position)
      );
      return picks.map((p) =>
        top.has(p.position) ? applyDisruptionPercent(p, 0.03) : p
      );
    }
    case "Isolation": {
      const groups = new Map<string, DraftPick[]>();
      for (const p of picks) {
        const arr = groups.get(p.character.anime) ?? [];
        arr.push(p);
        groups.set(p.character.anime, arr);
      }
      const best = [...groups.entries()]
        .filter(([, arr]) => arr.length >= 2)
        .sort((a, b) => {
          if (b[1].length !== a[1].length) return b[1].length - a[1].length;
          const sumA = a[1].reduce((s, p) => s + p.power, 0);
          const sumB = b[1].reduce((s, p) => s + p.power, 0);
          return sumB - sumA;
        })[0];
      if (!best) return picks;
      return picks.map((p) =>
        p.character.anime === best[0] ? applyDisruptionPercent(p, 0.03) : p
      );
    }
    case "Decapitation Strike":
      return picks.map((p) =>
        p.position === "Captain" ? applyDisruptionPercent(p, 0.08) : p
      );
    case "Disarm":
      return picks.map((p) =>
        p.position === "Assassin" || p.position === "Ace" || p.position === "Scout"
          ? applyDisruptionPercent(p, 0.03)
          : p
      );
    case "Fortress Breaker":
      return picks.map((p) =>
        p.position === "Vanguard" || p.position === "Support"
          ? applyDisruptionPercent(p, 0.04)
          : p
      );
    default:
      return picks;
  }
}

export function getDecoySiphon(opponentPowerPositionPower: number): number {
  if (opponentPowerPositionPower >= 95) return 3;
  if (opponentPowerPositionPower >= 90) return 2;
  if (opponentPowerPositionPower >= 85) return 1;
  return 0;
}

export function getPowerPositionPoints(position: PowerPosition): 1 | 2 {
  return POWER_POSITION_META[position].matchupPoints;
}

export function pickRandomKeys<T extends string>(
  record: Record<T, unknown>,
  count = 3,
  rng: () => number = Math.random
): T[] {
  const keys = Object.keys(record) as T[];
  for (let i = keys.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [keys[i], keys[j]] = [keys[j], keys[i]];
  }
  return keys.slice(0, count);
}
