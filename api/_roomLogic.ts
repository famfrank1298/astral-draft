import { neon } from "@neondatabase/serverless";

export const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ROOM_TTL_MS = 30 * 60 * 1000;
export const HEARTBEAT_STALE_MS = 12 * 1000;
export const LOBBY_HOST_GRACE_MS = 45 * 1000;

export const POWER_POSITIONS = [
  "Juggernaut",
  "Guardian",
  "Battle Genius",
  "Wildcard",
  "Specialist",
  "Prodigy",
  "Apex",
  "One Man Army",
  "Decoy",
];

export const ASCENSIONS = [
  "Comeback Story",
  "Perfect Chemistry",
  "Elite Core",
  "Second Wind",
  "Power Surge",
  "Master Tactician",
  "Balanced Formation",
  "Underdogs",
  "Momentum",
  "Star Player",
  "Chain Reaction",
  "Command Structure",
  "Unstoppable Force",
  "Utility Network",
  "Last Stand",
  "Dynamic Duo",
  "Perfect Fit",
  "Power Through Numbers",
  "Anime Alliance",
  "Anchor Point",
  "Strike Team",
  "Wide Formation",
  "One for All",
  "All for One",
];

export const DISRUPTIONS = [
  "Sabotage",
  "Pressure Point",
  "Disrupt Formation",
  "Break the Line",
  "Cut the Supply",
  "Target Lock",
  "Anti-Synergy",
  "Crush Momentum",
  "Expose Weakness",
  "Level the Field",
  "Isolation",
  "Decapitation Strike",
  "Disarm",
  "Fortress Breaker",
];

export interface PlayerSnapshot {
  uid: string;
  name: string;
  ready: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  lastSeenAt: number;
  powerPositionChoices: string[];
  selectedPowerPosition: string | null;
  ascensionChoices: string[];
  selectedAscension: string | null;
  disruptionChoices: string[];
  selectedDisruption: string | null;
  currentCharacterId: string | null;
  rollLocked: boolean;
  rerollUsed: boolean;
  usedCharacterIds: string[];
  picks: unknown[];
  submittedRound: number;
  rematchRequested: boolean;
}

export interface RoomState {
  code: string;
  version: number;
  initialized: boolean;
  createdAt: number;
  expiresAt: number;
  mode: "standard" | "ranked";
  status:
    | "lobby"
    | "power-selection"
    | "drafting"
    | "ascension"
    | "disruption"
    | "complete";
  round: number;
  gameNumber: number;
  selectedAnimeIds: string[];
  rankedDeckIds?: string[];
  sharedCharacterId?: string | null;
  roundDeadlineAt?: number | null;
  rankedResult?: {
    winnerUid: string | null;
    decidedBy: string;
    reasonLabel: string;
    hostTotalScore: number;
    guestTotalScore: number;
    hostHighestScore: number;
    guestHighestScore: number;
    hostSlotWins: number;
    guestSlotWins: number;
  } | null;
  host: PlayerSnapshot | null;
  guest: PlayerSnapshot | null;
  winnerUid: string | null;
  forfeitedByUid: string | null;
  endReason: "normal" | "forfeit" | null;
  closedReason: string | null;
}

export interface VercelRequestLike {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
  end: () => void;
}

export function getSql() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not configured.");
  }
  return neon(url);
}

export function setCors(res: VercelResponseLike) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

export function parseBody(req: VercelRequestLike): Record<string, unknown> {
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  if (req.body && typeof req.body === "object") {
    return req.body as Record<string, unknown>;
  }
  return {};
}

export function generateRoomCode(len = 5): string {
  let code = "";
  for (let i = 0; i < len; i++) {
    code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return code;
}

export function pickThree(list: string[]): string[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, 3);
}

export function createPlayer(uid: string, name: string, now = Date.now()): PlayerSnapshot {
  return {
    uid,
    name,
    ready: false,
    connected: true,
    disconnectedAt: null,
    lastSeenAt: now,
    powerPositionChoices: pickThree(POWER_POSITIONS),
    selectedPowerPosition: null,
    ascensionChoices: pickThree(ASCENSIONS),
    selectedAscension: null,
    disruptionChoices: pickThree(DISRUPTIONS),
    selectedDisruption: null,
    currentCharacterId: null,
    rollLocked: false,
    rerollUsed: false,
    usedCharacterIds: [],
    picks: [],
    submittedRound: 0,
    rematchRequested: false,
  };
}

export function refreshPresence(room: RoomState, now = Date.now()): boolean {
  let changed = false;
  for (const player of [room.host, room.guest]) {
    if (!player) continue;
    if (player.connected && now - (player.lastSeenAt || now) > HEARTBEAT_STALE_MS) {
      player.connected = false;
      player.disconnectedAt = now;
      changed = true;
    }
  }
  if (
    room.status === "lobby" &&
    room.host &&
    !room.host.connected &&
    room.host.disconnectedAt &&
    now - room.host.disconnectedAt > LOBBY_HOST_GRACE_MS
  ) {
    room.closedReason = "Host disconnected and did not return.";
    changed = true;
  }
  if (
    room.status === "lobby" &&
    room.guest &&
    !room.guest.connected &&
    room.guest.disconnectedAt &&
    now - room.guest.disconnectedAt > LOBBY_HOST_GRACE_MS
  ) {
    room.guest = null;
    if (room.host) room.host.ready = false;
    changed = true;
  }
  return changed;
}

export async function ensureTables(sql: ReturnType<typeof neon>) {
  await sql`
    CREATE TABLE IF NOT EXISTS animaestro_rooms (
      code TEXT PRIMARY KEY,
      state JSONB NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS animaestro_matchmake_queue (
      id INTEGER PRIMARY KEY,
      waiting_uid TEXT,
      matched_code TEXT,
      matched_for_uid TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
}
