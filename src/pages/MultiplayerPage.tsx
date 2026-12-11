import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  Award,
  Check,
  Clock,
  Copy,
  EyeOff,
  Flag,
  History,
  Link2,
  ListFilter,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Wifi,
  WifiOff,
  Zap,
} from "lucide-react";
import { useDraftConfig } from "../context/DraftConfigContext.tsx";
import {
  CORE_POSITIONS,
  POWER_POSITION_META,
} from "../engine/positions.ts";
import {
  drawRandomUnseenCharacter,
  filterCharactersByAnimeIds,
  validatePoolSize,
} from "../engine/pool.ts";
import {
  ASCENSIONS,
  applyTeamSynergies,
  createDraftPick,
  DISRUPTIONS,
  pickRandomKeys,
  rollWildcardStats,
} from "../engine/scoring.ts";
import {
  RANKED_ROUND_DURATION_MS,
  resolveMultiplayerMatch,
  resolveRankedMatch,
  type MultiplayerMatchOutcome,
  type RankedMatchOutcome,
  type RankedPickEntry,
} from "../engine/multiplayer.ts";
import { getPickGradeFromPower } from "../engine/scoring.ts";
import type {
  AscensionId,
  Character,
  DisruptionId,
  DraftPick,
  DraftPosition,
  PowerPosition,
} from "../types/game.ts";
import { CharacterCard } from "../components/CharacterCard.tsx";
import { PositionSlotCard } from "../components/PositionSlotCard.tsx";
import { BreakdownToggle } from "../components/BreakdownToggle.tsx";
import { HowToPlayModal } from "../components/RevealOverlays.tsx";
import {
  playClickSfx,
  playLockSfx,
  playRerollSfx,
  playSelectSlotSfx,
  playWinSfx,
} from "../utils/sfx.ts";

const HISTORY_KEY = "animaestro.mp-history.v1";
const RANKED_RECORD_KEY = "animaestro.ranked-record.v1";
const NAME_KEY = "animaestro.mp-name.v1";
const UID_KEY = "animaestro.mp-uid.v1";
const ACTIVE_ROOM_KEY = "animaestro.mp-active-room.v1";

function getMultiplayerEndpoints(): {
  mode: "ws" | "http";
  httpBase: string;
  wsBase: string;
} | null {
  const envUrl = (
    import.meta.env.VITE_MULTIPLAYER_WS_URL as string | undefined
  )?.trim();
  if (envUrl) {
    const clean = envUrl.replace(/\/$/, "");
    return {
      mode: "ws",
      httpBase: clean.replace(/^ws/, "http"),
      wsBase: clean.replace(/^http/, "ws"),
    };
  }
  if (
    typeof window !== "undefined" &&
    !window.location.hostname.endsWith("github.io")
  ) {
    const isLocalHost =
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";
    const protoWs = window.location.protocol === "https:" ? "wss:" : "ws:";
    return {
      mode: isLocalHost ? "ws" : "http",
      httpBase: window.location.origin,
      wsBase: `${protoWs}//${window.location.host}`,
    };
  }
  return null;
}

interface MatchHistoryEntry {
  id: string;
  mode: "local" | "online" | "ranked";
  opponentName: string;
  result: "win" | "loss" | "draw";
  myPoints: number;
  oppPoints: number;
  myPower: number;
  oppPower: number;
  date: string;
}

interface RankedRecord {
  wins: number;
  losses: number;
  draws: number;
}

function loadRankedRecord(): RankedRecord {
  try {
    const raw = window.localStorage.getItem(RANKED_RECORD_KEY);
    if (!raw) return { wins: 0, losses: 0, draws: 0 };
    const parsed = JSON.parse(raw) as Partial<RankedRecord>;
    return {
      wins: Number(parsed.wins || 0),
      losses: Number(parsed.losses || 0),
      draws: Number(parsed.draws || 0),
    };
  } catch {
    return { wins: 0, losses: 0, draws: 0 };
  }
}

function updateRankedRecord(result: "win" | "loss" | "draw"): RankedRecord {
  const cur = loadRankedRecord();
  const next: RankedRecord = {
    wins: cur.wins + (result === "win" ? 1 : 0),
    losses: cur.losses + (result === "loss" ? 1 : 0),
    draws: cur.draws + (result === "draw" ? 1 : 0),
  };
  try {
    window.localStorage.setItem(RANKED_RECORD_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

interface LocalPlayerState {
  id: string;
  name: string;
  powerChoices: PowerPosition[];
  powerPosition: PowerPosition | null;
  ascensionChoices: AscensionId[];
  ascension: AscensionId | null;
  disruptionChoices: DisruptionId[];
  disruption: DisruptionId | null;
  usedIds: string[];
  currentChar: Character | null;
  rerollUsed: boolean;
  picks: DraftPick[];
}

type LocalPhase =
  | "lobby"
  | "power-selection"
  | "drafting"
  | "ascension"
  | "disruption"
  | "complete";

function loadHistory(): MatchHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as MatchHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

function appendHistory(entry: MatchHistoryEntry): MatchHistoryEntry[] {
  const next = [entry, ...loadHistory()].slice(0, 8);
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

function getOrCreateUid(): string {
  try {
    const existing = window.sessionStorage.getItem(UID_KEY);
    if (existing) return existing;
    const created = crypto.randomUUID();
    window.sessionStorage.setItem(UID_KEY, created);
    return created;
  } catch {
    return "guest-" + Math.random().toString(36).slice(2, 10);
  }
}

interface RemoteRankedPickRaw {
  round?: number;
  characterId?: string;
  position: DraftPosition;
  power: number;
  grade?: string;
  autoPlaced?: boolean;
  character?: Character;
}

interface RemotePlayerSnapshot {
  uid: string;
  name: string;
  ready: boolean;
  connected?: boolean;
  disconnectedAt?: number | null;
  powerPositionChoices: PowerPosition[];
  selectedPowerPosition: PowerPosition | null;
  ascensionChoices: AscensionId[];
  selectedAscension: AscensionId | null;
  disruptionChoices: DisruptionId[];
  selectedDisruption: DisruptionId | null;
  currentCharacterId: string | null;
  rollLocked: boolean;
  rerollUsed: boolean;
  usedCharacterIds: string[];
  picks: Array<DraftPick | RemoteRankedPickRaw>;
  submittedRound: number;
  rematchRequested: boolean;
}

interface RemoteRoomState {
  code: string;
  mode?: "standard" | "ranked";
  status: LocalPhase;
  round: number;
  gameNumber: number;
  selectedAnimeIds: string[];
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
  host: RemotePlayerSnapshot | null;
  guest: RemotePlayerSnapshot | null;
  winnerUid: string | null;
  forfeitedByUid: string | null;
  endReason: "normal" | "forfeit" | null;
  closedReason?: string | null;
  expiresAt?: number;
}

function toDraftPick(
  raw: DraftPick | RemoteRankedPickRaw,
  allCharacters: readonly Character[]
): DraftPick | null {
  if ("character" in raw && raw.character && "basePower" in raw) {
    return raw as DraftPick;
  }
  const r = raw as RemoteRankedPickRaw;
  const char =
    r.character ?? allCharacters.find((c) => c.id === r.characterId) ?? null;
  if (!char) return null;
  return {
    character: char,
    position: r.position,
    basePower: r.power,
    power: r.power,
    grade: (r.grade as DraftPick["grade"]) || getPickGradeFromPower(r.power),
    hasSynergy: false,
    seriesLinkBonus: 0,
    hasDynamicDuo: false,
    dynamicDuoTier: null,
    dynamicDuoPartnerId: null,
    dynamicDuoBonus: 0,
    ascensionBonus: 0,
    disruptionPenalty: 0,
    wildcardStats: undefined,
  };
}

function toRankedPickEntry(
  raw: DraftPick | RemoteRankedPickRaw,
  idx: number
): RankedPickEntry {
  const r = raw as RemoteRankedPickRaw;
  return {
    round: r.round ?? idx + 1,
    characterId:
      r.characterId ?? ("character" in raw && raw.character ? raw.character.id : ""),
    position: raw.position,
    power: raw.power,
    grade: raw.grade || getPickGradeFromPower(raw.power),
    autoPlaced: Boolean(r.autoPlaced),
  };
}

export function MultiplayerPage() {
  const { datasetReady } = useDraftConfig();
  if (!datasetReady) {
    return (
      <div className="flex min-h-[60dvh] items-center justify-center text-sm font-bold text-amber-200">
        Loading Arena Roster…
      </div>
    );
  }
  return <MultiplayerInner />;
}

function MultiplayerInner() {
  const { allAnime, selectedPoolCharacters, selectedAnimeIds, allCharacters } =
    useDraftConfig();
  const [searchParams, setSearchParams] = useSearchParams();
  const endpoints = useMemo(() => getMultiplayerEndpoints(), []);

  const poolCheck = useMemo(
    () => validatePoolSize(selectedPoolCharacters.length, "multiplayer"),
    [selectedPoolCharacters.length]
  );

  const [tab, setTab] = useState<"local" | "online">(() => {
    if (searchParams.get("room")) return "online";
    try {
      if (window.sessionStorage.getItem(ACTIVE_ROOM_KEY) && endpoints) {
        return "online";
      }
    } catch {
      // ignore
    }
    return endpoints ? "online" : "local";
  });
  const [showRules, setShowRules] = useState(false);
  const [history, setHistory] = useState<MatchHistoryEntry[]>(() => loadHistory());
  const [rankedRecord, setRankedRecord] = useState<RankedRecord>(() =>
    loadRankedRecord()
  );
  const [createRoomMode, setCreateRoomMode] = useState<"standard" | "ranked">(
    "standard"
  );

  // Pass-and-Play Local 1v1 State
  const [p1NameInput, setP1NameInput] = useState("Player 1");
  const [p2NameInput, setP2NameInput] = useState("Player 2");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("lobby");
  const [localRound, setLocalRound] = useState(1);
  const [activePlayerIdx, setActivePlayerIdx] = useState<0 | 1>(0);
  const [handoffVeil, setHandoffVeil] = useState<string | null>(null);
  const [players, setPlayers] = useState<[LocalPlayerState, LocalPlayerState] | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<DraftPosition | null>(null);
  const [localOutcome, setLocalOutcome] = useState<MultiplayerMatchOutcome | null>(null);
  const [forfeitWinner, setForfeitWinner] = useState<string | null>(null);

  // Online Room State
  const [myUid] = useState<string>(() => getOrCreateUid());
  const [myName, setMyName] = useState<string>(() => {
    try {
      return window.localStorage.getItem(NAME_KEY) || "Challenger";
    } catch {
      return "Challenger";
    }
  });
  const [roomCodeInput, setRoomCodeInput] = useState(
    () => (searchParams.get("room") || "").toUpperCase().slice(0, 6)
  );
  const [onlineError, setOnlineError] = useState("");
  const [onlineNotice, setOnlineNotice] = useState("");
  const [searchingQueue, setSearchingQueue] = useState(false);
  const [connectingRoom, setConnectingRoom] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [roomState, setRoomState] = useState<RemoteRoomState | null>(null);
  const [onlineOutcome, setOnlineOutcome] = useState<MultiplayerMatchOutcome | null>(null);
  const [rankedOutcome, setRankedOutcome] = useState<RankedMatchOutcome | null>(null);
  const [rankedSecondsLeft, setRankedSecondsLeft] = useState<number>(
    Math.round(RANKED_ROUND_DURATION_MS / 1000)
  );
  const [selectedOnlineSlot, setSelectedOnlineSlot] = useState<DraftPosition | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const queueWsRef = useRef<WebSocket | null>(null);
  const httpPollRef = useRef<number | null>(null);
  const queuePollRef = useRef<number | null>(null);
  const activeCodeRef = useRef<string | null>(null);
  const manualLeaveRef = useRef(false);
  const reconnectTimerRef = useRef<number | null>(null);
  const recordedGamesRef = useRef<Set<number>>(new Set());
  const prevOnlineDraftKeyRef = useRef<string>("");
  const connectRoomRef = useRef<
    ((rawCode: string, isReconnectAttempt?: boolean) => Promise<void>) | null
  >(null);

  const clearActiveRoomSession = useCallback(() => {
    activeCodeRef.current = null;
    if (httpPollRef.current) {
      window.clearInterval(httpPollRef.current);
      httpPollRef.current = null;
    }
    try {
      window.sessionStorage.removeItem(ACTIVE_ROOM_KEY);
    } catch {
      // ignore
    }
  }, []);

  const dispatchAction = useCallback(
    async (
      code: string,
      payload: Record<string, unknown>,
      onRoomState?: (room: RemoteRoomState) => void
    ) => {
      if (!endpoints) return;
      if (endpoints.mode === "ws") {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify(payload));
        }
        return;
      }
      try {
        const resp = await fetch(
          `${endpoints.httpBase}/api/rooms/${encodeURIComponent(code)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...payload,
              uid: myUid,
              name: myName.trim() || "Challenger",
            }),
          }
        );
        const data = (await resp.json().catch(() => ({}))) as {
          room?: RemoteRoomState;
          room_closed?: boolean;
          reason?: string;
          error?: string;
        };
        if (data.room_closed) {
          manualLeaveRef.current = true;
          clearActiveRoomSession();
          setRoomState(null);
          setOnlineOutcome(null);
          setOnlineNotice(data.reason || "The room was closed.");
          return;
        }
        if (resp.ok && data.room && onRoomState) {
          onRoomState(data.room);
        }
      } catch {
        // transient network hiccup; next poll will reconcile
      }
    },
    [clearActiveRoomSession, endpoints, myName, myUid]
  );

  const applyIncomingRoomState = useCallback(
    (room: RemoteRoomState) => {
      setRoomState(room);
      const isHost = room.host?.uid === myUid;
      const me = isHost ? room.host : room.guest;
      const opp = isHost ? room.guest : room.host;
      const isRanked = (room.mode || "standard") === "ranked";
      const draftKey = `${room.code}:${room.gameNumber}:${room.status}:${room.round}`;
      if (
        draftKey !== prevOnlineDraftKeyRef.current ||
        room.status !== "drafting" ||
        (me && me.submittedRound >= room.round)
      ) {
        prevOnlineDraftKeyRef.current = draftKey;
        setSelectedOnlineSlot(null);
      }

      if (room.status !== "complete") {
        setOnlineOutcome(null);
        setRankedOutcome(null);
      }

      if (
        !isRanked &&
        room.status === "drafting" &&
        me &&
        !me.currentCharacterId &&
        me.submittedRound < room.round
      ) {
        const roomPool =
          room.selectedAnimeIds.length > 0
            ? filterCharactersByAnimeIds(
                allCharacters,
                allAnime,
                room.selectedAnimeIds
              )
            : selectedPoolCharacters;
        const drawPool =
          roomPool.length >= 10 ? roomPool : selectedPoolCharacters;
        const drawn = drawRandomUnseenCharacter(drawPool, me.usedCharacterIds);
        if (drawn) {
          void dispatchAction(room.code, {
            type: "sync_draw",
            characterId: drawn.id,
          });
        }
      }

      if (isRanked && room.status === "complete" && room.host && room.guest) {
        const hostEntries = room.host.picks.map(toRankedPickEntry);
        const guestEntries = room.guest.picks.map(toRankedPickEntry);
        const res = resolveRankedMatch(
          { id: room.host.uid, picks: hostEntries },
          { id: room.guest.uid, picks: guestEntries }
        );
        setRankedOutcome(res);
        if (!recordedGamesRef.current.has(room.gameNumber)) {
          recordedGamesRef.current.add(room.gameNumber);
          playWinSfx();
          const effectiveWinnerUid =
            room.endReason === "forfeit" ? room.winnerUid : res.winnerId;
          const matchResult =
            effectiveWinnerUid === myUid
              ? "win"
              : effectiveWinnerUid === null
              ? "draw"
              : "loss";
          const myTotal = isHost ? res.p1TotalScore : res.p2TotalScore;
          const oppTotal = isHost ? res.p2TotalScore : res.p1TotalScore;
          const myWins = isHost ? res.p1SlotWins : res.p2SlotWins;
          const oppWins = isHost ? res.p2SlotWins : res.p1SlotWins;
          setRankedRecord(updateRankedRecord(matchResult));
          setHistory(
            appendHistory({
              id: crypto.randomUUID(),
              mode: "ranked",
              opponentName: opp?.name || "Opponent",
              result: matchResult,
              myPoints: myWins,
              oppPoints: oppWins,
              myPower: myTotal,
              oppPower: oppTotal,
              date: new Date().toLocaleDateString(),
            })
          );
        }
        return;
      }

      if (
        !isRanked &&
        room.status === "complete" &&
        room.endReason === "normal" &&
        room.host &&
        room.guest &&
        room.host.selectedPowerPosition &&
        room.guest.selectedPowerPosition &&
        room.host.selectedAscension &&
        room.guest.selectedAscension &&
        room.host.selectedDisruption &&
        room.guest.selectedDisruption
      ) {
        const res = resolveMultiplayerMatch(
          {
            id: room.host.uid,
            name: room.host.name,
            powerPosition: room.host.selectedPowerPosition,
            ascension: room.host.selectedAscension,
            disruption: room.host.selectedDisruption,
            picks: room.host.picks
              .map((p) => toDraftPick(p, allCharacters))
              .filter((p): p is DraftPick => Boolean(p)),
          },
          {
            id: room.guest.uid,
            name: room.guest.name,
            powerPosition: room.guest.selectedPowerPosition,
            ascension: room.guest.selectedAscension,
            disruption: room.guest.selectedDisruption,
            picks: room.guest.picks
              .map((p) => toDraftPick(p, allCharacters))
              .filter((p): p is DraftPick => Boolean(p)),
          },
          allCharacters
        );
        setOnlineOutcome(res);
        if (!room.winnerUid && isHost && res.winnerId) {
          void dispatchAction(room.code, {
            type: "finalize_winner",
            winnerUid: res.winnerId,
          });
        }
        if (!recordedGamesRef.current.has(room.gameNumber)) {
          recordedGamesRef.current.add(room.gameNumber);
          playWinSfx();
          const myPts = isHost ? res.p1Points : res.p2Points;
          const oppPts = isHost ? res.p2Points : res.p1Points;
          const myPow = isHost ? res.p1TotalPower : res.p2TotalPower;
          const oppPow = isHost ? res.p2TotalPower : res.p1TotalPower;
          const matchResult =
            res.winnerId === myUid
              ? "win"
              : res.winnerId === null
              ? "draw"
              : "loss";
          setHistory(
            appendHistory({
              id: crypto.randomUUID(),
              mode: "online",
              opponentName: opp?.name || "Opponent",
              result: matchResult,
              myPoints: myPts,
              oppPoints: oppPts,
              myPower: myPow,
              oppPower: oppPow,
              date: new Date().toLocaleDateString(),
            })
          );
        }
      }
    },
    [allAnime, allCharacters, dispatchAction, myUid, selectedPoolCharacters]
  );

  const connectRoom = useCallback(
    async (rawCode: string, isReconnectAttempt = false) => {
      if (!endpoints) {
        setOnlineError(
          "Online multiplayer server is unavailable here. Use Pass-and-Play or configure VITE_MULTIPLAYER_WS_URL."
        );
        return;
      }
      const code = rawCode.trim().toUpperCase();
      if (!/^[A-Z0-9]{4,8}$/.test(code)) {
        setOnlineError("Enter a valid 4 to 6 character room code.");
        return;
      }

      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (httpPollRef.current) {
        window.clearInterval(httpPollRef.current);
        httpPollRef.current = null;
      }

      manualLeaveRef.current = false;
      if (!isReconnectAttempt) {
        setConnectingRoom(true);
        setOnlineError("");
        setOnlineNotice("");
      }

      if (endpoints.mode === "http") {
        try {
          const joinResp = await fetch(
            `${endpoints.httpBase}/api/rooms/${encodeURIComponent(code)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                type: "join",
                uid: myUid,
                name: myName.trim() || "Challenger",
              }),
            }
          );
          const joinData = (await joinResp.json().catch(() => ({}))) as {
            room?: RemoteRoomState;
            error?: string;
          };
          if (!joinResp.ok || !joinData.room) {
            clearActiveRoomSession();
            setRoomState(null);
            setOnlineOutcome(null);
            setConnectingRoom(false);
            setReconnecting(false);
            setOnlineError(
              joinData.error ||
                (joinResp.status === 409
                  ? "This room is already full (2/2 players)."
                  : "Room code not found or expired.")
            );
            return;
          }

          activeCodeRef.current = code;
          try {
            window.sessionStorage.setItem(ACTIVE_ROOM_KEY, code);
          } catch {
            // ignore
          }
          setConnectingRoom(false);
          setReconnecting(false);
          setOnlineError("");
          applyIncomingRoomState(joinData.room);

          httpPollRef.current = window.setInterval(async () => {
            if (manualLeaveRef.current || activeCodeRef.current !== code) return;
            try {
              const pollResp = await fetch(
                `${endpoints.httpBase}/api/rooms/${encodeURIComponent(
                  code
                )}?uid=${encodeURIComponent(myUid)}&view=state`
              );
              const pollData = (await pollResp.json().catch(() => ({}))) as {
                room?: RemoteRoomState;
                error?: string;
                code?: string;
              };
              if (pollResp.status === 410 || pollResp.status === 404) {
                manualLeaveRef.current = true;
                clearActiveRoomSession();
                setRoomState(null);
                setOnlineOutcome(null);
                setReconnecting(false);
                setOnlineNotice(pollData.error || "The room was closed.");
                return;
              }
              if (pollResp.ok && pollData.room) {
                setReconnecting(false);
                applyIncomingRoomState(pollData.room);
              }
            } catch {
              setReconnecting(true);
            }
          }, 700);
        } catch {
          setConnectingRoom(false);
          setOnlineError("Could not reach the multiplayer server.");
        }
        return;
      }

      // WebSocket mode pre-validation
      try {
        const checkResp = await fetch(
          `${endpoints.httpBase}/api/rooms/${encodeURIComponent(code)}?uid=${encodeURIComponent(
            myUid
          )}`
        );
        if (!checkResp.ok) {
          const errData = (await checkResp.json().catch(() => ({}))) as {
            error?: string;
          };
          clearActiveRoomSession();
          setRoomState(null);
          setOnlineOutcome(null);
          setReconnecting(false);
          setConnectingRoom(false);
          setOnlineError(
            errData.error ||
              (checkResp.status === 409
                ? "This room is already full (2/2 players)."
                : "Room code not found or expired.")
          );
          return;
        }
      } catch {
        if (!isReconnectAttempt) {
          setConnectingRoom(false);
          setOnlineError("Could not reach the multiplayer server.");
          return;
        }
      }

      wsRef.current?.close();
      const ws = new WebSocket(
        `${endpoints.wsBase}/ws/room/${code}?uid=${encodeURIComponent(
          myUid
        )}&name=${encodeURIComponent(myName.trim() || "Challenger")}`
      );
      wsRef.current = ws;
      activeCodeRef.current = code;

      ws.onopen = () => {
        setConnectingRoom(false);
        setReconnecting(false);
        setOnlineError("");
        try {
          window.sessionStorage.setItem(ACTIVE_ROOM_KEY, code);
        } catch {
          // ignore
        }
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data));
          if (msg.type === "error") {
            manualLeaveRef.current = true;
            clearActiveRoomSession();
            setConnectingRoom(false);
            setReconnecting(false);
            setRoomState(null);
            setOnlineOutcome(null);
            setOnlineError(msg.message || "Unable to join room.");
            return;
          }

          if (msg.type === "room_closed") {
            manualLeaveRef.current = true;
            clearActiveRoomSession();
            setConnectingRoom(false);
            setReconnecting(false);
            setRoomState(null);
            setOnlineOutcome(null);
            setOnlineNotice(msg.reason || "The room was closed.");
            return;
          }

          if (msg.type === "state" && msg.room) {
            applyIncomingRoomState(msg.room as RemoteRoomState);
          }
        } catch {
          // ignore parse errors
        }
      };

      ws.onerror = () => {
        setConnectingRoom(false);
        if (!manualLeaveRef.current) {
          setRoomState((prev) => {
            if (!prev) setOnlineError("Could not connect to multiplayer room.");
            return prev;
          });
        }
      };

      ws.onclose = (evt) => {
        setConnectingRoom(false);
        if (manualLeaveRef.current) return;
        if (evt.code >= 4004) return;
        setReconnecting(true);
        reconnectTimerRef.current = window.setTimeout(() => {
          void connectRoomRef.current?.(code, true);
        }, 2000);
      };
    },
    [applyIncomingRoomState, clearActiveRoomSession, endpoints, myName, myUid]
  );

  useEffect(() => {
    connectRoomRef.current = connectRoom;
  }, [connectRoom]);

  useEffect(() => {
    const inviteCode = searchParams.get("room")?.trim().toUpperCase();
    if (inviteCode) {
      setSearchParams({}, { replace: true });
      const t = window.setTimeout(() => void connectRoomRef.current?.(inviteCode), 0);
      return () => window.clearTimeout(t);
    }
    try {
      const savedRoom = window.sessionStorage.getItem(ACTIVE_ROOM_KEY);
      if (savedRoom && endpoints) {
        const t = window.setTimeout(() => void connectRoomRef.current?.(savedRoom, true), 0);
        return () => window.clearTimeout(t);
      }
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      manualLeaveRef.current = true;
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (httpPollRef.current) {
        window.clearInterval(httpPollRef.current);
      }
      if (queuePollRef.current) {
        window.clearInterval(queuePollRef.current);
      }
      wsRef.current?.close();
      queueWsRef.current?.close();
    };
  }, []);

  // Countdown timer for Ranked rounds + immediate HTTP sync when deadline hits
  useEffect(() => {
    if (
      !roomState ||
      (roomState.mode || "standard") !== "ranked" ||
      roomState.status !== "drafting" ||
      !roomState.roundDeadlineAt
    ) {
      return;
    }
    const deadline = roomState.roundDeadlineAt;
    const code = roomState.code;
    let pokedAfterDeadline = false;

    const tick = () => {
      const remainingMs = deadline - Date.now();
      setRankedSecondsLeft(Math.max(0, Math.ceil(remainingMs / 1000)));
      if (remainingMs <= -150 && !pokedAfterDeadline && endpoints?.mode === "http") {
        pokedAfterDeadline = true;
        void fetch(
          `${endpoints.httpBase}/api/rooms/${encodeURIComponent(
            code
          )}?uid=${encodeURIComponent(myUid)}&view=state`
        )
          .then((r) => (r.ok ? r.json() : null))
          .then((d: { room?: RemoteRoomState } | null) => {
            if (d?.room) applyIncomingRoomState(d.room);
          })
          .catch(() => {});
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [
    applyIncomingRoomState,
    endpoints,
    myUid,
    roomState,
  ]);

  if (!poolCheck.valid) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-extrabold text-amber-200">
          Selected Pool Too Small
        </h1>
        <p className="mt-3 text-sm text-slate-300">{poolCheck.reason}</p>
        <Link
          to="/select/multiplayer"
          className="gold-cta mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold"
        >
          <ListFilter className="h-4 w-4" />
          Choose Anime Pool
        </Link>
      </div>
    );
  }

  // ==================== LOCAL PASS-AND-PLAY ENGINE ====================
  function createLocalPlayer(id: string, name: string): LocalPlayerState {
    return {
      id,
      name: name.trim() || (id === "p1" ? "Player 1" : "Player 2"),
      powerChoices: pickRandomKeys(POWER_POSITION_META, 3),
      powerPosition: null,
      ascensionChoices: pickRandomKeys(ASCENSIONS, 3),
      ascension: null,
      disruptionChoices: pickRandomKeys(DISRUPTIONS, 3),
      disruption: null,
      usedIds: [],
      currentChar: null,
      rerollUsed: false,
      picks: [],
    };
  }

  function startLocalMatch() {
    playClickSfx();
    const p1 = createLocalPlayer("p1", p1NameInput);
    const p2 = createLocalPlayer("p2", p2NameInput);
    setPlayers([p1, p2]);
    setLocalPhase("power-selection");
    setLocalRound(1);
    setActivePlayerIdx(0);
    setSelectedSlot(null);
    setLocalOutcome(null);
    setForfeitWinner(null);
    setHandoffVeil(null);
  }

  function handleLocalPowerSelect(pos: PowerPosition) {
    if (!players) return;
    playClickSfx();
    const copy: [LocalPlayerState, LocalPlayerState] = [
      { ...players[0] },
      { ...players[1] },
    ];
    copy[activePlayerIdx].powerPosition = pos;

    if (activePlayerIdx === 0) {
      setPlayers(copy);
      setActivePlayerIdx(1);
      setHandoffVeil(`Pass device to ${copy[1].name} to pick Power Position`);
    } else {
      // Draw initial round 1 cards for both
      const c1 = drawRandomUnseenCharacter(selectedPoolCharacters, []);
      const c2 = drawRandomUnseenCharacter(selectedPoolCharacters, []);
      copy[0].currentChar = c1;
      copy[1].currentChar = c2;
      setPlayers(copy);
      setLocalPhase("drafting");
      setLocalRound(1);
      setActivePlayerIdx(0);
      setHandoffVeil(`Pass device to ${copy[0].name} for Round 1 / 9`);
    }
  }

  function handleLocalReroll() {
    if (!players) return;
    const active = players[activePlayerIdx];
    if (active.rerollUsed || !active.currentChar) return;
    const nextUsed = [...active.usedIds, active.currentChar.id];
    const nextChar = drawRandomUnseenCharacter(selectedPoolCharacters, nextUsed);
    if (!nextChar) return;
    playRerollSfx();
    const copy: [LocalPlayerState, LocalPlayerState] = [
      { ...players[0] },
      { ...players[1] },
    ];
    copy[activePlayerIdx] = {
      ...active,
      usedIds: nextUsed,
      currentChar: nextChar,
      rerollUsed: true,
    };
    setPlayers(copy);
    setSelectedSlot(null);
  }

  function commitLocalPick(slot: DraftPosition) {
    if (!players) return;
    const active = players[activePlayerIdx];
    if (!active.currentChar || active.picks.some((p) => p.position === slot)) return;
    playLockSfx();

    const wildcardStats =
      slot === "Wildcard" ? rollWildcardStats() : undefined;
    const raw = createDraftPick(active.currentChar, slot, wildcardStats);
    const updatedPicks = applyTeamSynergies(
      [...active.picks, raw],
      allCharacters
    );
    const nextUsed = [...active.usedIds, active.currentChar.id];

    const copy: [LocalPlayerState, LocalPlayerState] = [
      { ...players[0] },
      { ...players[1] },
    ];
    copy[activePlayerIdx] = {
      ...active,
      picks: updatedPicks,
      usedIds: nextUsed,
      currentChar: null,
    };
    setSelectedSlot(null);

    if (activePlayerIdx === 0) {
      setPlayers(copy);
      setActivePlayerIdx(1);
      setHandoffVeil(
        `Pass device to ${copy[1].name} for Round ${localRound} / 9`
      );
    } else if (localRound < 9) {
      const nextRound = localRound + 1;
      copy[0].currentChar = drawRandomUnseenCharacter(
        selectedPoolCharacters,
        copy[0].usedIds
      );
      copy[1].currentChar = drawRandomUnseenCharacter(
        selectedPoolCharacters,
        copy[1].usedIds
      );
      setPlayers(copy);
      setLocalRound(nextRound);
      setActivePlayerIdx(0);
      setHandoffVeil(
        `Pass device to ${copy[0].name} for Round ${nextRound} / 9`
      );
    } else {
      setPlayers(copy);
      setLocalPhase("ascension");
      setActivePlayerIdx(0);
      setHandoffVeil(
        `Draft complete! Pass device to ${copy[0].name} to choose an Ascension`
      );
    }
  }

  function handleLocalAscension(asc: AscensionId) {
    if (!players) return;
    playClickSfx();
    const copy: [LocalPlayerState, LocalPlayerState] = [
      { ...players[0] },
      { ...players[1] },
    ];
    copy[activePlayerIdx].ascension = asc;
    setPlayers(copy);

    if (activePlayerIdx === 0) {
      setActivePlayerIdx(1);
      setHandoffVeil(
        `Pass device to ${copy[1].name} to choose an Ascension`
      );
    } else {
      setLocalPhase("disruption");
      setActivePlayerIdx(0);
      setHandoffVeil(
        `Pass device to ${copy[0].name} to unleash a Disruption`
      );
    }
  }

  function handleLocalDisruption(dis: DisruptionId) {
    if (!players) return;
    playClickSfx();
    const copy: [LocalPlayerState, LocalPlayerState] = [
      { ...players[0] },
      { ...players[1] },
    ];
    copy[activePlayerIdx].disruption = dis;
    setPlayers(copy);

    if (activePlayerIdx === 0) {
      setActivePlayerIdx(1);
      setHandoffVeil(
        `Pass device to ${copy[1].name} to unleash a Disruption`
      );
    } else {
      const p1 = copy[0];
      const p2 = copy[1];
      const outcome = resolveMultiplayerMatch(
        {
          id: p1.id,
          name: p1.name,
          powerPosition: p1.powerPosition!,
          ascension: p1.ascension!,
          disruption: p1.disruption!,
          picks: p1.picks,
        },
        {
          id: p2.id,
          name: p2.name,
          powerPosition: p2.powerPosition!,
          ascension: p2.ascension!,
          disruption: p2.disruption!,
          picks: p2.picks,
        },
        allCharacters
      );
      setLocalOutcome(outcome);
      setLocalPhase("complete");
      setHandoffVeil(null);
      playWinSfx();

      const p1Result =
        outcome.winnerId === p1.id
          ? "win"
          : outcome.winnerId === null
          ? "draw"
          : "loss";
      setHistory(
        appendHistory({
          id: crypto.randomUUID(),
          mode: "local",
          opponentName: p2.name,
          result: p1Result,
          myPoints: outcome.p1Points,
          oppPoints: outcome.p2Points,
          myPower: outcome.p1TotalPower,
          oppPower: outcome.p2TotalPower,
          date: new Date().toLocaleDateString(),
        })
      );
    }
  }

  function handleLocalForfeit() {
    if (!players) return;
    const opp = players[activePlayerIdx === 0 ? 1 : 0];
    setForfeitWinner(opp.name);
    setLocalPhase("complete");
    setHandoffVeil(null);
  }

  // ==================== ONLINE WEBSOCKET CLIENT ====================
  function persistMyName(val: string) {
    setMyName(val);
    try {
      window.localStorage.setItem(NAME_KEY, val);
    } catch {
      // ignore
    }
  }

  async function handleCreateOnlineRoom() {
    if (!endpoints) {
      setOnlineError(
        "Online multiplayer server is unavailable here. Use Pass-and-Play or configure VITE_MULTIPLAYER_WS_URL."
      );
      return;
    }
    playClickSfx();
    setOnlineError("");
    setOnlineNotice("");
    setConnectingRoom(true);
    try {
      const resp = await fetch(`${endpoints.httpBase}/api/rooms`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selectedAnimeIds, mode: createRoomMode }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = (await resp.json()) as { code: string };
      await connectRoom(data.code);
    } catch {
      setConnectingRoom(false);
      setOnlineError("Failed to create online room. Make sure the multiplayer server is running.");
    }
  }

  function handleJoinOnlineRoom() {
    const code = roomCodeInput.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,8}$/.test(code)) {
      setOnlineError("Enter a valid 4 to 6 character room code.");
      return;
    }
    playClickSfx();
    void connectRoom(code);
  }

  function handleFindOpponent() {
    if (!endpoints) {
      setOnlineError(
        "Online multiplayer server is unavailable here. Use Pass-and-Play for instant local 1v1!"
      );
      return;
    }
    playClickSfx();
    setOnlineError("");
    setOnlineNotice("");
    setSearchingQueue(true);

    if (endpoints.mode === "http") {
      const pollMatch = async () => {
        try {
          const resp = await fetch(`${endpoints.httpBase}/api/matchmake`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ uid: myUid, action: "join" }),
          });
          const data = (await resp.json().catch(() => ({}))) as {
            type?: string;
            code?: string;
            error?: string;
          };
          if (!resp.ok) {
            setSearchingQueue(false);
            if (queuePollRef.current) {
              window.clearInterval(queuePollRef.current);
              queuePollRef.current = null;
            }
            setOnlineError(data.error || "Matchmaking failed.");
            return;
          }
          if (data.type === "matched" && data.code) {
            setSearchingQueue(false);
            if (queuePollRef.current) {
              window.clearInterval(queuePollRef.current);
              queuePollRef.current = null;
            }
            void connectRoom(data.code);
          }
        } catch {
          setSearchingQueue(false);
          if (queuePollRef.current) {
            window.clearInterval(queuePollRef.current);
            queuePollRef.current = null;
          }
          setOnlineError("Matchmaking connection failed.");
        }
      };
      void pollMatch();
      queuePollRef.current = window.setInterval(() => void pollMatch(), 1500);
      return;
    }

    const qws = new WebSocket(
      `${endpoints.wsBase}/ws/matchmake?uid=${encodeURIComponent(myUid)}`
    );
    queueWsRef.current = qws;
    qws.onmessage = (evt) => {
      const msg = JSON.parse(String(evt.data));
      if (msg.type === "matched" && msg.code) {
        setSearchingQueue(false);
        qws.close();
        void connectRoom(msg.code);
      }
    };
    qws.onerror = () => {
      setSearchingQueue(false);
      setOnlineError("Matchmaking connection failed.");
    };
  }

  // ==================== RENDER LOCAL MATCH ====================
  if (tab === "local" && localPhase !== "lobby" && players) {
    const active = players[activePlayerIdx];
    const p1 = players[0];
    const p2 = players[1];

    if (handoffVeil) {
      return (
        <div className="mx-auto max-w-lg px-4 py-16 text-center">
          <div className="rounded-3xl border-2 border-amber-400/50 bg-[#0A1229] p-8 shadow-2xl space-y-5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-400/10 text-amber-300">
              <EyeOff className="h-7 w-7" />
            </div>
            <h2 className="font-display text-2xl font-extrabold text-white">
              Privacy Handoff
            </h2>
            <p className="text-sm text-slate-300">{handoffVeil}</p>
            <button
              type="button"
              onClick={() => {
                playClickSfx();
                setHandoffVeil(null);
              }}
              className="gold-cta min-h-[48px] w-full rounded-2xl px-6 py-3 text-sm font-extrabold"
            >
              Ready — Reveal Turn
            </button>
          </div>
        </div>
      );
    }

    if (localPhase === "power-selection") {
      return (
        <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
          <div className="text-center">
            <p className="text-xs font-extrabold uppercase tracking-[0.24em] text-amber-300">
              Phase 1 • Power Position
            </p>
            <h1 className="font-display mt-1 text-2xl sm:text-3xl font-extrabold text-white">
              {active.name}, Choose Your 9th Slot
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-300">
              Prodigy, Apex, and One Man Army award <strong>2 matchup points</strong> on victory.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {active.powerChoices.map((pos) => {
              const meta = POWER_POSITION_META[pos];
              return (
                <button
                  key={pos}
                  type="button"
                  onClick={() => handleLocalPowerSelect(pos)}
                  className="flex flex-col justify-between rounded-3xl border border-amber-400/35 bg-[#0A1229] p-5 text-left transition hover:border-amber-300 hover:bg-[#101D42]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-lg font-extrabold text-amber-200">
                        {pos}
                      </span>
                      <span className="rounded-full bg-sky-400/20 px-2.5 py-0.5 text-[11px] font-extrabold text-sky-200">
                        {meta.matchupPoints} pt{meta.matchupPoints > 1 ? "s" : ""}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-300">
                      {meta.description}
                    </p>
                  </div>
                  <p className="mt-4 border-t border-blue-300/15 pt-3 text-[11px] font-bold text-amber-200/90">
                    {meta.scoringSummary}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    if (localPhase === "drafting") {
      const slots: DraftPosition[] = [...CORE_POSITIONS, active.powerPosition!];
      return (
        <div className="mx-auto max-w-7xl px-3 pt-4 pb-28 sm:px-6 sm:py-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-300/15 bg-[#0A1229]/90 px-3 sm:px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-num whitespace-nowrap rounded-xl border border-amber-400/40 bg-amber-400/10 px-2.5 py-1.5 text-xs font-extrabold text-amber-200">
                {active.name} • R{localRound}/9
              </span>
              <span className="text-xs text-slate-300 whitespace-nowrap">
                Power Slot: <strong className="text-sky-200">{active.powerPosition}</strong>
              </span>
            </div>

            <button
              type="button"
              onClick={handleLocalForfeit}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/10 px-3 text-xs font-bold text-rose-200"
            >
              <Flag className="h-3.5 w-3.5" />
              Forfeit
            </button>
          </div>

          <div className="grid gap-6 lg:grid-cols-[320px_1fr] lg:items-start">
            <div className="rounded-3xl border border-amber-400/30 bg-[#0A1229]/90 p-4 space-y-3">
              {active.currentChar && (
                <div className="mx-auto max-w-[270px]">
                  <CharacterCard character={active.currentChar} draggable />
                </div>
              )}
              <button
                type="button"
                disabled={active.rerollUsed}
                onClick={handleLocalReroll}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-amber-400/45 bg-blue-900/70 px-4 text-xs font-extrabold text-amber-200 disabled:opacity-40"
              >
                <RotateCcw className="h-4 w-4" />
                {active.rerollUsed ? "Reroll Used" : "Fate Rewrite (1 Left)"}
              </button>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                  Position Slots
                </span>
                <BreakdownToggle />
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {slots.map((pos) => {
                  const pick = active.picks.find((p) => p.position === pos);
                  const isPower = pos === active.powerPosition;
                  return (
                    <PositionSlotCard
                      key={pos}
                      position={pos}
                      pick={pick}
                      isPowerPosition={isPower}
                      isSelected={selectedSlot === pos}
                      disabled={Boolean(pick)}
                      onClick={() => {
                        if (pick) return;
                        if (selectedSlot === pos) commitLocalPick(pos);
                        else {
                          playSelectSlotSfx();
                          setSelectedSlot(pos);
                        }
                      }}
                      onDragOver={(e) => {
                        if (!pick) e.preventDefault();
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        commitLocalPick(pos);
                      }}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {selectedSlot && (
            <div className="fixed inset-x-0 bottom-0 z-40 border-t border-amber-400/40 bg-[#050914]/95 px-4 py-3 backdrop-blur-xl safe-bottom">
              <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
                <p className="truncate text-sm font-extrabold text-white">
                  {active.currentChar?.name} → {selectedSlot}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSlot(null)}
                    className="min-h-[44px] rounded-xl border border-blue-300/25 px-3 text-xs font-bold text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => commitLocalPick(selectedSlot)}
                    className="gold-cta min-h-[44px] rounded-xl px-4 text-xs font-extrabold"
                  >
                    Lock In
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      );
    }

    if (localPhase === "ascension" || localPhase === "disruption") {
      const isAsc = localPhase === "ascension";
      const choices = isAsc ? active.ascensionChoices : active.disruptionChoices;
      return (
        <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
          <div className="text-center">
            <p className="text-xs font-extrabold uppercase tracking-[0.24em] text-amber-300">
              {isAsc ? "Phase 3 • Team Ascension" : "Phase 4 • Enemy Disruption"}
            </p>
            <h1 className="font-display mt-1 text-2xl sm:text-3xl font-extrabold text-white">
              {active.name}, Choose 1 {isAsc ? "Ascension" : "Disruption"}
            </h1>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {choices.map((id) => {
              const desc = isAsc
                ? ASCENSIONS[id as AscensionId].description
                : DISRUPTIONS[id as DisruptionId].description;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() =>
                    isAsc
                      ? handleLocalAscension(id as AscensionId)
                      : handleLocalDisruption(id as DisruptionId)
                  }
                  className="rounded-3xl border border-amber-400/35 bg-[#0A1229] p-5 text-left transition hover:border-amber-300 hover:bg-[#101D42]"
                >
                  <p className="font-display text-lg font-extrabold text-amber-200">
                    {id}
                  </p>
                  <p className="mt-2 text-sm text-slate-300">{desc}</p>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    if (localPhase === "complete") {
      return (
        <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
          <section className="rounded-3xl border border-amber-400/40 bg-gradient-to-b from-[#101D42] to-[#071026] p-6 sm:p-8 text-center">
            <Trophy className="mx-auto h-10 w-10 text-amber-300" />
            <h1 className="font-display mt-2 text-3xl sm:text-4xl font-extrabold text-white">
              {forfeitWinner
                ? `${forfeitWinner} Wins by Forfeit`
                : localOutcome?.winnerId === p1.id
                ? `${p1.name} Wins!`
                : localOutcome?.winnerId === p2.id
                ? `${p2.name} Wins!`
                : "Draw Match!"}
            </h1>

            {localOutcome && (
              <>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-blue-300/20 bg-[#0A1229] p-4">
                    <p className="text-xs font-bold uppercase text-amber-200">
                      {p1.name} ({p1.powerPosition})
                    </p>
                    <p className="font-mono-num mt-1 text-3xl font-extrabold text-white">
                      {localOutcome.p1Points} pts • {localOutcome.p1TotalPower} Power
                    </p>
                    <p className="mt-1 text-xs text-slate-300">
                      Ascension: {p1.ascension} • Hit by: {p2.disruption}
                      {localOutcome.p1DecoySiphon > 0
                        ? ` • Decoy +${localOutcome.p1DecoySiphon}`
                        : ""}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-blue-300/20 bg-[#0A1229] p-4">
                    <p className="text-xs font-bold uppercase text-sky-200">
                      {p2.name} ({p2.powerPosition})
                    </p>
                    <p className="font-mono-num mt-1 text-3xl font-extrabold text-white">
                      {localOutcome.p2Points} pts • {localOutcome.p2TotalPower} Power
                    </p>
                    <p className="mt-1 text-xs text-slate-300">
                      Ascension: {p2.ascension} • Hit by: {p1.disruption}
                      {localOutcome.p2DecoySiphon > 0
                        ? ` • Decoy +${localOutcome.p2DecoySiphon}`
                        : ""}
                    </p>
                  </div>
                </div>

                <div className="mt-6 space-y-2 text-left">
                  {localOutcome.positionResults.map((row) => {
                    const p1Pick =
                      row.label.startsWith("Power Slot")
                        ? localOutcome.p1FinalPicks.find(
                            (p) => p.position === p1.powerPosition
                          )
                        : localOutcome.p1FinalPicks.find(
                            (p) => p.position === row.label
                          );
                    const p2Pick =
                      row.label.startsWith("Power Slot")
                        ? localOutcome.p2FinalPicks.find(
                            (p) => p.position === p2.powerPosition
                          )
                        : localOutcome.p2FinalPicks.find(
                            (p) => p.position === row.label
                          );
                    return (
                      <div
                        key={row.label}
                        className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border border-blue-300/15 bg-[#0A1229]/90 px-3 py-2.5 text-xs sm:text-sm"
                      >
                        <div
                          className={`truncate font-bold ${
                            row.winner === "p1" ? "text-amber-300" : "text-slate-300"
                          }`}
                        >
                          {p1Pick?.character.name} ({row.p1Power})
                        </div>
                        <span className="rounded-lg bg-blue-950 px-2 py-1 text-[11px] font-extrabold text-sky-200">
                          {row.label}
                        </span>
                        <div
                          className={`truncate text-right font-bold ${
                            row.winner === "p2" ? "text-sky-300" : "text-slate-300"
                          }`}
                        >
                          ({row.p2Power}) {p2Pick?.character.name}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={startLocalMatch}
                className="gold-cta min-h-[48px] rounded-2xl px-6 py-3 text-sm font-extrabold"
              >
                Rematch
              </button>
              <button
                type="button"
                onClick={() => setLocalPhase("lobby")}
                className="min-h-[48px] rounded-2xl border border-blue-300/25 bg-[#0A1229] px-6 py-3 text-sm font-bold text-slate-200"
              >
                Back to Lobby
              </button>
            </div>
          </section>
        </div>
      );
    }
  }

  // ==================== RENDER ONLINE ROOM (WHEN CONNECTED) ====================
  if (tab === "online" && roomState) {
    const isHost = roomState.host?.uid === myUid;
    const isRanked = (roomState.mode || "standard") === "ranked";
    const me = isHost ? roomState.host : roomState.guest;
    const opp = isHost ? roomState.guest : roomState.host;
    const myCharId = isRanked ? roomState.sharedCharacterId : me?.currentCharacterId;
    const myChar = myCharId
      ? allCharacters.find((c) => c.id === myCharId) ?? null
      : null;
    const myHydratedPicks = (me?.picks ?? [])
      .map((p) => toDraftPick(p, allCharacters))
      .filter((p): p is DraftPick => Boolean(p));
    const oppRankedEntries = (opp?.picks ?? []).map(toRankedPickEntry);
    const myRankedEntries = (me?.picks ?? []).map(toRankedPickEntry);
    const myRankedRunningScore = myRankedEntries.reduce(
      (s, p) => s + (p.power || 0),
      0
    );
    const oppRankedRunningScore = oppRankedEntries
      .filter((p) => p.round < roomState.round || roomState.status === "complete")
      .reduce((s, p) => s + (p.power || 0), 0);
    const roomPool =
      roomState.selectedAnimeIds.length > 0
        ? filterCharactersByAnimeIds(allCharacters, allAnime, roomState.selectedAnimeIds)
        : selectedPoolCharacters;
    const effectiveDrawPool =
      roomPool.length >= 10 ? roomPool : selectedPoolCharacters;

    const inviteUrl = `${window.location.origin}${import.meta.env.BASE_URL}games/draft/multiplayer?room=${roomState.code}`;

    const sendWs = (payload: Record<string, unknown>) => {
      void dispatchAction(roomState.code, payload, applyIncomingRoomState);
    };

    const handleLeaveRoom = () => {
      playClickSfx();
      manualLeaveRef.current = true;
      void dispatchAction(roomState.code, { type: "leave" });
      clearActiveRoomSession();
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      wsRef.current?.close(1000, "Left room");
      setRoomState(null);
      setOnlineOutcome(null);
      setRankedOutcome(null);
      setReconnecting(false);
      setSelectedOnlineSlot(null);
    };

    const commitOnlinePick = (pos: DraftPosition) => {
      if (!myChar || !me || me.submittedRound >= roomState.round) return;
      if (myHydratedPicks.some((p) => p.position === pos)) return;
      playLockSfx();
      setSelectedOnlineSlot(null);
      if (isRanked) {
        sendWs({ type: "submit_pick", position: pos });
        return;
      }
      const wStats = pos === "Wildcard" ? rollWildcardStats() : undefined;
      const nextPicks = applyTeamSynergies(
        [...myHydratedPicks, createDraftPick(myChar, pos, wStats)],
        allCharacters
      );
      sendWs({ type: "submit_pick", picks: nextPicks });
    };

    const hostRoleLabel = isHost ? "You (Host)" : "Host";
    const guestRoleLabel = !isHost ? "You (Challenger)" : "Challenger";

    return (
      <div className="mx-auto max-w-6xl px-3 pt-4 pb-28 sm:px-6 sm:py-6 space-y-5">
        {/* Room Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-amber-400/35 bg-[#0A1229] px-3 sm:px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="font-mono-num rounded-xl border border-amber-400/40 bg-amber-400/15 px-3 py-1 text-sm font-extrabold tracking-wider text-amber-200">
              ROOM {roomState.code}
            </span>
            {isRanked && (
              <span className="inline-flex items-center gap-1 rounded-xl border border-amber-300/60 bg-gradient-to-r from-amber-400/25 to-yellow-500/20 px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider text-amber-200">
                <Award className="h-3.5 w-3.5 text-amber-300" />
                Ranked
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                playClickSfx();
                navigator.clipboard?.writeText(roomState.code);
                setCopiedCode(true);
                setTimeout(() => setCopiedCode(false), 1800);
              }}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-sky-400/25 bg-sky-400/10 px-2.5 text-xs font-bold text-sky-200 hover:bg-sky-400/20"
            >
              <Copy className="h-3.5 w-3.5" />
              {copiedCode ? "Copied!" : "Copy Code"}
            </button>
            <button
              type="button"
              onClick={() => {
                playClickSfx();
                navigator.clipboard?.writeText(inviteUrl);
                setCopiedLink(true);
                setTimeout(() => setCopiedLink(false), 1800);
              }}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-blue-300/20 bg-blue-950/60 px-2.5 text-xs font-bold text-slate-200 hover:border-amber-400/40"
            >
              <Link2 className="h-3.5 w-3.5 text-amber-300" />
              {copiedLink ? "Link Copied!" : "Copy Link"}
            </button>
          </div>
          <div className="flex items-center gap-2">
            {roomState.status !== "lobby" &&
              roomState.status !== "complete" &&
              roomState.guest && (
                <button
                  type="button"
                  onClick={() => sendWs({ type: "forfeit" })}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-200"
                >
                  <Flag className="h-3.5 w-3.5" />
                  Forfeit
                </button>
              )}
            <button
              type="button"
              onClick={handleLeaveRoom}
              className="min-h-[38px] rounded-xl border border-blue-300/20 px-3 py-1.5 text-xs font-bold text-slate-300 hover:text-white"
            >
              Leave
            </button>
          </div>
        </div>

        {/* Connection / Reconnection Status Banners */}
        {reconnecting && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/45 bg-amber-400/10 px-4 py-2.5 text-xs font-bold text-amber-200"
          >
            <span className="inline-flex items-center gap-2">
              <RefreshCw className="h-4 w-4 animate-spin" />
              Connection dropped — attempting to reconnect to room {roomState.code}…
            </span>
            <button
              type="button"
              onClick={() => void connectRoom(roomState.code, true)}
              className="rounded-lg border border-amber-300/50 bg-amber-400/20 px-2.5 py-1 text-xs font-extrabold"
            >
              Retry Now
            </button>
          </div>
        )}

        {opp && opp.connected === false && roomState.status !== "complete" && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-2xl border border-rose-400/40 bg-rose-500/10 px-4 py-2.5 text-xs font-bold text-rose-200"
          >
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>
              {opp.name} disconnected. Waiting for them to reconnect…
            </span>
          </div>
        )}

        {roomState.status === "lobby" && (
          <div className="rounded-3xl border border-blue-300/20 bg-[#0A1229] p-5 sm:p-7 text-center space-y-5">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.22em] text-amber-300">
                Game #{roomState.gameNumber} • {isRanked ? "Ranked Mirror Draft" : "Standard 1v1 Arena"} • Pre-Match Lobby
              </p>
              <h2 className="font-display mt-1 text-2xl sm:text-3xl font-extrabold text-white">
                {roomState.guest
                  ? "Ready Up to Start Draft"
                  : "Waiting for Opponent to Join"}
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                Share room code{" "}
                <strong className="font-mono-num text-amber-200">
                  {roomState.code}
                </strong>{" "}
                with a friend on another device •{" "}
                {roomState.selectedAnimeIds.length > 0
                  ? `${roomState.selectedAnimeIds.length} anime pool`
                  : "Full anime catalog"}
              </p>
            </div>

            {isHost && (
              <div className="mx-auto inline-flex rounded-2xl border border-blue-300/20 bg-[#071026] p-1">
                <button
                  type="button"
                  onClick={() => {
                    playClickSfx();
                    sendWs({ type: "set_mode", mode: "standard" });
                  }}
                  className={`min-h-[38px] rounded-xl px-4 py-1.5 text-xs font-extrabold transition ${
                    !isRanked ? "gold-cta" : "text-slate-300 hover:text-white"
                  }`}
                >
                  Standard 1v1
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClickSfx();
                    sendWs({ type: "set_mode", mode: "ranked" });
                  }}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-extrabold transition ${
                    isRanked ? "gold-cta" : "text-slate-300 hover:text-white"
                  }`}
                >
                  <Award className="h-3.5 w-3.5" />
                  Ranked Mode
                </button>
              </div>
            )}

            {isRanked && (
              <div className="mx-auto max-w-2xl rounded-2xl border border-amber-400/35 bg-amber-400/10 p-4 text-left text-xs text-slate-200 space-y-1">
                <p className="font-extrabold uppercase tracking-wider text-amber-200 flex items-center gap-1.5">
                  <Award className="h-3.5 w-3.5 text-amber-300" />
                  Ranked Mirror Rules
                </p>
                <p>
                  Both players draft the <strong>exact same 8 cards</strong> in order (no
                  previews or rerolls) across the 8 Core Positions. Each round has a{" "}
                  <strong>45s timer</strong> (auto-places into the first open slot if time runs
                  out). Opponent placements reveal after each round locks in.
                </p>
                <p className="text-sky-200">
                  <strong>Tiebreakers:</strong> Highest Single-Card Score → Most Position Wins
                  (/8) → Shared Draw.
                </p>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2 text-left">
              <div className="rounded-2xl border border-amber-400/35 bg-[#101D42] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-200">
                    {hostRoleLabel}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      roomState.host?.connected !== false
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-rose-500/15 text-rose-300"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        roomState.host?.connected !== false
                          ? "bg-emerald-400"
                          : "bg-rose-400"
                      }`}
                    />
                    {roomState.host?.connected !== false ? "Online" : "Offline"}
                  </span>
                </div>
                <p className="truncate text-lg font-extrabold text-white">
                  {roomState.host?.name ?? "—"}
                </p>
                <p
                  className={`text-xs font-extrabold ${
                    roomState.host?.ready ? "text-emerald-300" : "text-slate-400"
                  }`}
                >
                  {roomState.host?.ready ? "✓ Ready for Battle" : "Not Ready"}
                </p>
              </div>

              <div className="rounded-2xl border border-sky-400/35 bg-[#101D42] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-sky-200">
                    {guestRoleLabel}
                  </span>
                  {roomState.guest && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        roomState.guest.connected !== false
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-rose-500/15 text-rose-300"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          roomState.guest.connected !== false
                            ? "bg-emerald-400"
                            : "bg-rose-400"
                        }`}
                      />
                      {roomState.guest.connected !== false ? "Online" : "Offline"}
                    </span>
                  )}
                </div>
                <p className="truncate text-lg font-extrabold text-white">
                  {roomState.guest?.name ?? "Waiting for opponent…"}
                </p>
                <p
                  className={`text-xs font-extrabold ${
                    roomState.guest
                      ? roomState.guest.ready
                        ? "text-emerald-300"
                        : "text-slate-400"
                      : "text-sky-300"
                  }`}
                >
                  {roomState.guest
                    ? roomState.guest.ready
                      ? "✓ Ready for Battle"
                      : "Not Ready"
                    : "Share the code or invite link above"}
                </p>
              </div>
            </div>

            {me && (
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    playClickSfx();
                    sendWs({ type: "ready", ready: !me.ready });
                  }}
                  className={`min-h-[48px] rounded-2xl px-8 py-3 text-sm font-extrabold transition ${
                    me.ready
                      ? "border border-amber-400/50 bg-blue-950 text-amber-200 hover:bg-blue-900"
                      : "gold-cta"
                  }`}
                >
                  {me.ready ? "Cancel Ready" : "Ready Up!"}
                </button>
                {me.ready && !roomState.guest && (
                  <p className="text-xs text-slate-400">
                    Match begins automatically once your friend joins and readies up.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {roomState.status === "power-selection" && me && (
          <div className="space-y-5">
            <div className="text-center">
              <p className="text-xs font-extrabold uppercase tracking-[0.24em] text-amber-300">
                Phase 1 • Power Position
              </p>
              <h2 className="font-display mt-1 text-2xl sm:text-3xl font-extrabold text-white">
                {me.selectedPowerPosition
                  ? `Selected ${me.selectedPowerPosition} — Waiting for ${opp?.name ?? "opponent"}…`
                  : "Choose Your 9th Slot"}
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                Both players pick simultaneously before Round 1 begins.
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {me.powerPositionChoices.map((pos) => {
                const meta = POWER_POSITION_META[pos];
                const chosen = me.selectedPowerPosition === pos;
                return (
                  <button
                    key={pos}
                    type="button"
                    disabled={Boolean(me.selectedPowerPosition)}
                    onClick={() => {
                      playClickSfx();
                      sendWs({ type: "select_power_position", position: pos });
                    }}
                    className={`flex flex-col justify-between rounded-3xl border p-5 text-left transition ${
                      chosen
                        ? "border-amber-300 bg-blue-900/60"
                        : "border-amber-400/35 bg-[#0A1229] hover:border-amber-300 hover:bg-[#101D42]"
                    } disabled:opacity-60`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-lg font-extrabold text-amber-200">
                          {pos}
                        </span>
                        <span className="rounded-full bg-sky-400/20 px-2.5 py-0.5 text-[11px] font-extrabold text-sky-200">
                          {meta.matchupPoints} pt{meta.matchupPoints > 1 ? "s" : ""}
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-slate-300">
                        {meta.description}
                      </p>
                    </div>
                    <p className="mt-4 border-t border-blue-300/15 pt-3 text-[11px] font-bold text-amber-200/90">
                      {meta.scoringSummary}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {roomState.status === "drafting" && me && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-300/15 bg-[#0A1229]/90 px-3 sm:px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-num rounded-xl border border-amber-400/40 bg-amber-400/10 px-2.5 py-1.5 font-extrabold text-amber-200">
                  Round {roomState.round} / {isRanked ? 8 : 9}
                </span>
                {isRanked ? (
                  <>
                    <span
                      className={`font-mono-num inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 font-extrabold ${
                        rankedSecondsLeft <= 10
                          ? "border-rose-400/60 bg-rose-500/20 text-rose-200 animate-pulse"
                          : "border-sky-400/40 bg-sky-400/10 text-sky-200"
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      {rankedSecondsLeft}s
                    </span>
                    <span className="font-mono-num rounded-xl border border-blue-300/20 bg-[#071026] px-2.5 py-1.5 font-bold text-amber-200">
                      You: {myRankedRunningScore} pts
                    </span>
                    <span className="font-mono-num rounded-xl border border-blue-300/20 bg-[#071026] px-2.5 py-1.5 font-bold text-sky-200">
                      {opp?.name ?? "Opp"}: {oppRankedRunningScore} pts
                    </span>
                  </>
                ) : (
                  <span className="text-slate-300">
                    Your Power Slot:{" "}
                    <strong className="text-sky-200">{me.selectedPowerPosition}</strong>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-lg px-2.5 py-1 font-bold ${
                    opp && opp.submittedRound >= roomState.round
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-blue-950 text-slate-300"
                  }`}
                >
                  {opp?.name ?? "Opponent"}:{" "}
                  {opp && opp.submittedRound >= roomState.round
                    ? "Locked In"
                    : "Picking…"}
                </span>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-[320px_1fr] lg:items-start">
              <div className="rounded-3xl border border-amber-400/30 bg-[#0A1229]/90 p-4 space-y-3">
                <p className="font-mono-num text-xs font-extrabold text-amber-300">
                  {me.submittedRound >= roomState.round
                    ? `Waiting for ${opp?.name ?? "opponent"}…`
                    : isRanked
                    ? `Shared Card • Round ${roomState.round}`
                    : "Your Active Draw"}
                </p>
                {myChar && me.submittedRound < roomState.round && (
                  <div className="mx-auto max-w-[270px]">
                    <CharacterCard character={myChar} draggable />
                  </div>
                )}
                {me.submittedRound >= roomState.round && (
                  <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-6 text-center text-xs font-bold text-emerald-200">
                    Pick locked in for Round {roomState.round}! Waiting for{" "}
                    {opp?.name ?? "opponent"}.
                  </div>
                )}
                {isRanked && me.submittedRound < roomState.round && (
                  <p className="text-center text-[11px] text-slate-400">
                    Both players receive the identical card. No rerolls or spoilers.
                  </p>
                )}
                {!isRanked &&
                  !me.rollLocked &&
                  !me.rerollUsed &&
                  myChar &&
                  me.submittedRound < roomState.round && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = drawRandomUnseenCharacter(
                          effectiveDrawPool,
                          [...me.usedCharacterIds, myChar.id]
                        );
                        if (next) {
                          playRerollSfx();
                          setSelectedOnlineSlot(null);
                          sendWs({ type: "reroll", nextCharacterId: next.id });
                        }
                      }}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-amber-400/45 bg-blue-900/60 text-xs font-extrabold text-amber-200"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Fate Rewrite (1 Left)
                    </button>
                  )}
                {!isRanked &&
                  !me.rollLocked &&
                  myChar &&
                  me.submittedRound < roomState.round && (
                    <button
                      type="button"
                      onClick={() => {
                        playClickSfx();
                        sendWs({ type: "lock_roll" });
                      }}
                      className="min-h-[42px] w-full rounded-xl border border-sky-400/40 bg-sky-400/10 text-xs font-bold text-sky-200"
                    >
                      Lock &amp; Reveal Roll to Opponent
                    </button>
                  )}
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                    {isRanked ? "Core Position Slots (8)" : "Position Slots"}
                  </span>
                  <BreakdownToggle />
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {(isRanked
                    ? CORE_POSITIONS
                    : [...CORE_POSITIONS, me.selectedPowerPosition!]
                  ).map((pos) => {
                    const pick = myHydratedPicks.find((p) => p.position === pos);
                    const slotDisabled =
                      Boolean(pick) ||
                      me.submittedRound >= roomState.round ||
                      !myChar;
                    return (
                      <PositionSlotCard
                        key={pos}
                        position={pos}
                        pick={pick}
                        isPowerPosition={!isRanked && pos === me.selectedPowerPosition}
                        isSelected={selectedOnlineSlot === pos}
                        disabled={slotDisabled}
                        onClick={() => {
                          if (slotDisabled) return;
                          if (selectedOnlineSlot === pos) commitOnlinePick(pos);
                          else {
                            playSelectSlotSfx();
                            setSelectedOnlineSlot(pos);
                          }
                        }}
                        onDragOver={(e) => {
                          if (!slotDisabled) e.preventDefault();
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (!slotDisabled) commitOnlinePick(pos);
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            {isRanked && roomState.round > 1 && (
              <div className="rounded-2xl border border-blue-300/15 bg-[#0A1229]/90 p-4 space-y-2.5">
                <p className="text-xs font-extrabold uppercase tracking-wider text-amber-200">
                  Completed Rounds (Revealed After Both Locked In)
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {Array.from({ length: roomState.round - 1 }, (_, i) => i + 1).map((r) => {
                    const mp = myRankedEntries.find((p) => p.round === r);
                    const op = oppRankedEntries.find((p) => p.round === r);
                    const ch = allCharacters.find(
                      (c) => c.id === (mp?.characterId || op?.characterId)
                    );
                    return (
                      <div
                        key={r}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-300/15 bg-[#071026] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-mono-num font-extrabold text-amber-300 mr-1.5">
                            R{r}
                          </span>
                          <span className="font-bold text-white truncate">
                            {ch?.name ?? "Character"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 font-mono-num text-[11px]">
                          <span className="text-amber-200">
                            You: {mp?.position} ({mp?.power})
                            {mp?.autoPlaced ? " [AUTO]" : ""}
                          </span>
                          <span className="text-slate-500">vs</span>
                          <span className="text-sky-200">
                            {opp?.name ?? "Opp"}: {op?.position} ({op?.power})
                            {op?.autoPlaced ? " [AUTO]" : ""}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {selectedOnlineSlot && me.submittedRound < roomState.round && (
              <div className="fixed inset-x-0 bottom-0 z-40 border-t border-amber-400/40 bg-[#050914]/95 px-4 py-3 backdrop-blur-xl safe-bottom">
                <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
                  <p className="truncate text-sm font-extrabold text-white">
                    {myChar?.name} → {selectedOnlineSlot}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedOnlineSlot(null)}
                      className="min-h-[44px] rounded-xl border border-blue-300/25 px-3 text-xs font-bold text-slate-200"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => commitOnlinePick(selectedOnlineSlot)}
                      className="gold-cta inline-flex min-h-[44px] items-center gap-1 rounded-xl px-4 text-xs font-extrabold"
                    >
                      <Check className="h-4 w-4" />
                      Lock In
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {(roomState.status === "ascension" || roomState.status === "disruption") &&
          me && (
            <div className="space-y-5">
              <div className="text-center">
                <p className="text-xs font-extrabold uppercase tracking-[0.24em] text-amber-300">
                  {roomState.status === "ascension"
                    ? "Phase 3 • Team Ascension"
                    : "Phase 4 • Enemy Disruption"}
                </p>
                <h2 className="font-display mt-1 text-2xl sm:text-3xl font-extrabold text-white">
                  {roomState.status === "ascension"
                    ? me.selectedAscension
                      ? `Selected ${me.selectedAscension} — Waiting for ${opp?.name ?? "opponent"}…`
                      : "Choose 1 Team Ascension"
                    : me.selectedDisruption
                    ? `Selected ${me.selectedDisruption} — Resolving Match…`
                    : "Choose 1 Enemy Disruption"}
                </h2>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                {(roomState.status === "ascension"
                  ? me.ascensionChoices
                  : me.disruptionChoices
                ).map((id) => {
                  const alreadyPicked =
                    roomState.status === "ascension"
                      ? Boolean(me.selectedAscension)
                      : Boolean(me.selectedDisruption);
                  const isChosen =
                    roomState.status === "ascension"
                      ? me.selectedAscension === id
                      : me.selectedDisruption === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={alreadyPicked}
                      onClick={() => {
                        playClickSfx();
                        sendWs(
                          roomState.status === "ascension"
                            ? { type: "select_ascension", ascension: id }
                            : { type: "select_disruption", disruption: id }
                        );
                      }}
                      className={`rounded-3xl border p-5 text-left transition ${
                        isChosen
                          ? "border-amber-300 bg-blue-900/60"
                          : "border-amber-400/35 bg-[#0A1229] hover:border-amber-300 hover:bg-[#101D42]"
                      } disabled:opacity-60`}
                    >
                      <p className="font-display text-lg font-extrabold text-amber-200">
                        {id}
                      </p>
                      <p className="mt-2 text-sm text-slate-300">
                        {roomState.status === "ascension"
                          ? ASCENSIONS[id as AscensionId].description
                          : DISRUPTIONS[id as DisruptionId].description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

        {roomState.status === "complete" && (
          <div className="rounded-3xl border border-amber-400/40 bg-gradient-to-b from-[#101D42] to-[#071026] p-5 sm:p-8 text-center space-y-5">
            {isRanked ? (
              <Award className="mx-auto h-10 w-10 text-amber-300" />
            ) : (
              <Trophy className="mx-auto h-10 w-10 text-amber-300" />
            )}
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-amber-200">
              {roomState.endReason === "forfeit"
                ? roomState.winnerUid === myUid
                  ? "Victory by Forfeit!"
                  : "Defeat (Forfeit)"
                : isRanked
                ? rankedOutcome?.winnerId === myUid
                  ? "Ranked Victory!"
                  : rankedOutcome?.winnerId === null
                  ? "Shared Draw!"
                  : "Ranked Defeat"
                : onlineOutcome?.winnerId === myUid
                ? "Victory!"
                : onlineOutcome?.winnerId === null
                ? "Draw Match!"
                : "Defeat"}
            </h2>

            {isRanked && rankedOutcome && roomState.host && roomState.guest && (
              <>
                <p className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-400/10 px-3.5 py-1 text-xs font-bold text-sky-200">
                  {roomState.endReason === "forfeit"
                    ? "Decided by Opponent Forfeit"
                    : rankedOutcome.reasonLabel}
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-amber-400/25 bg-[#0A1229] p-4">
                    <p className="text-xs font-bold uppercase text-amber-200">
                      {roomState.host.name} {roomState.host.uid === myUid ? "(You)" : ""}
                    </p>
                    <p className="font-mono-num mt-1 text-3xl font-extrabold text-white">
                      {rankedOutcome.p1TotalScore} pts
                    </p>
                    <p className="mt-1 text-xs text-slate-300">
                      Best Card: <strong>{rankedOutcome.p1HighestScore}</strong> •
                      Position Wins: <strong>{rankedOutcome.p1SlotWins}/8</strong>
                    </p>
                  </div>
                  <div className="rounded-2xl border border-sky-400/25 bg-[#0A1229] p-4">
                    <p className="text-xs font-bold uppercase text-sky-200">
                      {roomState.guest.name} {roomState.guest.uid === myUid ? "(You)" : ""}
                    </p>
                    <p className="font-mono-num mt-1 text-3xl font-extrabold text-white">
                      {rankedOutcome.p2TotalScore} pts
                    </p>
                    <p className="mt-1 text-xs text-slate-300">
                      Best Card: <strong>{rankedOutcome.p2HighestScore}</strong> •
                      Position Wins: <strong>{rankedOutcome.p2SlotWins}/8</strong>
                    </p>
                  </div>
                </div>

                {/* Round-by-Round Shared Card Placements */}
                <div className="space-y-2 text-left">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-amber-200">
                    Identical Card Placements (Round by Round)
                  </p>
                  {rankedOutcome.roundComparisons.map((rc) => {
                    const ch = allCharacters.find((c) => c.id === rc.characterId);
                    return (
                      <div
                        key={rc.round}
                        className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:gap-3 rounded-xl border border-blue-300/15 bg-[#0A1229]/90 px-3 py-2.5 text-xs"
                      >
                        <div
                          className={`font-bold ${
                            rc.roundLeader === "p1" ? "text-amber-300" : "text-slate-300"
                          }`}
                        >
                          {rc.p1Position} ({rc.p1Power})
                          {rc.p1AutoPlaced ? " • AUTO" : ""}
                        </div>
                        <span className="rounded-lg bg-blue-950 px-2.5 py-1 text-center text-[11px] font-extrabold text-sky-200">
                          R{rc.round}: {ch?.name ?? rc.characterId}
                        </span>
                        <div
                          className={`sm:text-right font-bold ${
                            rc.roundLeader === "p2" ? "text-sky-300" : "text-slate-300"
                          }`}
                        >
                          {rc.p2Position} ({rc.p2Power})
                          {rc.p2AutoPlaced ? " • AUTO" : ""}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Position-by-Position Side-by-Side Comparison */}
                <div className="space-y-2 text-left">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-sky-200">
                    Position Standings Side-by-Side
                  </p>
                  {rankedOutcome.slotComparisons.map((row) => {
                    const p1Pick = roomState.host?.picks
                      .map((p) => toDraftPick(p, allCharacters))
                      .find((p) => p?.position === row.label);
                    const p2Pick = roomState.guest?.picks
                      .map((p) => toDraftPick(p, allCharacters))
                      .find((p) => p?.position === row.label);
                    return (
                      <div
                        key={row.label}
                        className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border border-blue-300/15 bg-[#0A1229]/90 px-3 py-2 text-xs"
                      >
                        <div
                          className={`truncate font-bold ${
                            row.winner === "p1" ? "text-amber-300" : "text-slate-300"
                          }`}
                        >
                          {p1Pick?.character.name ?? "—"} ({row.p1Power})
                        </div>
                        <span className="rounded-lg bg-blue-950 px-2 py-1 text-[11px] font-extrabold text-sky-200">
                          {row.label}
                        </span>
                        <div
                          className={`truncate text-right font-bold ${
                            row.winner === "p2" ? "text-sky-300" : "text-slate-300"
                          }`}
                        >
                          ({row.p2Power}) {p2Pick?.character.name ?? "—"}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <p className="text-[11px] text-slate-400">
                  Tiebreaker rule: Total Placement Score → Highest Single-Card Score →
                  Head-to-Head Position Wins (/8) → Shared Draw.
                </p>
              </>
            )}

            {!isRanked && onlineOutcome && roomState.host && roomState.guest && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-blue-300/20 bg-[#0A1229] p-4">
                    <p className="text-xs font-bold uppercase text-amber-200">
                      {roomState.host.name} ({roomState.host.selectedPowerPosition})
                    </p>
                    <p className="font-mono-num mt-1 text-2xl sm:text-3xl font-extrabold text-white">
                      {onlineOutcome.p1Points} pts • {onlineOutcome.p1TotalPower} Power
                    </p>
                    <p className="mt-1 text-xs text-slate-300">
                      Ascension: {roomState.host.selectedAscension} • Hit by:{" "}
                      {roomState.guest.selectedDisruption}
                      {onlineOutcome.p1DecoySiphon > 0
                        ? ` • Decoy +${onlineOutcome.p1DecoySiphon}`
                        : ""}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-blue-300/20 bg-[#0A1229] p-4">
                    <p className="text-xs font-bold uppercase text-sky-200">
                      {roomState.guest.name} ({roomState.guest.selectedPowerPosition})
                    </p>
                    <p className="font-mono-num mt-1 text-2xl sm:text-3xl font-extrabold text-white">
                      {onlineOutcome.p2Points} pts • {onlineOutcome.p2TotalPower} Power
                    </p>
                    <p className="mt-1 text-xs text-slate-300">
                      Ascension: {roomState.guest.selectedAscension} • Hit by:{" "}
                      {roomState.host.selectedDisruption}
                      {onlineOutcome.p2DecoySiphon > 0
                        ? ` • Decoy +${onlineOutcome.p2DecoySiphon}`
                        : ""}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 text-left">
                  {onlineOutcome.positionResults.map((row) => {
                    const p1PicksHydrated = roomState.host?.picks
                      .map((p) => toDraftPick(p, allCharacters))
                      .filter((p): p is DraftPick => Boolean(p)) ?? [];
                    const p2PicksHydrated = roomState.guest?.picks
                      .map((p) => toDraftPick(p, allCharacters))
                      .filter((p): p is DraftPick => Boolean(p)) ?? [];
                    const p1Pick = row.label.startsWith("Power Slot")
                      ? p1PicksHydrated.find(
                          (p) => p.position === roomState.host?.selectedPowerPosition
                        )
                      : p1PicksHydrated.find((p) => p.position === row.label);
                    const p2Pick = row.label.startsWith("Power Slot")
                      ? p2PicksHydrated.find(
                          (p) => p.position === roomState.guest?.selectedPowerPosition
                        )
                      : p2PicksHydrated.find((p) => p.position === row.label);
                    return (
                      <div
                        key={row.label}
                        className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border border-blue-300/15 bg-[#0A1229]/90 px-3 py-2.5 text-xs sm:text-sm"
                      >
                        <div
                          className={`truncate font-bold ${
                            row.winner === "p1" ? "text-amber-300" : "text-slate-300"
                          }`}
                        >
                          {p1Pick?.character.name} ({row.p1Power})
                        </div>
                        <span className="rounded-lg bg-blue-950 px-2 py-1 text-[11px] font-extrabold text-sky-200">
                          {row.label}
                        </span>
                        <div
                          className={`truncate text-right font-bold ${
                            row.winner === "p2" ? "text-sky-300" : "text-slate-300"
                          }`}
                        >
                          ({row.p2Power}) {p2Pick?.character.name}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            <div className="flex flex-wrap justify-center gap-3">
              {roomState.host && roomState.guest && (
                <>
                  <button
                    type="button"
                    onClick={() => sendWs({ type: "request_rematch" })}
                    className="gold-cta min-h-[48px] rounded-2xl px-6 py-3 text-sm font-extrabold"
                  >
                    {me?.rematchRequested ? "Waiting for Opponent..." : "Request Rematch"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSfx();
                      sendWs({ type: "return_to_lobby" });
                    }}
                    className="min-h-[48px] rounded-2xl border border-sky-400/40 bg-sky-400/10 px-5 py-3 text-sm font-bold text-sky-200 hover:bg-sky-400/20"
                  >
                    Return to Lobby
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="min-h-[48px] rounded-2xl border border-blue-300/25 bg-[#0A1229] px-6 py-3 text-sm font-bold text-slate-200"
              >
                Leave Room
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== LOBBY VIEW (LOCAL + ONLINE + MATCH HISTORY) ====================
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10 space-y-6">
      <HowToPlayModal
        open={showRules}
        onClose={() => setShowRules(false)}
        mode="multiplayer"
      />

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.24em] text-amber-300">
            1v1 Tactical Arena
          </p>
          <h1 className="font-display mt-1 text-3xl sm:text-4xl font-extrabold text-white">
            Multiplayer Draft
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Guest-friendly online room codes + instant offline Pass-and-Play 1v1.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/select/multiplayer"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-blue-300/20 bg-[#0A1229] px-4 text-xs font-bold text-slate-200 hover:border-amber-400/40"
          >
            <ListFilter className="h-4 w-4 text-amber-300" />
            Pool ({selectedAnimeIds.length} anime)
          </Link>
          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-blue-300/20 bg-[#0A1229] px-4 text-xs font-bold text-slate-200 hover:border-amber-400/40"
          >
            <Sparkles className="h-4 w-4 text-sky-300" />
            Arena Rules
          </button>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex w-full sm:inline-flex sm:w-auto rounded-2xl border border-blue-300/20 bg-[#0A1229] p-1.5">
        <button
          type="button"
          onClick={() => setTab("local")}
          className={`inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-2.5 sm:px-4 py-2 text-[11px] sm:text-sm font-extrabold transition ${
            tab === "local" ? "gold-cta" : "text-slate-300 hover:text-white"
          }`}
        >
          <Users className="h-4 w-4 shrink-0" />
          <span className="truncate">Pass-and-Play (1v1)</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("online")}
          className={`inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-2.5 sm:px-4 py-2 text-[11px] sm:text-sm font-extrabold transition ${
            tab === "online" ? "gold-cta" : "text-slate-300 hover:text-white"
          }`}
        >
          <Wifi className="h-4 w-4 shrink-0" />
          <span className="truncate">Online Room</span>
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        {tab === "local" ? (
          <section className="min-w-0 rounded-3xl border border-amber-400/35 bg-[#0A1229]/95 p-4 sm:p-6 space-y-5 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-400/10 text-amber-300">
                <Swords className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-xl font-extrabold text-white">
                  Local Pass-and-Play 1v1
                </h2>
                <p className="text-xs text-slate-300">
                  Play all 5 phases on one device with privacy handoff screens.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-200">
                  Player 1 Name
                </span>
                <input
                  type="text"
                  value={p1NameInput}
                  onChange={(e) => setP1NameInput(e.target.value)}
                  maxLength={20}
                  className="min-h-[46px] w-full rounded-xl border border-blue-300/20 bg-[#071026] px-3.5 text-sm font-bold text-white"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-sky-200">
                  Player 2 Name
                </span>
                <input
                  type="text"
                  value={p2NameInput}
                  onChange={(e) => setP2NameInput(e.target.value)}
                  maxLength={20}
                  className="min-h-[46px] w-full rounded-xl border border-blue-300/20 bg-[#071026] px-3.5 text-sm font-bold text-white"
                />
              </label>
            </div>

            <div className="rounded-2xl border border-blue-300/15 bg-[#101D42]/60 p-4 text-xs text-slate-300 space-y-1">
              <p className="font-bold text-amber-200 flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5" />
                Included Mechanics
              </p>
              <p>
                9 Rounds (8 Core + 1 Power Position) • 1 Fate Rewrite each • 24
                Ascensions • 14 Disruptions • Decoy Siphon
              </p>
            </div>

            <button
              type="button"
              onClick={startLocalMatch}
              className="gold-cta flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold"
            >
              <Zap className="h-4 w-4" />
              Start Pass-and-Play Match
            </button>
          </section>
        ) : (
          <section className="min-w-0 rounded-3xl border border-amber-400/35 bg-[#0A1229]/95 p-4 sm:p-6 space-y-5 shadow-xl">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-extrabold text-white">
                  Online 1v1 Arena (Guest-Friendly)
                </h2>
                <p className="mt-1 text-xs text-slate-300">
                  No account required. Choose a room mode, create a code, or quick match.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-xs font-extrabold text-amber-200">
                <Award className="h-3.5 w-3.5 text-amber-300" />
                Ranked: {rankedRecord.wins}W–{rankedRecord.losses}L
                {rankedRecord.draws > 0 ? `–${rankedRecord.draws}D` : ""}
              </span>
            </div>

            {!endpoints && (
              <div className="rounded-2xl border border-amber-400/35 bg-amber-400/10 p-3.5 text-xs text-amber-200">
                Online WebSocket server (`VITE_MULTIPLAYER_WS_URL`) is not set in
                this static build. Deploy the included `worker/` Cloudflare Durable
                Object or switch to <strong>Pass-and-Play</strong> for instant 1v1!
              </div>
            )}

            {onlineNotice && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-3.5 text-xs font-bold text-amber-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{onlineNotice}</span>
              </div>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Your Display Name
              </span>
              <input
                type="text"
                value={myName}
                onChange={(e) => persistMyName(e.target.value)}
                maxLength={20}
                className="min-h-[46px] w-full rounded-xl border border-blue-300/20 bg-[#071026] px-3.5 text-sm font-bold text-white"
              />
            </label>

            <div className="space-y-2 rounded-2xl border border-blue-300/15 bg-[#071026]/80 p-3.5">
              <span className="block text-[11px] font-extrabold uppercase tracking-wider text-amber-200">
                Create Room Format
              </span>
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    playClickSfx();
                    setCreateRoomMode("standard");
                  }}
                  aria-pressed={createRoomMode === "standard"}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    createRoomMode === "standard"
                      ? "border-amber-400/70 bg-blue-900/55 text-white"
                      : "border-blue-300/15 bg-[#0A1229] text-slate-300 hover:border-blue-300/35"
                  }`}
                >
                  <p className="text-xs font-extrabold text-amber-200">Standard 1v1</p>
                  <p className="mt-0.5 text-[11px] text-slate-300">
                    9 rounds + Power Positions, Ascensions &amp; Disruptions.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClickSfx();
                    setCreateRoomMode("ranked");
                  }}
                  aria-pressed={createRoomMode === "ranked"}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    createRoomMode === "ranked"
                      ? "border-amber-400/70 bg-blue-900/55 text-white"
                      : "border-blue-300/15 bg-[#0A1229] text-slate-300 hover:border-blue-300/35"
                  }`}
                >
                  <p className="text-xs font-extrabold text-amber-200 flex items-center gap-1">
                    <Award className="h-3.5 w-3.5 text-amber-300" />
                    Ranked Mode
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-300">
                    Same 8 cards, 8 Core slots, 45s timer, pure placement score.
                  </p>
                </button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleFindOpponent}
                disabled={searchingQueue || connectingRoom}
                className="gold-cta min-h-[48px] rounded-2xl px-4 text-sm font-extrabold disabled:opacity-60"
              >
                {searchingQueue ? "Searching Queue..." : "Find Opponent"}
              </button>
              <button
                type="button"
                onClick={handleCreateOnlineRoom}
                disabled={connectingRoom}
                className="min-h-[48px] rounded-2xl border border-amber-400/45 bg-blue-900/50 px-4 text-sm font-extrabold text-amber-200 hover:bg-blue-900 disabled:opacity-60"
              >
                {connectingRoom ? "Creating Room..." : "Create Private Room"}
              </button>
            </div>

            <div className="flex min-w-0 gap-2">
              <input
                type="text"
                value={roomCodeInput}
                onChange={(e) =>
                  setRoomCodeInput(
                    e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6)
                  )
                }
                placeholder="K7M3P"
                maxLength={6}
                aria-label="Room code"
                className="font-mono-num min-h-[48px] min-w-0 flex-1 rounded-xl border border-blue-300/20 bg-[#071026] px-2.5 sm:px-4 text-center text-base sm:text-lg font-extrabold tracking-[0.16em] sm:tracking-[0.25em] text-white"
              />
              <button
                type="button"
                onClick={handleJoinOnlineRoom}
                disabled={connectingRoom}
                className="min-h-[48px] shrink-0 rounded-xl border border-sky-400/45 bg-sky-400/15 px-4 sm:px-5 text-xs sm:text-sm font-extrabold text-sky-200 hover:bg-sky-400/25 disabled:opacity-60"
              >
                Join Room
              </button>
            </div>

            {onlineError && (
              <p role="alert" className="text-xs font-bold text-rose-300">
                {onlineError}
              </p>
            )}
          </section>
        )}

        {/* Match History Sidebar */}
        <aside className="rounded-3xl border border-blue-300/15 bg-[#0A1229]/90 p-5 space-y-4 h-fit">
          <div className="flex items-center gap-2 border-b border-blue-300/10 pb-3">
            <History className="h-4 w-4 text-amber-300" />
            <h2 className="font-display text-lg font-extrabold text-white">
              Match History
            </h2>
          </div>

          {history.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              No multiplayer matches completed yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {history.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between rounded-xl border border-blue-300/15 bg-[#071026] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-white flex items-center gap-1.5">
                      <span>vs {h.opponentName}</span>
                      {h.mode === "ranked" && (
                        <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-amber-200">
                          Ranked
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {h.date} • {h.myPower} vs {h.oppPower}{" "}
                      {h.mode === "ranked" ? "Pts" : "Power"}
                    </p>
                  </div>
                  <div className="text-right">
                    <span
                      className={`font-extrabold uppercase ${
                        h.result === "win"
                          ? "text-emerald-300"
                          : h.result === "loss"
                          ? "text-rose-300"
                          : "text-amber-300"
                      }`}
                    >
                      {h.result}
                    </span>
                    <p className="font-mono-num text-[11px] text-slate-300">
                      {h.myPoints}–{h.oppPoints}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
