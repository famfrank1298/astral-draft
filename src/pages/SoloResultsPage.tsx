import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  FastForward,
  Gamepad2,
  ListFilter,
  RotateCcw,
  Share2,
  Sparkles,
  Trophy,
} from "lucide-react";
import { CORE_POSITIONS } from "../engine/positions.ts";
import type { SoloDraftResult } from "../types/game.ts";
import { SOLO_RESULT_STORAGE_KEY } from "./SoloDraftPage.tsx";
import { CharacterCard } from "../components/CharacterCard.tsx";
import { playClickSfx } from "../utils/sfx.ts";

export function SoloResultsPage() {
  const navigate = useNavigate();
  const [result] = useState<SoloDraftResult | null>(() => {
    try {
      const raw = window.sessionStorage.getItem(SOLO_RESULT_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SoloDraftResult) : null;
    } catch {
      window.sessionStorage.removeItem(SOLO_RESULT_STORAGE_KEY);
      return null;
    }
  });
  const [revealedCount, setRevealedCount] = useState(0);
  const [stage, setStage] = useState<"revealing" | "final">("revealing");
  const [shareMsg, setShareMsg] = useState("");

  useEffect(() => {
    if (!result) {
      navigate("/games/draft", { replace: true });
    }
  }, [result, navigate]);

  const orderedPicks = useMemo(() => {
    if (!result) return [];
    return CORE_POSITIONS.flatMap((pos) => {
      const found = result.picks.find((p) => p.position === pos);
      return found ? [found] : [];
    });
  }, [result]);

  useEffect(() => {
    if (!result || stage !== "revealing") return;
    if (revealedCount >= orderedPicks.length) {
      const t = window.setTimeout(() => setStage("final"), 600);
      return () => window.clearTimeout(t);
    }
    const prev = revealedCount > 0 ? orderedPicks[revealedCount - 1] : null;
    const delay =
      prev?.grade === "U" || prev?.grade === "S+"
        ? 1400
        : prev?.grade === "S"
        ? 1100
        : 750;
    const t = window.setTimeout(() => setRevealedCount((c) => c + 1), delay);
    return () => window.clearTimeout(t);
  }, [result, stage, revealedCount, orderedPicks]);

  const runningPower = useMemo(
    () =>
      orderedPicks
        .slice(0, revealedCount)
        .reduce((sum, p) => sum + p.power, 0),
    [orderedPicks, revealedCount]
  );

  const mvpPick = useMemo(() => {
    if (!result || result.picks.length === 0) return null;
    return [...result.picks].sort((a, b) => b.power - a.power)[0];
  }, [result]);

  if (!result) return null;

  const displayedTotal = stage === "final" ? result.totalPower : runningPower;

  async function handleShare() {
    if (!result) return;
    playClickSfx();
    const lines = orderedPicks
      .map(
        (p) => `${p.position}: ${p.character.name} — ${p.grade} (${p.power})`
      )
      .join("\n");
    const mvpLine = mvpPick
      ? `Draft MVP: ${mvpPick.character.name} (${mvpPick.power} Power)`
      : "";
    const text = [
      `I just finished an Animaestro Draft!`,
      `Grade: ${result.grade} | Total Power: ${result.totalPower} | Avg: ${result.averagePower}`,
      mvpLine,
      "",
      lines,
    ]
      .filter(Boolean)
      .join("\n");

    try {
      if (navigator.share) {
        await navigator.share({
          title: `${result.grade} Animaestro Draft`,
          text,
          url: window.location.href,
        });
        setShareMsg("Draft shared!");
      } else {
        await navigator.clipboard.writeText(text);
        setShareMsg("Results copied!");
      }
    } catch {
      try {
        await navigator.clipboard.writeText(text);
        setShareMsg("Results copied!");
      } catch {
        setShareMsg("Unable to copy");
      }
    }
    window.setTimeout(() => setShareMsg(""), 2500);
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10 space-y-6">
      {stage !== "final" && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              playClickSfx();
              setRevealedCount(orderedPicks.length);
              setStage("final");
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-amber-400/45 bg-[#0A1229]/90 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-amber-200 hover:bg-blue-900/60"
          >
            <FastForward className="h-4 w-4" />
            Skip Reveal
          </button>
        </div>
      )}

      {/* Report Header */}
      <section className="rounded-3xl border border-amber-400/35 bg-gradient-to-b from-[#101D42] to-[#071026] p-6 sm:p-8 text-center shadow-2xl">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="text-xs font-extrabold uppercase tracking-[0.26em] text-sky-300">
            Final Draft Report
          </span>
          {stage === "final" && result.isNewHighScore && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-400/20 px-3 py-0.5 text-xs font-extrabold text-amber-200">
              <Sparkles className="h-3.5 w-3.5" />
              New Record!
            </span>
          )}
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-blue-300/15 bg-[#0A1229]/85 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Team Grade
            </p>
            <p className="font-display mt-1 text-3xl sm:text-4xl font-extrabold text-amber-300">
              {stage === "final" ? result.grade : "—"}
            </p>
          </div>
          <div className="rounded-2xl border border-blue-300/15 bg-[#0A1229]/85 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Team Power
            </p>
            <p className="font-mono-num mt-1 text-3xl sm:text-4xl font-extrabold text-white">
              {displayedTotal}
            </p>
          </div>
          <div className="rounded-2xl border border-blue-300/15 bg-[#0A1229]/85 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Average Power
            </p>
            <p className="font-mono-num mt-1 text-3xl sm:text-4xl font-extrabold text-sky-300">
              {stage === "final" ? result.averagePower : "—"}
            </p>
          </div>
        </div>

        {stage === "final" && mvpPick && (
          <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-4 py-1.5 text-xs sm:text-sm font-bold text-amber-200">
            <Trophy className="h-4 w-4" />
            Draft MVP: {mvpPick.character.name} ({mvpPick.position} •{" "}
            {mvpPick.power} Power)
          </p>
        )}
      </section>

      {/* Revealed Lineup Grid */}
      <section className="grid gap-4 grid-cols-2 md:grid-cols-4">
        {orderedPicks.map((pick, idx) => {
          const isShown = idx < revealedCount || stage === "final";
          if (!isShown) {
            return (
              <div
                key={pick.position}
                className="flex aspect-[3/4] flex-col items-center justify-center rounded-2xl border border-blue-300/15 bg-[#0A1229]/60 p-4 text-center"
              >
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {pick.position}
                </span>
                <span className="mt-2 text-xs text-slate-500">Revealing…</span>
              </div>
            );
          }
          return (
            <CharacterCard
              key={pick.position}
              character={pick.character}
              grade={pick.grade}
              power={pick.power}
              positionLabel={pick.position}
              hasSynergy={pick.hasSynergy}
              dynamicDuoTier={pick.dynamicDuoTier}
              showStats={stage === "final"}
            />
          );
        })}
      </section>

      {/* Bottom Action Buttons */}
      {stage === "final" && (
        <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-2xl border border-sky-400/40 bg-sky-400/10 px-6 py-3 text-sm font-extrabold text-sky-200 hover:bg-sky-400/20"
          >
            <Share2 className="h-4 w-4" />
            <span>{shareMsg || "Share Draft"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playClickSfx();
              window.sessionStorage.removeItem(SOLO_RESULT_STORAGE_KEY);
              navigate("/games/draft");
            }}
            className="gold-cta inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Draft Again</span>
          </button>

          <Link
            to="/select/solo"
            onClick={() => playClickSfx()}
            className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-2xl border border-blue-300/25 bg-[#0A1229] px-5 py-3 text-sm font-bold text-slate-200 hover:border-amber-400/40"
          >
            <ListFilter className="h-4 w-4 text-amber-300" />
            <span>Change Anime Pool</span>
          </Link>

          <Link
            to="/games"
            onClick={() => playClickSfx()}
            className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-2xl border border-blue-300/20 bg-[#0A1229] px-5 py-3 text-sm font-bold text-slate-300 hover:text-white"
          >
            <Gamepad2 className="h-4 w-4" />
            <span>Back to Modes</span>
          </Link>
        </div>
      )}
    </div>
  );
}
