import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Copy,
  EyeOff,
  Flag,
  History,
  ListFilter,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Wifi,
  Zap,
} from "lucide-react";
import { useDraftConfig } from "../context/DraftConfigContext.tsx";
import {
  CORE_POSITIONS,
  POWER_POSITION_META,
} from "../engine/positions.ts";
import { drawRandomUnseenCharacter, validatePoolSize } from "../engine/pool.ts";
import {
  ASCENSIONS,
  applyTeamSynergies,
  createDraftPick,
  DISRUPTIONS,
  pickRandomKeys,
  rollWildcardStats,
} from "../engine/scoring.ts";
import {
  resolveMultiplayerMatch,
  type MultiplayerMatchOutcome,
} from "../engine/multiplayer.ts";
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
import { HowToPlayModal } from "../components/RevealOverlays.tsx";
import {
  playClickSfx,
  playLockSfx,
  playRerollSfx,
  playSelectSlotSfx,
  playWinSfx,
} from "../utils/sfx.ts";

const HISTORY_KEY = "animaestro.mp-history.v1";
const NAME_KEY = "animaestro.mp-name.v1";
const UID_KEY = "animaestro.mp-uid.v1";

const WS_BASE = (import.meta.env.VITE_MULTIPLAYER_WS_URL as string | undefined)?.trim() ?? "";

interface MatchHistoryEntry {
  id: string;
  mode: "local" | "online";
  opponentName: string;
  result: "win" | "loss" | "draw";
  myPoints: number;
  oppPoints: number;
  myPower: number;
  oppPower: number;
  date: string;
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
    const existing = window.localStorage.getItem(UID_KEY);
    if (existing) return existing;
    const created = crypto.randomUUID();
    window.localStorage.setItem(UID_KEY, created);
    return created;
  } catch {
    return "guest-" + Math.random().toString(36).slice(2, 10);
  }
}

interface RemotePlayerSnapshot {
  uid: string;
  name: string;
  ready: boolean;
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
  picks: DraftPick[];
  submittedRound: number;
  rematchRequested: boolean;
}

interface RemoteRoomState {
  code: string;
  status: LocalPhase;
  round: number;
  gameNumber: number;
  selectedAnimeIds: string[];
  host: RemotePlayerSnapshot | null;
  guest: RemotePlayerSnapshot | null;
  winnerUid: string | null;
  forfeitedByUid: string | null;
  endReason: "normal" | "forfeit" | null;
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
  const { selectedPoolCharacters, selectedAnimeIds, allCharacters } =
    useDraftConfig();

  const poolCheck = useMemo(
    () => validatePoolSize(selectedPoolCharacters.length, "multiplayer"),
    [selectedPoolCharacters.length]
  );

  const [tab, setTab] = useState<"local" | "online">(
    WS_BASE ? "online" : "local"
  );
  const [showRules, setShowRules] = useState(false);
  const [history, setHistory] = useState<MatchHistoryEntry[]>(() => loadHistory());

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
  const [roomCodeInput, setRoomCodeInput] = useState("");
  const [onlineError, setOnlineError] = useState("");
  const [searchingQueue, setSearchingQueue] = useState(false);
  const [roomState, setRoomState] = useState<RemoteRoomState | null>(null);
  const [onlineOutcome, setOnlineOutcome] = useState<MultiplayerMatchOutcome | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const queueWsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    return () => {
      wsRef.current?.close();
      queueWsRef.current?.close();
    };
  }, []);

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

  function connectRoom(code: string) {
    if (!WS_BASE) return;
    wsRef.current?.close();
    setOnlineError("");
    const wsUrl = WS_BASE.replace(/^http/, "ws");
    const ws = new WebSocket(
      `${wsUrl}/ws/room/${code.toUpperCase()}?uid=${encodeURIComponent(
        myUid
      )}&name=${encodeURIComponent(myName || "Challenger")}`
    );
    wsRef.current = ws;

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(String(evt.data));
        if (msg.type === "state" && msg.room) {
          const room = msg.room as RemoteRoomState;
          setRoomState(room);

          // Auto-draw my character if in drafting phase without one
          const isHost = room.host?.uid === myUid;
          const me = isHost ? room.host : room.guest;
          if (
            room.status === "drafting" &&
            me &&
            !me.currentCharacterId &&
            me.submittedRound < room.round
          ) {
            const roomPool =
              room.selectedAnimeIds.length > 0
                ? allCharacters.filter((c) =>
                    room.selectedAnimeIds.some(
                      (id) => id === c.anime.toLowerCase().replace(/[^a-z0-9]+/g, "-")
                    )
                  )
                : selectedPoolCharacters;
            const drawPool = roomPool.length >= 10 ? roomPool : selectedPoolCharacters;
            const drawn = drawRandomUnseenCharacter(drawPool, me.usedCharacterIds);
            if (drawn) {
              ws.send(JSON.stringify({ type: "sync_draw", characterId: drawn.id }));
            }
          }

          // Compute final outcome when complete
          if (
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
                picks: room.host.picks,
              },
              {
                id: room.guest.uid,
                name: room.guest.name,
                powerPosition: room.guest.selectedPowerPosition,
                ascension: room.guest.selectedAscension,
                disruption: room.guest.selectedDisruption,
                picks: room.guest.picks,
              },
              allCharacters
            );
            setOnlineOutcome(res);
            if (!room.winnerUid && isHost && res.winnerId) {
              ws.send(
                JSON.stringify({
                  type: "finalize_winner",
                  winnerUid: res.winnerId,
                })
              );
            }
          }
        }
      } catch {
        // ignore parse errors
      }
    };
    ws.onerror = () => {
      setOnlineError("Could not connect to multiplayer room.");
    };
  }

  async function handleCreateOnlineRoom() {
    if (!WS_BASE) {
      setOnlineError(
        "Online Worker URL not configured. Set VITE_MULTIPLAYER_WS_URL or play Pass-and-Play locally."
      );
      return;
    }
    playClickSfx();
    setOnlineError("");
    try {
      const httpUrl = WS_BASE.replace(/^ws/, "http");
      const resp = await fetch(`${httpUrl}/api/rooms`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selectedAnimeIds }),
      });
      const data = (await resp.json()) as { code: string };
      connectRoom(data.code);
    } catch {
      setOnlineError("Failed to create online room.");
    }
  }

  function handleJoinOnlineRoom() {
    if (!roomCodeInput.trim()) {
      setOnlineError("Enter a 6-character room code.");
      return;
    }
    playClickSfx();
    connectRoom(roomCodeInput.trim().toUpperCase());
  }

  function handleFindOpponent() {
    if (!WS_BASE) {
      setOnlineError(
        "Online Worker URL not configured. Use Pass-and-Play for instant local 1v1!"
      );
      return;
    }
    playClickSfx();
    setOnlineError("");
    setSearchingQueue(true);
    const wsUrl = WS_BASE.replace(/^http/, "ws");
    const qws = new WebSocket(
      `${wsUrl}/ws/matchmake?uid=${encodeURIComponent(myUid)}`
    );
    queueWsRef.current = qws;
    qws.onmessage = (evt) => {
      const msg = JSON.parse(String(evt.data));
      if (msg.type === "matched" && msg.code) {
        setSearchingQueue(false);
        qws.close();
        connectRoom(msg.code);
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
    const me = isHost ? roomState.host : roomState.guest;
    const opp = isHost ? roomState.guest : roomState.host;
    const myChar = me?.currentCharacterId
      ? allCharacters.find((c) => c.id === me.currentCharacterId) ?? null
      : null;

    const sendWs = (payload: Record<string, unknown>) => {
      wsRef.current?.send(JSON.stringify(payload));
    };

    return (
      <div className="mx-auto max-w-6xl px-4 py-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-[#0A1229] px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="font-mono-num rounded-xl border border-amber-400/40 bg-amber-400/15 px-3 py-1 text-sm font-extrabold text-amber-200">
              ROOM {roomState.code}
            </span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(roomState.code);
                setCopiedCode(true);
                setTimeout(() => setCopiedCode(false), 1800);
              }}
              className="inline-flex items-center gap-1 text-xs font-bold text-sky-300 hover:text-sky-200"
            >
              <Copy className="h-3.5 w-3.5" />
              {copiedCode ? "Copied!" : "Copy Code"}
            </button>
          </div>
          <div className="flex items-center gap-2">
            {roomState.status !== "complete" && roomState.guest && (
              <button
                type="button"
                onClick={() => sendWs({ type: "forfeit" })}
                className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-200"
              >
                Forfeit
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                wsRef.current?.close();
                setRoomState(null);
                setOnlineOutcome(null);
              }}
              className="rounded-xl border border-blue-300/20 px-3 py-1.5 text-xs font-bold text-slate-300"
            >
              Leave
            </button>
          </div>
        </div>

        {roomState.status === "lobby" && (
          <div className="rounded-3xl border border-blue-300/20 bg-[#0A1229] p-6 text-center space-y-4">
            <h2 className="font-display text-2xl font-extrabold text-white">
              Match Lobby (Game #{roomState.gameNumber})
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-amber-400/30 bg-[#101D42] p-4">
                <p className="text-xs text-slate-400">Host</p>
                <p className="text-lg font-extrabold text-white">
                  {roomState.host?.name ?? "—"}
                </p>
                <p className="mt-1 text-xs font-bold text-amber-300">
                  {roomState.host?.ready ? "Ready!" : "Not Ready"}
                </p>
              </div>
              <div className="rounded-2xl border border-sky-400/30 bg-[#101D42] p-4">
                <p className="text-xs text-slate-400">Challenger</p>
                <p className="text-lg font-extrabold text-white">
                  {roomState.guest?.name ?? "Waiting for opponent…"}
                </p>
                <p className="mt-1 text-xs font-bold text-sky-300">
                  {roomState.guest
                    ? roomState.guest.ready
                      ? "Ready!"
                      : "Not Ready"
                    : "Share Room Code"}
                </p>
              </div>
            </div>
            {roomState.guest && me && (
              <button
                type="button"
                onClick={() => sendWs({ type: "ready", ready: !me.ready })}
                className="gold-cta min-h-[48px] rounded-2xl px-8 py-3 text-sm font-extrabold"
              >
                {me.ready ? "Cancel Ready" : "Ready Up!"}
              </button>
            )}
          </div>
        )}

        {roomState.status === "power-selection" && me && (
          <div className="space-y-4">
            <h2 className="font-display text-2xl font-extrabold text-center text-white">
              {me.selectedPowerPosition
                ? `Selected ${me.selectedPowerPosition} — Waiting for ${opp?.name}...`
                : "Choose Your Power Position"}
            </h2>
            <div className="grid gap-4 md:grid-cols-3">
              {me.powerPositionChoices.map((pos) => (
                <button
                  key={pos}
                  type="button"
                  disabled={Boolean(me.selectedPowerPosition)}
                  onClick={() =>
                    sendWs({ type: "select_power_position", position: pos })
                  }
                  className="rounded-3xl border border-amber-400/35 bg-[#0A1229] p-5 text-left hover:border-amber-300 disabled:opacity-50"
                >
                  <p className="font-display text-lg font-extrabold text-amber-200">
                    {pos}
                  </p>
                  <p className="mt-1 text-xs text-slate-300">
                    {POWER_POSITION_META[pos].description}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {roomState.status === "drafting" && me && (
          <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
            <div className="rounded-3xl border border-amber-400/30 bg-[#0A1229] p-4 space-y-3">
              <p className="font-mono-num text-xs font-extrabold text-amber-300">
                Round {roomState.round} / 9 •{" "}
                {me.submittedRound >= roomState.round
                  ? `Waiting for ${opp?.name}`
                  : "Your Move"}
              </p>
              {myChar && <CharacterCard character={myChar} />}
              {!me.rollLocked && !me.rerollUsed && myChar && (
                <button
                  type="button"
                  onClick={() => {
                    const next = drawRandomUnseenCharacter(
                      selectedPoolCharacters,
                      [...me.usedCharacterIds, myChar.id]
                    );
                    if (next) sendWs({ type: "reroll", nextCharacterId: next.id });
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-amber-400/45 bg-blue-900/60 text-xs font-extrabold text-amber-200"
                >
                  Fate Rewrite (1 Left)
                </button>
              )}
              {!me.rollLocked && myChar && (
                <button
                  type="button"
                  onClick={() => sendWs({ type: "lock_roll" })}
                  className="min-h-[42px] w-full rounded-xl border border-sky-400/40 bg-sky-400/10 text-xs font-bold text-sky-200"
                >
                  Lock &amp; Reveal Roll to Opponent
                </button>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[...CORE_POSITIONS, me.selectedPowerPosition!].map((pos) => {
                const pick = me.picks.find((p) => p.position === pos);
                return (
                  <PositionSlotCard
                    key={pos}
                    position={pos}
                    pick={pick}
                    isPowerPosition={pos === me.selectedPowerPosition}
                    disabled={
                      Boolean(pick) ||
                      me.submittedRound >= roomState.round ||
                      !myChar
                    }
                    onClick={() => {
                      if (!myChar || pick || me.submittedRound >= roomState.round)
                        return;
                      const wStats =
                        pos === "Wildcard" ? rollWildcardStats() : undefined;
                      const nextPicks = applyTeamSynergies(
                        [...me.picks, createDraftPick(myChar, pos, wStats)],
                        allCharacters
                      );
                      sendWs({ type: "submit_pick", picks: nextPicks });
                    }}
                  />
                );
              })}
            </div>
          </div>
        )}

        {(roomState.status === "ascension" || roomState.status === "disruption") &&
          me && (
            <div className="grid gap-4 md:grid-cols-3">
              {(roomState.status === "ascension"
                ? me.ascensionChoices
                : me.disruptionChoices
              ).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() =>
                    sendWs(
                      roomState.status === "ascension"
                        ? { type: "select_ascension", ascension: id }
                        : { type: "select_disruption", disruption: id }
                    )
                  }
                  className="rounded-3xl border border-amber-400/35 bg-[#0A1229] p-5 text-left"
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
              ))}
            </div>
          )}

        {roomState.status === "complete" && (
          <div className="rounded-3xl border border-amber-400/40 bg-[#0A1229] p-6 text-center space-y-4">
            <h2 className="font-display text-3xl font-extrabold text-amber-200">
              {roomState.endReason === "forfeit"
                ? roomState.winnerUid === myUid
                  ? "Victory by Forfeit!"
                  : "Defeat (Forfeit)"
                : onlineOutcome?.winnerId === myUid
                ? "Victory!"
                : onlineOutcome?.winnerId === null
                ? "Draw Match!"
                : "Defeat"}
            </h2>
            {onlineOutcome && (
              <p className="font-mono-num text-lg text-white">
                Score: {onlineOutcome.p1Points} - {onlineOutcome.p2Points} (Power:{" "}
                {onlineOutcome.p1TotalPower} vs {onlineOutcome.p2TotalPower})
              </p>
            )}
            <button
              type="button"
              onClick={() => sendWs({ type: "request_rematch" })}
              className="gold-cta min-h-[48px] rounded-2xl px-6 py-3 text-sm font-extrabold"
            >
              {me?.rematchRequested ? "Waiting for Opponent..." : "Request Rematch"}
            </button>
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
      <div className="inline-flex rounded-2xl border border-blue-300/20 bg-[#0A1229] p-1.5">
        <button
          type="button"
          onClick={() => setTab("local")}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition ${
            tab === "local" ? "gold-cta" : "text-slate-300 hover:text-white"
          }`}
        >
          <Users className="h-4 w-4" />
          Pass-and-Play (Offline 1v1)
        </button>
        <button
          type="button"
          onClick={() => setTab("online")}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition ${
            tab === "online" ? "gold-cta" : "text-slate-300 hover:text-white"
          }`}
        >
          <Wifi className="h-4 w-4" />
          Online Room / Quick Match
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        {tab === "local" ? (
          <section className="rounded-3xl border border-amber-400/35 bg-[#0A1229]/95 p-6 space-y-5 shadow-xl">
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
          <section className="rounded-3xl border border-amber-400/35 bg-[#0A1229]/95 p-6 space-y-5 shadow-xl">
            <div>
              <h2 className="font-display text-xl font-extrabold text-white">
                Online 1v1 Arena (Guest-Friendly)
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                No account required. Enter a display name to create a room code or
                join quick match.
              </p>
            </div>

            {!WS_BASE && (
              <div className="rounded-2xl border border-amber-400/35 bg-amber-400/10 p-3.5 text-xs text-amber-200">
                Online WebSocket server (`VITE_MULTIPLAYER_WS_URL`) is not set in
                this static build. Deploy the included `worker/` Cloudflare Durable
                Object or switch to <strong>Pass-and-Play</strong> for instant 1v1!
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

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleFindOpponent}
                disabled={searchingQueue}
                className="gold-cta min-h-[48px] rounded-2xl px-4 text-sm font-extrabold disabled:opacity-60"
              >
                {searchingQueue ? "Searching Queue..." : "Find Opponent"}
              </button>
              <button
                type="button"
                onClick={handleCreateOnlineRoom}
                className="min-h-[48px] rounded-2xl border border-amber-400/45 bg-blue-900/50 px-4 text-sm font-extrabold text-amber-200 hover:bg-blue-900"
              >
                Create Private Room
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={roomCodeInput}
                onChange={(e) =>
                  setRoomCodeInput(e.target.value.toUpperCase().slice(0, 6))
                }
                placeholder="ABC123"
                maxLength={6}
                aria-label="Room code"
                className="font-mono-num min-h-[48px] flex-1 rounded-xl border border-blue-300/20 bg-[#071026] px-4 text-center text-lg font-extrabold tracking-[0.25em] text-white"
              />
              <button
                type="button"
                onClick={handleJoinOnlineRoom}
                className="min-h-[48px] rounded-xl border border-sky-400/45 bg-sky-400/15 px-5 text-sm font-extrabold text-sky-200 hover:bg-sky-400/25"
              >
                Join Room
              </button>
            </div>

            {onlineError && (
              <p className="text-xs font-bold text-rose-300">{onlineError}</p>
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
                    <p className="font-bold text-white">
                      vs {h.opponentName}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {h.date} • {h.myPower} vs {h.oppPower} Power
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
