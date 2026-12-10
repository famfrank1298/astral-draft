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
