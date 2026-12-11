import fs from "node:fs";
import path from "node:path";
import process from "node:process";

export const RANKED_ROUND_DURATION_MS = 45_000;

export const RANKED_CORE_POSITIONS = [
  "Captain",
  "Vice Captain",
  "Support",
  "Scout",
  "Strategist",
  "Assassin",
  "Ace",
  "Vanguard",
];

const CORE_WEIGHTS = {
  Captain: { leadership: 0.8, iq: 0.1, power: 0.1 },
  "Vice Captain": { leadership: 0.6, power: 0.2, iq: 0.15, defense: 0.05 },
  Support: { utility: 0.7, iq: 0.2, defense: 0.1 },
  Scout: { speed: 0.6, iq: 0.3, utility: 0.1 },
  Strategist: { iq: 0.8, leadership: 0.15, utility: 0.05 },
  Assassin: { speed: 0.6, power: 0.35, utility: 0.05 },
  Ace: { power: 0.65, speed: 0.2, defense: 0.1, iq: 0.05 },
  Vanguard: { defense: 0.7, leadership: 0.05, power: 0.25 },
};

let cachedDataset = null;

export function loadRankedDataset() {
  if (cachedDataset) return cachedDataset;
  const datasetPath = path.resolve(process.cwd(), "src/data/dataset.json");
  const raw = JSON.parse(fs.readFileSync(datasetPath, "utf8"));
  const byId = new Map();
  for (const c of raw.characters || []) {
    byId.set(c.id, c);
  }
  cachedDataset = {
    anime: raw.anime || [],
    characters: raw.characters || [],
    byId,
  };
  return cachedDataset;
}

export function drawRankedDeck(selectedAnimeIds = [], count = 8) {
  const ds = loadRankedDataset();
  const idSet = new Set(Array.isArray(selectedAnimeIds) ? selectedAnimeIds : []);
  const allowedTitles = new Set(
    ds.anime.filter((a) => idSet.has(a.id)).map((a) => a.title)
  );
  let pool =
    allowedTitles.size > 0
      ? ds.characters.filter((c) => allowedTitles.has(c.anime))
      : ds.characters;
  if (pool.length < count) {
    pool = ds.characters;
  }
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count).map((c) => c.id);
}

function getPickGrade(character, position, power) {
  if (character.rarity?.type === "Ultra" && character.rarity.position === position) {
    return "U";
  }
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

export function scoreRankedPlacement(characterId, position) {
  const ds = loadRankedDataset();
  const character = ds.byId.get(characterId);
  const weights = CORE_WEIGHTS[position];
  if (!character || !weights) {
    return null;
  }
  const isUltra =
    character.rarity?.type === "Ultra" && character.rarity.position === position;
  let power;
  if (isUltra) {
    power = 99;
  } else {
    let raw = 0;
    for (const [k, w] of Object.entries(weights)) {
      raw += (character.stats?.[k] ?? 0) * w;
    }
    power = Math.min(99, Math.round(raw));
  }
  return {
    characterId,
    position,
    power,
    grade: getPickGrade(character, position, power),
  };
}

export function resolveRankedOutcome(hostUid, hostPicks, guestUid, guestPicks) {
  const hTotal = (hostPicks || []).reduce((s, p) => s + (p.power || 0), 0);
  const gTotal = (guestPicks || []).reduce((s, p) => s + (p.power || 0), 0);
  const hBest = (hostPicks || []).reduce((m, p) => Math.max(m, p.power || 0), 0);
  const gBest = (guestPicks || []).reduce((m, p) => Math.max(m, p.power || 0), 0);

  let hSlotWins = 0;
  let gSlotWins = 0;
  for (const pos of RANKED_CORE_POSITIONS) {
    const hp = (hostPicks || []).find((p) => p.position === pos)?.power ?? 0;
    const gp = (guestPicks || []).find((p) => p.position === pos)?.power ?? 0;
    if (hp > gp) hSlotWins += 1;
    else if (gp > hp) gSlotWins += 1;
  }

  let winnerUid = null;
  let decidedBy = "draw";
  let reasonLabel =
    "Shared Draw — Tied on Total Score, Highest Card Score & Position Wins";

  if (hTotal !== gTotal) {
    winnerUid = hTotal > gTotal ? hostUid : guestUid;
    decidedBy = "score";
    reasonLabel = "Higher Total Placement Score";
  } else if (hBest !== gBest) {
    winnerUid = hBest > gBest ? hostUid : guestUid;
    decidedBy = "tiebreaker_highest_card";
    reasonLabel = `Tiebreaker 1: Highest Single-Card Score (${Math.max(hBest, gBest)})`;
  } else if (hSlotWins !== gSlotWins) {
    winnerUid = hSlotWins > gSlotWins ? hostUid : guestUid;
    decidedBy = "tiebreaker_slot_wins";
    reasonLabel = `Tiebreaker 2: More Head-to-Head Position Wins (${Math.max(hSlotWins, gSlotWins)}/8)`;
  }

  return {
    winnerUid,
    decidedBy,
    reasonLabel,
    hostTotalScore: hTotal,
    guestTotalScore: gTotal,
    hostHighestScore: hBest,
    guestHighestScore: gBest,
    hostSlotWins: hSlotWins,
    guestSlotWins: gSlotWins,
  };
}

export function startRankedDraft(room, now = Date.now()) {
  const deck = drawRankedDeck(room.selectedAnimeIds, 8);
  room.mode = "ranked";
  room.status = "drafting";
  room.round = 1;
  room.rankedDeckIds = deck;
  room.sharedCharacterId = deck[0] ?? null;
  room.roundDeadlineAt = now + RANKED_ROUND_DURATION_MS;
  room.winnerUid = null;
  room.forfeitedByUid = null;
  room.endReason = null;
  room.rankedResult = null;
  for (const p of [room.host, room.guest]) {
    if (!p) continue;
    p.ready = true;
    p.picks = [];
    p.submittedRound = 0;
    p.currentCharacterId = null;
    p.usedCharacterIds = [];
    p.rollLocked = false;
    p.rerollUsed = false;
    p.rematchRequested = false;
    p.selectedPowerPosition = null;
    p.selectedAscension = null;
    p.selectedDisruption = null;
  }
}

function advanceRankedRoundOrComplete(room, now) {
  if (
    !room.host ||
    !room.guest ||
    room.host.submittedRound < room.round ||
    room.guest.submittedRound < room.round
  ) {
    return false;
  }

  if (room.round >= 8) {
    room.status = "complete";
    room.endReason = "normal";
    room.sharedCharacterId = null;
    room.roundDeadlineAt = null;
    const outcome = resolveRankedOutcome(
      room.host.uid,
      room.host.picks,
      room.guest.uid,
      room.guest.picks
    );
    room.winnerUid = outcome.winnerUid;
    room.rankedResult = outcome;
  } else {
    room.round += 1;
    room.sharedCharacterId = room.rankedDeckIds?.[room.round - 1] ?? null;
    room.roundDeadlineAt = now + RANKED_ROUND_DURATION_MS;
  }
  return true;
}

export function submitRankedPick(room, player, position, now = Date.now()) {
  if (room.mode !== "ranked" || room.status !== "drafting") {
    return { ok: false, error: "Match is not actively drafting in Ranked mode." };
  }
  if (!RANKED_CORE_POSITIONS.includes(position)) {
    return { ok: false, error: "Invalid Core Position." };
  }
  if (player.submittedRound >= room.round) {
    return { ok: false, error: "You already locked in a placement for this round." };
  }
  if ((player.picks || []).some((p) => p.position === position)) {
    return { ok: false, error: `${position} is already filled.` };
  }
  const charId = room.rankedDeckIds?.[room.round - 1] || room.sharedCharacterId;
  if (!charId) {
    return { ok: false, error: "No active round card found." };
  }
  const scored = scoreRankedPlacement(charId, position);
  if (!scored) {
    return { ok: false, error: "Unable to score character placement." };
  }
  player.picks = [
    ...(player.picks || []),
    {
      round: room.round,
      characterId: charId,
      position,
      power: scored.power,
      grade: scored.grade,
      autoPlaced: false,
    },
  ];
  player.usedCharacterIds = Array.from(
    new Set([...(player.usedCharacterIds || []), charId])
  );
  player.submittedRound = room.round;
  advanceRankedRoundOrComplete(room, now);
  return { ok: true };
}

export function enforceRankedTimeout(room, now = Date.now()) {
  if (room.mode !== "ranked" || room.status !== "drafting" || !room.roundDeadlineAt) {
    return false;
  }
  let changed = false;
  let guard = 0;
  while (
    room.status === "drafting" &&
    room.roundDeadlineAt &&
    now >= room.roundDeadlineAt &&
    guard < 8
  ) {
    guard += 1;
    const stepTime = room.roundDeadlineAt;
    const charId = room.rankedDeckIds?.[room.round - 1] || room.sharedCharacterId;
    if (!charId) break;

    for (const player of [room.host, room.guest]) {
      if (!player || player.submittedRound >= room.round) continue;
      const openPos = RANKED_CORE_POSITIONS.find(
        (pos) => !(player.picks || []).some((p) => p.position === pos)
      );
      if (!openPos) {
        player.submittedRound = room.round;
        continue;
      }
      const scored = scoreRankedPlacement(charId, openPos);
      player.picks = [
        ...(player.picks || []),
        {
          round: room.round,
          characterId: charId,
          position: openPos,
          power: scored?.power ?? 0,
          grade: scored?.grade ?? "F",
          autoPlaced: true,
        },
      ];
      player.usedCharacterIds = Array.from(
        new Set([...(player.usedCharacterIds || []), charId])
      );
      player.submittedRound = room.round;
      changed = true;
    }

    if (advanceRankedRoundOrComplete(room, stepTime)) {
      changed = true;
    } else {
      break;
    }
  }
  return changed;
}

export function resetRoomToLobby(room) {
  if (room.status === "complete") {
    room.gameNumber = (room.gameNumber || 1) + 1;
  }
  room.status = "lobby";
  room.round = 0;
  room.rankedDeckIds = [];
  room.sharedCharacterId = null;
  room.roundDeadlineAt = null;
  room.winnerUid = null;
  room.forfeitedByUid = null;
  room.endReason = null;
  room.rankedResult = null;
  for (const p of [room.host, room.guest]) {
    if (!p) continue;
    p.ready = false;
    p.picks = [];
    p.submittedRound = 0;
    p.currentCharacterId = null;
    p.usedCharacterIds = [];
    p.rollLocked = false;
    p.rerollUsed = false;
    p.rematchRequested = false;
    p.selectedPowerPosition = null;
    p.selectedAscension = null;
    p.selectedDisruption = null;
  }
}

export function sanitizeRoomForViewer(room, viewerUid = "") {
  const clone = JSON.parse(JSON.stringify(room));
  delete clone.rankedDeckIds;

  if (clone.mode === "ranked" && clone.status === "drafting") {
    const isHost = Boolean(viewerUid && clone.host?.uid === viewerUid);
    const isGuest = Boolean(viewerUid && clone.guest?.uid === viewerUid);
    const viewer = isHost ? clone.host : isGuest ? clone.guest : null;
    const opp = isHost ? clone.guest : isGuest ? clone.host : null;
    if (opp && (!viewer || viewer.submittedRound < clone.round)) {
      opp.picks = (opp.picks || []).filter((p) => p.round !== clone.round);
    }
  }
  return clone;
}
