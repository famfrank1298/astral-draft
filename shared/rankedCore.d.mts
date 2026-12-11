export const RANKED_ROUND_DURATION_MS: number;
export const RANKED_CORE_POSITIONS: string[];

export function drawRankedDeck(
  selectedAnimeIds?: string[],
  count?: number
): string[];

export function scoreRankedPlacement(
  characterId: string,
  position: string
): {
  characterId: string;
  position: string;
  power: number;
  grade: string;
} | null;

export function resolveRankedOutcome(
  hostUid: string,
  hostPicks: unknown[],
  guestUid: string,
  guestPicks: unknown[]
): {
  winnerUid: string | null;
  decidedBy: string;
  reasonLabel: string;
  hostTotalScore: number;
  guestTotalScore: number;
  hostHighestScore: number;
  guestHighestScore: number;
  hostSlotWins: number;
  guestSlotWins: number;
};

export function startRankedDraft(room: object, now?: number): void;

export function submitRankedPick(
  room: object,
  player: object,
  position: string,
  now?: number
): { ok: boolean; error?: string };

export function enforceRankedTimeout(room: object, now?: number): boolean;

export function resetRoomToLobby(room: object): void;

export function sanitizeRoomForViewer<T extends object>(
  room: T,
  viewerUid?: string
): T;
