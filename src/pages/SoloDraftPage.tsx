import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Check,
  HelpCircle,
  ListFilter,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { useDraftConfig } from "../context/DraftConfigContext.tsx";
import { CORE_POSITIONS } from "../engine/positions.ts";
import {
  drawRandomUnseenCharacter,
  validatePoolSize,
} from "../engine/pool.ts";
import {
  applyTeamSynergies,
  createDraftPick,
  findPendingDynamicDuo,
  getTeamGrade,
} from "../engine/scoring.ts";
import type {
  Character,
  CorePosition,
  DraftPick,
  SoloDraftResult,
} from "../types/game.ts";
import { CharacterCard } from "../components/CharacterCard.tsx";
import { PositionSlotCard } from "../components/PositionSlotCard.tsx";
import { BreakdownToggle } from "../components/BreakdownToggle.tsx";
import {
  DynamicDuoOverlay,
  HighPickOverlay,
  HowToPlayModal,
  type DuoBannerState,
} from "../components/RevealOverlays.tsx";
import {
  playDuoSfx,
  playEliteSfx,
  playLimitBreakSfx,
  playLockSfx,
  playRerollSfx,
  playSelectSlotSfx,
  playUltraSfx,
  playWinSfx,
} from "../utils/sfx.ts";

const SOLO_PB_KEY = "animaestro.solo-pb.v1";
export const SOLO_RESULT_STORAGE_KEY = "animaestro-draft-result";

export function SoloDraftPage() {
  const { datasetReady } = useDraftConfig();
  if (!datasetReady) {
    return (
      <div className="flex min-h-[60dvh] items-center justify-center text-sm font-bold text-amber-200">
        Loading Anime Roster…
      </div>
    );
  }
  return <SoloDraftBoard />;
}

function SoloDraftBoard() {
  const navigate = useNavigate();
  const { selectedPoolCharacters, selectedAnimeIds, allCharacters } =
    useDraftConfig();

  const poolCheck = useMemo(
    () => validatePoolSize(selectedPoolCharacters.length, "solo"),
    [selectedPoolCharacters.length]
  );

  const [usedIds, setUsedIds] = useState<string[]>([]);
  const [currentChar, setCurrentChar] = useState<Character | null>(() =>
    poolCheck.valid ? drawRandomUnseenCharacter(selectedPoolCharacters, []) : null
  );
  const [picks, setPicks] = useState<DraftPick[]>([]);
  const [rerollUsed, setRerollUsed] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<CorePosition | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<CorePosition | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [highPickBanner, setHighPickBanner] = useState<DraftPick | null>(null);
  const [duoBanner, setDuoBanner] = useState<DuoBannerState | null>(null);
  const [finishing, setFinishing] = useState(false);

  const filledPositions = useMemo(
    () => new Set(picks.map((p) => p.position)),
    [picks]
  );

  const totalPower = useMemo(
    () => picks.reduce((sum, p) => sum + p.power, 0),
    [picks]
  );

  const pendingDuo = useMemo(() => {
    if (!currentChar) return null;
    return findPendingDynamicDuo(
      currentChar.id,
      picks.map((p) => p.character.id),
      allCharacters
    );
  }, [currentChar, picks, allCharacters]);

  if (!poolCheck.valid) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-extrabold text-amber-200">
          Selected Pool Too Small
        </h1>
        <p className="mt-3 text-sm text-slate-300">{poolCheck.reason}</p>
        <Link
          to="/select/solo"
          className="gold-cta mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold"
        >
          <ListFilter className="h-4 w-4" />
          Choose Anime Pool
        </Link>
      </div>
    );
  }

  function handleFateRewrite() {
    if (rerollUsed || finishing || !currentChar) return;
    const nextUsed = [...usedIds, currentChar.id];
    const nextChar = drawRandomUnseenCharacter(selectedPoolCharacters, nextUsed);
    if (!nextChar) return;
    playRerollSfx();
    setUsedIds(nextUsed);
    setCurrentChar(nextChar);
    setRerollUsed(true);
    setSelectedSlot(null);
  }

  function commitPick(position: CorePosition) {
    if (!currentChar || filledPositions.has(position) || finishing) return;

    const rawPick = createDraftPick(currentChar, position);
    const updatedPicks = applyTeamSynergies([...picks, rawPick], allCharacters);
    const lockedPick = updatedPicks.find((p) => p.position === position) ?? rawPick;
    const nextUsed = [...usedIds, currentChar.id];

    setPicks(updatedPicks);
    setUsedIds(nextUsed);
    setSelectedSlot(null);
    setDragOverSlot(null);

    let overlayDuration = 0;
    if (pendingDuo) {
      const partner = allCharacters.find((c) => c.id === pendingDuo.partnerId);
      if (partner) {
        overlayDuration = 2400;
        playDuoSfx();
        setHighPickBanner(null);
        setDuoBanner({
          tier: pendingDuo.tier,
          bonus: pendingDuo.bonus,
          firstCharacter: partner,
          secondCharacter: currentChar,
        });
        window.setTimeout(() => setDuoBanner(null), 2400);
      }
    } else if (
      lockedPick.grade === "U" ||
      lockedPick.grade === "S+" ||
      lockedPick.grade === "S"
    ) {
      overlayDuration =
        lockedPick.grade === "U"
          ? 2100
          : lockedPick.grade === "S+"
          ? 2050
          : 1850;
      if (lockedPick.grade === "U") playUltraSfx();
      else if (lockedPick.grade === "S+") playLimitBreakSfx();
      else playEliteSfx();

      setHighPickBanner(lockedPick);
      window.setTimeout(() => setHighPickBanner(null), overlayDuration);
    } else {
      playLockSfx();
    }

    if (updatedPicks.length === CORE_POSITIONS.length) {
      setFinishing(true);
      const finalTotal = updatedPicks.reduce((s, p) => s + p.power, 0);
      const avg = Math.round(finalTotal / updatedPicks.length);
      const grade = getTeamGrade(finalTotal);

      let prevBest: number;
      try {
        prevBest = Number(window.localStorage.getItem(SOLO_PB_KEY) ?? "0") || 0;
      } catch {
        prevBest = 0;
      }
      const isNewHighScore = finalTotal > prevBest;
      if (isNewHighScore) {
        try {
          window.localStorage.setItem(SOLO_PB_KEY, String(finalTotal));
        } catch {
          // ignore
        }
      }

      const result: SoloDraftResult = {
        picks: updatedPicks,
        totalPower: finalTotal,
        averagePower: avg,
        grade,
        isNewHighScore,
        selectedAnimeIds,
        completedAt: new Date().toISOString(),
      };
      window.sessionStorage.setItem(
        SOLO_RESULT_STORAGE_KEY,
        JSON.stringify(result)
      );

      window.setTimeout(() => {
        playWinSfx();
        navigate("/games/draft/results");
      }, overlayDuration > 0 ? overlayDuration : 700);
    } else {
      const next = drawRandomUnseenCharacter(selectedPoolCharacters, nextUsed);
      setCurrentChar(next);
    }
  }

  function handleSlotTap(pos: CorePosition) {
    if (filledPositions.has(pos) || finishing) return;
    if (selectedSlot === pos) {
      commitPick(pos);
    } else {
      playSelectSlotSfx();
      setSelectedSlot(pos);
    }
  }

  const roundNumber = Math.min(picks.length + 1, CORE_POSITIONS.length);

  return (
    <div className="mx-auto max-w-7xl px-3 pt-4 pb-28 sm:px-6 sm:py-6">
      <DynamicDuoOverlay duo={duoBanner} />
      <HighPickOverlay pick={highPickBanner} />
      <HowToPlayModal
        open={showRules}
        onClose={() => setShowRules(false)}
        mode="solo"
      />

      {/* Top HUD Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-300/15 bg-[#0A1229]/90 px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="font-mono-num rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-xs font-extrabold text-amber-200">
            Round {roundNumber} / {CORE_POSITIONS.length}
          </span>
          <div className="text-xs sm:text-sm">
            <span className="text-slate-400">Team Power: </span>
            <strong className="font-mono-num text-white">{totalPower}</strong>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/select/solo"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-blue-300/20 bg-blue-950/60 px-3 text-xs font-bold text-slate-200 hover:border-amber-400/40"
          >
            <ListFilter className="h-3.5 w-3.5 text-amber-300" />
            <span className="hidden sm:inline">
              Pool ({selectedAnimeIds.length})
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-blue-300/20 bg-blue-950/60 px-3 text-xs font-bold text-slate-200 hover:border-amber-400/40"
          >
            <HelpCircle className="h-4 w-4 text-sky-300" />
            <span>Rules</span>
          </button>
        </div>
      </div>

      {/* Main Draft Workspace */}
      <div className="grid gap-6 lg:grid-cols-[340px_1fr] lg:items-start">
        {/* Active Drawn Character + Fate Rewrite */}
        <div className="space-y-3 lg:sticky lg:top-20">
          <div className="rounded-3xl border border-amber-400/30 bg-[#0A1229]/90 p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-sky-300">
                <Sparkles className="h-3.5 w-3.5" />
                Active Draw
              </span>
              <span className="text-[11px] font-semibold text-slate-400">
                Drag or tap a slot
              </span>
            </div>

            {currentChar && !finishing && (
              <div className="mx-auto max-w-[270px] sm:max-w-[300px]">
                <CharacterCard character={currentChar} draggable />
              </div>
            )}

            {pendingDuo && (
              <div className="mt-3 rounded-xl border border-amber-300/50 bg-amber-400/15 px-3 py-2 text-center text-xs font-bold text-amber-200">
                ⚡ {pendingDuo.tier} Duo Synergy Ready (+{pendingDuo.bonus} Each!)
              </div>
            )}

            <button
              type="button"
              disabled={rerollUsed || finishing || !currentChar}
              onClick={handleFateRewrite}
              className={`mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-extrabold transition ${
                rerollUsed
                  ? "border-blue-300/10 bg-[#071026] text-slate-500 cursor-not-allowed"
                  : "border-amber-400/50 bg-gradient-to-r from-blue-900/80 to-indigo-900/80 text-amber-200 hover:border-amber-300 hover:shadow-[0_0_22px_rgba(245,196,81,0.22)]"
              }`}
            >
              <RotateCcw className="h-4 w-4" />
              <span>
                {rerollUsed ? "Fate Rewrite Used" : "Fate Rewrite (1 Left)"}
              </span>
            </button>
          </div>
        </div>

        {/* 8 Position Slots */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
              Position Slots
            </span>
            <BreakdownToggle />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {CORE_POSITIONS.map((pos) => {
              const pick = picks.find((p) => p.position === pos);
              return (
                <PositionSlotCard
                  key={pos}
                  position={pos}
                  pick={pick}
                  isSelected={selectedSlot === pos}
                  isDragOver={dragOverSlot === pos}
                  disabled={Boolean(pick) || finishing}
                  onClick={() => handleSlotTap(pos)}
                  onDragOver={(e) => {
                    if (pick || finishing) return;
                    e.preventDefault();
                    setDragOverSlot(pos);
                  }}
                  onDragLeave={() => setDragOverSlot(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverSlot(null);
                    commitPick(pos);
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Mobile Sticky Confirm / Cancel Bar */}
      {selectedSlot && !finishing && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-amber-400/40 bg-[#050914]/95 px-4 py-3 backdrop-blur-xl safe-bottom">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Confirm Placement
              </p>
              <p className="truncate text-sm font-extrabold text-white">
                {currentChar?.name} → {selectedSlot}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedSlot(null)}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-blue-300/25 bg-blue-950/70 px-3.5 text-xs font-bold text-slate-200"
              >
                <X className="h-4 w-4" />
                Cancel
              </button>
              <button
                type="button"
                onClick={() => commitPick(selectedSlot)}
                className="gold-cta inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold"
              >
                <Check className="h-4 w-4" />
                Lock In
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
