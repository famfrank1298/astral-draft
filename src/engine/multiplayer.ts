import type {
  AscensionId,
  Character,
  DisruptionId,
  DraftPick,
  PowerPosition,
} from "../types/game.ts";
import { CORE_POSITIONS } from "./positions.ts";
import {
  applyAscension,
  applyDisruption,
  getDecoySiphon,
  getPickGrade,
  getPowerPositionPoints,
} from "./scoring.ts";

export interface MultiplayerPlayerDraft {
  id: string;
  name: string;
  powerPosition: PowerPosition;
  ascension: AscensionId;
  disruption: DisruptionId;
  picks: DraftPick[];
}

export interface PositionBattleResult {
  label: string;
  p1Power: number | null;
  p2Power: number | null;
  winner: "p1" | "p2" | "tie";
  pointsAwarded: number;
}

export interface MultiplayerMatchOutcome {
  p1FinalPicks: DraftPick[];
  p2FinalPicks: DraftPick[];
  p1DecoySiphon: number;
  p2DecoySiphon: number;
  p1Points: number;
  p2Points: number;
  p1TotalPower: number;
  p2TotalPower: number;
  winnerId: string | null; // null = draw
  positionResults: PositionBattleResult[];
}

export function resolveMultiplayerMatch(
  p1: MultiplayerPlayerDraft,
  p2: MultiplayerPlayerDraft,
  allCharacters: readonly Character[]
): MultiplayerMatchOutcome {
  // 1. Apply each player's own Ascension
  const p1Ascended = applyAscension(p1.picks, p1.ascension, p1.powerPosition);
  const p2Ascended = applyAscension(p2.picks, p2.ascension, p2.powerPosition);

  // 2. Apply opponent's Disruption to each player
  let p1Disrupted = applyDisruption(
    p1Ascended,
    p2.disruption,
    p1.powerPosition,
    allCharacters,
    p1.ascension
  );
  let p2Disrupted = applyDisruption(
    p2Ascended,
    p1.disruption,
    p2.powerPosition,
    allCharacters,
    p2.ascension
  );

  // 3. Apply Decoy Siphon between Power Positions
  const p1PowerPick = p1Disrupted.find((p) => p.position === p1.powerPosition);
  const p2PowerPick = p2Disrupted.find((p) => p.position === p2.powerPosition);

  let p1DecoySiphon = 0;
  let p2DecoySiphon = 0;

  if (p1PowerPick && p2PowerPick) {
    p1DecoySiphon =
      p1.powerPosition === "Decoy" ? getDecoySiphon(p2PowerPick.power) : 0;
    p2DecoySiphon =
      p2.powerPosition === "Decoy" ? getDecoySiphon(p1PowerPick.power) : 0;

    const p1Adjusted = Math.max(
      0,
      Math.min(99, p1PowerPick.power + p1DecoySiphon - p2DecoySiphon)
    );
    const p2Adjusted = Math.max(
      0,
      Math.min(99, p2PowerPick.power + p2DecoySiphon - p1DecoySiphon)
    );

    p1Disrupted = p1Disrupted.map((pick) =>
      pick.position === p1.powerPosition
        ? {
            ...pick,
            power: p1Adjusted,
            grade: getPickGrade(pick.character, pick.position, p1Adjusted),
          }
        : pick
    );
    p2Disrupted = p2Disrupted.map((pick) =>
      pick.position === p2.powerPosition
        ? {
            ...pick,
            power: p2Adjusted,
            grade: getPickGrade(pick.character, pick.position, p2Adjusted),
          }
        : pick
    );
  }

  // 4. Score 8 Core Positions + Power Position matchup
  let p1Points = 0;
  let p2Points = 0;
  const positionResults: PositionBattleResult[] = [];

  for (const pos of CORE_POSITIONS) {
    const a = p1Disrupted.find((p) => p.position === pos);
    const b = p2Disrupted.find((p) => p.position === pos);
    const p1Pow = a?.power ?? 0;
    const p2Pow = b?.power ?? 0;
    let winner: "p1" | "p2" | "tie" = "tie";
    if (p1Pow > p2Pow) {
      p1Points += 1;
      winner = "p1";
    } else if (p2Pow > p1Pow) {
      p2Points += 1;
      winner = "p2";
    }
    positionResults.push({
      label: pos,
      p1Power: p1Pow,
      p2Power: p2Pow,
      winner,
      pointsAwarded: winner === "tie" ? 0 : 1,
    });
  }

  const finalP1Power = p1Disrupted.find((p) => p.position === p1.powerPosition);
  const finalP2Power = p2Disrupted.find((p) => p.position === p2.powerPosition);
  if (finalP1Power && finalP2Power) {
    let winner: "p1" | "p2" | "tie" = "tie";
    let pts = 0;
    if (finalP1Power.power > finalP2Power.power) {
      pts = getPowerPositionPoints(p1.powerPosition);
      p1Points += pts;
      winner = "p1";
    } else if (finalP2Power.power > finalP1Power.power) {
      pts = getPowerPositionPoints(p2.powerPosition);
      p2Points += pts;
      winner = "p2";
    }
    positionResults.push({
      label: `Power Slot (${p1.powerPosition} vs ${p2.powerPosition})`,
      p1Power: finalP1Power.power,
      p2Power: finalP2Power.power,
      winner,
      pointsAwarded: pts,
    });
  }

  const p1TotalPower = p1Disrupted.reduce((s, p) => s + p.power, 0);
  const p2TotalPower = p2Disrupted.reduce((s, p) => s + p.power, 0);

  let winnerId: string | null = null;
  if (p1Points > p2Points) winnerId = p1.id;
  else if (p2Points > p1Points) winnerId = p2.id;
  else if (p1TotalPower > p2TotalPower) winnerId = p1.id;
  else if (p2TotalPower > p1TotalPower) winnerId = p2.id;

  return {
    p1FinalPicks: p1Disrupted,
    p2FinalPicks: p2Disrupted,
    p1DecoySiphon,
    p2DecoySiphon,
    p1Points,
    p2Points,
    p1TotalPower,
    p2TotalPower,
    winnerId,
    positionResults,
  };
}

export const RANKED_ROUND_DURATION_MS = 45_000;

export interface RankedPickEntry {
  round: number;
  characterId: string;
  position: string;
  power: number;
  grade: string;
  autoPlaced?: boolean;
}

export interface RankedRoundComparison {
  round: number;
  characterId: string;
  p1Position: string;
  p1Power: number;
  p1AutoPlaced: boolean;
  p2Position: string;
  p2Power: number;
  p2AutoPlaced: boolean;
  roundLeader: "p1" | "p2" | "tie";
}

export interface RankedMatchOutcome {
  p1TotalScore: number;
  p2TotalScore: number;
  p1HighestScore: number;
  p2HighestScore: number;
  p1SlotWins: number;
  p2SlotWins: number;
  winnerId: string | null; // null = shared draw
  decidedBy:
    | "score"
    | "tiebreaker_highest_card"
    | "tiebreaker_slot_wins"
    | "draw";
  reasonLabel: string;
  roundComparisons: RankedRoundComparison[];
  slotComparisons: PositionBattleResult[];
}

export function resolveRankedMatch(
  p1: { id: string; picks: RankedPickEntry[] },
  p2: { id: string; picks: RankedPickEntry[] }
): RankedMatchOutcome {
  const p1TotalScore = p1.picks.reduce((sum, pk) => sum + (pk.power || 0), 0);
  const p2TotalScore = p2.picks.reduce((sum, pk) => sum + (pk.power || 0), 0);
  const p1HighestScore = p1.picks.reduce(
    (max, pk) => Math.max(max, pk.power || 0),
    0
  );
  const p2HighestScore = p2.picks.reduce(
    (max, pk) => Math.max(max, pk.power || 0),
    0
  );

  let p1SlotWins = 0;
  let p2SlotWins = 0;
  const slotComparisons: PositionBattleResult[] = [];
  for (const pos of CORE_POSITIONS) {
    const a = p1.picks.find((pk) => pk.position === pos);
    const b = p2.picks.find((pk) => pk.position === pos);
    const p1Pow = a?.power ?? 0;
    const p2Pow = b?.power ?? 0;
    let winner: "p1" | "p2" | "tie" = "tie";
    if (p1Pow > p2Pow) {
      winner = "p1";
      p1SlotWins += 1;
    } else if (p2Pow > p1Pow) {
      winner = "p2";
      p2SlotWins += 1;
    }
    slotComparisons.push({
      label: pos,
      p1Power: p1Pow,
      p2Power: p2Pow,
      winner,
      pointsAwarded: winner === "tie" ? 0 : 1,
    });
  }

  const maxRounds = Math.max(p1.picks.length, p2.picks.length, 8);
  const roundComparisons: RankedRoundComparison[] = [];
  for (let r = 1; r <= maxRounds; r++) {
    const a = p1.picks.find((pk) => pk.round === r) ?? p1.picks[r - 1];
    const b = p2.picks.find((pk) => pk.round === r) ?? p2.picks[r - 1];
    if (!a && !b) continue;
    const p1Pow = a?.power ?? 0;
    const p2Pow = b?.power ?? 0;
    roundComparisons.push({
      round: r,
      characterId: a?.characterId ?? b?.characterId ?? "",
      p1Position: a?.position ?? "—",
      p1Power: p1Pow,
      p1AutoPlaced: Boolean(a?.autoPlaced),
      p2Position: b?.position ?? "—",
      p2Power: p2Pow,
      p2AutoPlaced: Boolean(b?.autoPlaced),
      roundLeader: p1Pow > p2Pow ? "p1" : p2Pow > p1Pow ? "p2" : "tie",
    });
  }

  let winnerId: string | null = null;
  let decidedBy: RankedMatchOutcome["decidedBy"] = "draw";
  let reasonLabel =
    "Shared Draw — Tied on Total Score, Highest Card Score & Position Wins";

  if (p1TotalScore !== p2TotalScore) {
    winnerId = p1TotalScore > p2TotalScore ? p1.id : p2.id;
    decidedBy = "score";
    reasonLabel = "Higher Total Placement Score";
  } else if (p1HighestScore !== p2HighestScore) {
    winnerId = p1HighestScore > p2HighestScore ? p1.id : p2.id;
    decidedBy = "tiebreaker_highest_card";
    reasonLabel = `Tiebreaker 1: Highest Single-Card Score (${Math.max(
      p1HighestScore,
      p2HighestScore
    )})`;
  } else if (p1SlotWins !== p2SlotWins) {
    winnerId = p1SlotWins > p2SlotWins ? p1.id : p2.id;
    decidedBy = "tiebreaker_slot_wins";
    reasonLabel = `Tiebreaker 2: More Head-to-Head Position Wins (${Math.max(
      p1SlotWins,
      p2SlotWins
    )}/8)`;
  }

  return {
    p1TotalScore,
    p2TotalScore,
    p1HighestScore,
    p2HighestScore,
    p1SlotWins,
    p2SlotWins,
    winnerId,
    decidedBy,
    reasonLabel,
    roundComparisons,
    slotComparisons,
  };
}
