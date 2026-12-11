import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Calendar,
  Check,
  Eye,
  Flame,
  HelpCircle,
  ListFilter,
  Share2,
  Sparkles,
  X,
} from "lucide-react";
import { useDraftConfig } from "../context/DraftConfigContext.tsx";
import { CORE_POSITIONS } from "../engine/positions.ts";
import { createPoolHashKey, validatePoolSize } from "../engine/pool.ts";
import {
  calculateOptimalEfficiency,
  getDailyCharacters,
  getPacificDateString,
  solveOptimalLineup,
} from "../engine/daily.ts";
import { applyTeamSynergies, createDraftPick } from "../engine/scoring.ts";
import type { CorePosition, DraftPick } from "../types/game.ts";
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
  playClickSfx,
  playDuoSfx,
  playEliteSfx,
  playLimitBreakSfx,
  playLockSfx,
  playSelectSlotSfx,
  playUltraSfx,
  playWinSfx,
} from "../utils/sfx.ts";

const DAILY_STREAK_KEY = "animaestro.daily-streak.v1";

interface DailyStreakState {
  streak: number;
  lastCompletedDate: string;
}

interface StoredDailyRun {
  dateStr: string;
  poolKey: string;
  picks: Array<{ characterId: string; position: CorePosition }>;
  completed: boolean;
}

export function DailyDraftPage() {
  const { datasetReady } = useDraftConfig();
  if (!datasetReady) {
    return (
      <div className="flex min-h-[60dvh] items-center justify-center text-sm font-bold text-amber-200">
        Loading Daily Roster…
      </div>
    );
  }
  return <DailyDraftBoard />;
}

function DailyDraftBoard() {
  const { allAnime, allCharacters, selectedAnimeIds, selectedPoolCharacters } =
    useDraftConfig();

  const poolCheck = useMemo(
    () => validatePoolSize(selectedPoolCharacters.length, "daily"),
    [selectedPoolCharacters.length]
  );

  const dateStr = useMemo(() => getPacificDateString(), []);
  const poolKey = useMemo(
    () => createPoolHashKey(selectedAnimeIds, allAnime.length),
    [selectedAnimeIds, allAnime.length]
  );
  const storageKey = `animaestro.daily-run.${dateStr}.${poolKey.slice(0, 48)}`;

  const dailyCharacters = useMemo(() => {
    if (!poolCheck.valid) return [];
    return getDailyCharacters(dateStr, selectedPoolCharacters, poolKey);
  }, [poolCheck.valid, dateStr, selectedPoolCharacters, poolKey]);

  const optimal = useMemo(() => {
    if (dailyCharacters.length !== CORE_POSITIONS.length) return null;
    return solveOptimalLineup(dailyCharacters, allCharacters);
  }, [dailyCharacters, allCharacters]);

  function readStoredDailyRun(): { picks: DraftPick[]; completed: boolean } {
    if (!poolCheck.valid) return { picks: [], completed: false };
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return { picks: [], completed: false };
      const parsed = JSON.parse(raw) as StoredDailyRun;
      const rebuilt: DraftPick[] = [];
      for (const item of parsed.picks ?? []) {
        const ch = dailyCharacters.find((c) => c.id === item.characterId);
        if (ch && CORE_POSITIONS.includes(item.position)) {
          rebuilt.push(createDraftPick(ch, item.position));
        }
      }
      const syn = applyTeamSynergies(rebuilt, allCharacters);
      return {
        picks: syn,
        completed: Boolean(
          parsed.completed && syn.length === CORE_POSITIONS.length
        ),
      };
    } catch {
      return { picks: [], completed: false };
    }
  }

  const [initialRun] = useState(() => readStoredDailyRun());
  const [picks, setPicks] = useState<DraftPick[]>(initialRun.picks);
  const [completed, setCompleted] = useState(initialRun.completed);
  const [selectedSlot, setSelectedSlot] = useState<CorePosition | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<CorePosition | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [showOptimal, setShowOptimal] = useState(false);
  const [highPickBanner, setHighPickBanner] = useState<DraftPick | null>(null);
  const [duoBanner, setDuoBanner] = useState<DuoBannerState | null>(null);
  const [shareMsg, setShareMsg] = useState("");
  const [streak, setStreak] = useState<number>(() => {
    try {
      const raw = window.localStorage.getItem(DAILY_STREAK_KEY);
      return raw ? (JSON.parse(raw) as DailyStreakState).streak ?? 0 : 0;
    } catch {
      return 0;
    }
  });

  const currentChar = completed ? null : dailyCharacters[picks.length] ?? null;
  const filledPositions = useMemo(
    () => new Set(picks.map((p) => p.position)),
    [picks]
  );
  const totalPower = useMemo(
    () => picks.reduce((sum, p) => sum + p.power, 0),
    [picks]
  );

  if (!poolCheck.valid) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-extrabold text-amber-200">
          Selected Pool Too Small
        </h1>
        <p className="mt-3 text-sm text-slate-300">{poolCheck.reason}</p>
        <Link
          to="/select/daily"
          className="gold-cta mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold"
        >
          <ListFilter className="h-4 w-4" />
          Choose Anime Pool
        </Link>
      </div>
    );
  }

  function updateDailyStreak(todayStr: string) {
    try {
      const raw = window.localStorage.getItem(DAILY_STREAK_KEY);
      const prev: DailyStreakState | null = raw ? JSON.parse(raw) : null;
      if (prev?.lastCompletedDate === todayStr) return;

      const d = new Date(`${todayStr}T12:00:00Z`);
      d.setUTCDate(d.getUTCDate() - 1);
      const yesterday = d.toISOString().slice(0, 10);
      const nextStreak =
        prev?.lastCompletedDate === yesterday ? (prev.streak ?? 0) + 1 : 1;

      window.localStorage.setItem(
        DAILY_STREAK_KEY,
        JSON.stringify({ streak: nextStreak, lastCompletedDate: todayStr })
      );
      setStreak(nextStreak);
    } catch {
      // ignore
    }
  }

  function commitPick(position: CorePosition) {
    if (!currentChar || filledPositions.has(position) || completed) return;

    const rawPick = createDraftPick(currentChar, position);
    const updated = applyTeamSynergies([...picks, rawPick], allCharacters);
    const locked = updated.find((p) => p.position === position) ?? rawPick;
    const isDone = updated.length === CORE_POSITIONS.length;

    setPicks(updated);
    setSelectedSlot(null);
    setDragOverSlot(null);

    try {
      const payload: StoredDailyRun = {
        dateStr,
        poolKey,
        picks: updated.map((p) => ({
          characterId: p.character.id,
          position: p.position as CorePosition,
        })),
        completed: isDone,
      };
      window.localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // ignore
    }

    if (locked.hasDynamicDuo && locked.dynamicDuoPartnerId && locked.dynamicDuoTier) {
      const partner = allCharacters.find(
        (c) => c.id === locked.dynamicDuoPartnerId
      );
      if (partner) {
        playDuoSfx();
        setDuoBanner({
          tier: locked.dynamicDuoTier,
          bonus: locked.dynamicDuoBonus,
          firstCharacter: partner,
          secondCharacter: currentChar,
        });
        window.setTimeout(() => setDuoBanner(null), 2400);
      }
    } else if (
      locked.grade === "U" ||
      locked.grade === "S+" ||
      locked.grade === "S"
    ) {
      if (locked.grade === "U") playUltraSfx();
      else if (locked.grade === "S+") playLimitBreakSfx();
      else playEliteSfx();
      setHighPickBanner(locked);
      window.setTimeout(() => setHighPickBanner(null), 1900);
    } else {
      playLockSfx();
    }

    if (isDone) {
      setCompleted(true);
      updateDailyStreak(dateStr);
      playWinSfx();
    }
  }

  function handleSlotTap(pos: CorePosition) {
    if (filledPositions.has(pos) || completed) return;
    if (selectedSlot === pos) {
      commitPick(pos);
    } else {
      playSelectSlotSfx();
      setSelectedSlot(pos);
    }
  }

  const optimalTotal = optimal?.totalPower ?? 0;
  const efficiency = completed
    ? calculateOptimalEfficiency(totalPower, optimalTotal)
    : 0;
  const exactMatches =
    completed && optimal
      ? CORE_POSITIONS.filter((pos) => {
          const mine = picks.find((p) => p.position === pos);
          const opt = optimal.picks.find((p) => p.position === pos);
          return mine?.character.id === opt?.character.id;
        }).length
      : 0;

  async function handleShareDaily() {
    playClickSfx();
    const text = [
      `Animaestro Daily Draft (${dateStr})`,
      `Power: ${totalPower} / ${optimalTotal} (${efficiency}% Optimal)`,
      `Exact Optimal Slots: ${exactMatches} / 8 | Streak: ${streak}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setShareMsg("Copied!");
    } catch {
      setShareMsg("Ready!");
    }
    window.setTimeout(() => setShareMsg(""), 2400);
  }

  if (completed) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10 space-y-6">
        <DynamicDuoOverlay duo={duoBanner} />
        <HighPickOverlay pick={highPickBanner} />

        <section className="rounded-3xl border border-amber-400/35 bg-gradient-to-b from-[#101D42] to-[#071026] p-6 sm:p-8 text-center shadow-2xl">
          <p className="text-xs font-extrabold uppercase tracking-[0.26em] text-sky-300">
            Daily Draft Complete • {dateStr}
          </p>
          <h1 className="font-display mt-2 text-3xl sm:text-5xl font-extrabold text-white">
            Your Daily Lineup
          </h1>

          <div className="mt-6 grid gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-blue-300/15 bg-[#0A1229]/85 p-4">
              <p className="text-xs font-bold uppercase text-slate-400">
                Your Power
              </p>
              <p className="font-mono-num mt-1 text-3xl font-extrabold text-white">
                {totalPower}
              </p>
            </div>
            <div className="rounded-2xl border border-blue-300/15 bg-[#0A1229]/85 p-4">
              <p className="text-xs font-bold uppercase text-slate-400">
                Optimal Max
              </p>
              <p className="font-mono-num mt-1 text-3xl font-extrabold text-amber-300">
                {optimalTotal}
              </p>
            </div>
            <div className="rounded-2xl border border-blue-300/15 bg-[#0A1229]/85 p-4">
              <p className="text-xs font-bold uppercase text-slate-400">
                Optimal Efficiency
              </p>
              <p className="font-mono-num mt-1 text-3xl font-extrabold text-sky-300">
                {efficiency}%
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                {exactMatches} of 8 exact optimal slots
              </p>
            </div>
            <div className="rounded-2xl border border-blue-300/15 bg-[#0A1229]/85 p-4">
              <p className="text-xs font-bold uppercase text-slate-400">
                Daily Streak
              </p>
              <p className="font-mono-num mt-1 inline-flex items-center gap-1.5 text-3xl font-extrabold text-amber-300">
                <Flame className="h-6 w-6" />
                {streak}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                playClickSfx();
                setShowOptimal((v) => !v);
              }}
              className="gold-cta inline-flex min-h-[46px] items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-extrabold"
            >
              <Eye className="h-4 w-4" />
              <span>
                {showOptimal ? "Hide Optimal Lineup" : "Reveal Optimal Lineup"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleShareDaily}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-2xl border border-sky-400/40 bg-sky-400/10 px-5 py-2.5 text-sm font-bold text-sky-200"
            >
              <Share2 className="h-4 w-4" />
              <span>{shareMsg || "Share Daily"}</span>
            </button>

            <Link
              to="/select/daily"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-2xl border border-blue-300/20 bg-[#0A1229] px-5 py-2.5 text-sm font-bold text-slate-200"
            >
              <ListFilter className="h-4 w-4 text-amber-300" />
              <span>Change Pool</span>
            </Link>
          </div>
        </section>

        {showOptimal && optimal && (
          <section className="rounded-3xl border border-amber-300/45 bg-[#0A1229]/90 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-extrabold text-amber-200">
                Optimal Solution ({optimal.totalPower} Power)
              </h2>
              <span className="text-xs text-slate-300">
                Computed across all 40,320 permutations
              </span>
            </div>
            <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
              {CORE_POSITIONS.map((pos) => {
                const pick = optimal.picks.find((p) => p.position === pos);
                if (!pick) return null;
                return (
                  <CharacterCard
                    key={pos}
                    character={pick.character}
                    grade={pick.grade}
                    power={pick.power}
                    positionLabel={pos}
                    hasSynergy={pick.hasSynergy}
                    dynamicDuoTier={pick.dynamicDuoTier}
                    compact
                  />
                );
              })}
            </div>
          </section>
        )}

        <section className="space-y-3">
          <h2 className="font-display text-xl font-extrabold text-white">
            Your Lineup ({totalPower} Power)
          </h2>
          <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
            {CORE_POSITIONS.map((pos) => {
              const pick = picks.find((p) => p.position === pos);
              if (!pick) return null;
              return (
                <CharacterCard
                  key={pos}
                  character={pick.character}
                  grade={pick.grade}
                  power={pick.power}
                  positionLabel={pos}
                  hasSynergy={pick.hasSynergy}
                  dynamicDuoTier={pick.dynamicDuoTier}
                  showStats
                />
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-3 pt-4 pb-28 sm:px-6 sm:py-6">
      <DynamicDuoOverlay duo={duoBanner} />
      <HighPickOverlay pick={highPickBanner} />
      <HowToPlayModal
        open={showRules}
        onClose={() => setShowRules(false)}
        mode="daily"
      />

      {/* Daily Badges & HUD */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-300/15 bg-[#0A1229]/90 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-xs font-extrabold text-amber-200 font-mono-num">
            <Calendar className="h-3.5 w-3.5" />
            Character {Math.min(picks.length + 1, 8)} / 8
          </span>
          <span className="rounded-xl border border-sky-400/30 bg-sky-400/10 px-3 py-1.5 text-xs font-bold text-sky-200">
            Seeded for Pool ({selectedAnimeIds.length} anime) • No Rerolls
          </span>
          <span className="text-xs sm:text-sm text-slate-300">
            Team Power:{" "}
            <strong className="font-mono-num text-white">{totalPower}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/select/daily"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-blue-300/20 bg-blue-950/60 px-3 text-xs font-bold text-slate-200 hover:border-amber-400/40"
          >
            <ListFilter className="h-3.5 w-3.5 text-amber-300" />
            <span>Pool</span>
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

      {/* Main Board */}
      <div className="grid gap-6 lg:grid-cols-[340px_1fr] lg:items-start">
        <div className="rounded-3xl border border-amber-400/30 bg-[#0A1229]/90 p-4 shadow-xl lg:sticky lg:top-20">
          <div className="mb-3 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-sky-300">
              <Sparkles className="h-3.5 w-3.5" />
              Daily Draw ({dateStr})
            </span>
          </div>
          {currentChar && (
            <div className="mx-auto max-w-[270px] sm:max-w-[300px]">
              <CharacterCard character={currentChar} draggable />
            </div>
          )}
          <p className="mt-3 text-center text-xs text-slate-400">
            Every placement is final. Inspect position weights before locking in.
          </p>
        </div>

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
                  disabled={Boolean(pick)}
                  showBreakdownToggle
                  onClick={() => handleSlotTap(pos)}
                  onDragOver={(e) => {
                    if (pick) return;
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

      {selectedSlot && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-amber-400/40 bg-[#050914]/95 px-4 py-3 backdrop-blur-xl safe-bottom">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Confirm Daily Slot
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
