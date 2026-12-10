import { Link } from "react-router-dom";
import {
  ArrowRight,
  Calendar,
  ListFilter,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Zap,
} from "lucide-react";
import { FourStarOrb } from "../components/FourStarOrb.tsx";
import { useDraftConfig } from "../context/DraftConfigContext.tsx";
import { playClickSfx } from "../utils/sfx.ts";

export function HomePage() {
  const {
    datasetReady,
    allAnime,
    allCharacters,
    hasSavedDefaults,
    applySavedDefaults,
    selectedAnimeIds,
    selectedPoolCharacters,
  } = useDraftConfig();

  const totalAnimeCount = datasetReady ? allAnime.length : 85;
  const totalCharCount = datasetReady ? allCharacters.length : 635;
  const activeAnimeCount = datasetReady ? selectedAnimeIds.length : 85;
  const activeCharCount = datasetReady ? selectedPoolCharacters.length : 635;

  const steps = [
    {
      num: "01",
      title: "Curate Pool",
      desc: "Filter across 85 anime including 25+ Shonen classics & new-gen hits, or load your saved defaults.",
    },
    {
      num: "02",
      title: "Draw & Strategize",
      desc: "Each round reveals 1 unseen character. Place them where their 6 attributes shine brightest.",
    },
    {
      num: "03",
      title: "Link & Ascend",
      desc: "Trigger Series Links, Dynamic Duos, and Ultra 99 slots — plus Ascensions & Disruptions in 1v1.",
    },
    {
      num: "04",
      title: "Claim Supremacy",
      desc: "Chase Legendary 750+ rosters in Solo, optimal efficiency in Daily, or position victory in 1v1.",
    },
  ];

  const strategies = [
    {
      icon: RotateCcw,
      title: "Fate Rewrite",
      desc: "Burn your single reroll in Solo or 1v1 to replace a misfitting draw with an unseen challenger.",
    },
    {
      icon: Zap,
      title: "Dynamic Duos & Series Link",
      desc: "Stack characters from the same anime for up to +3 each, and pair iconic rivals for up to +5 Power.",
    },
    {
      icon: Shield,
      title: "Power Positions",
      desc: "Multiplayer adds a 9th tactical slot — from 2-point Prodigy & Apex to opponent-siphoning Decoy.",
    },
    {
      icon: Sparkles,
      title: "Ascensions & Disruptions",
      desc: "Outmaneuver your rival post-draft with 24 team-wide Ascensions and 14 targeted Disruptions.",
    },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 space-y-14">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-amber-400/30 bg-gradient-to-br from-[#0D193D] via-[#0A1229] to-[#060C1E] p-6 sm:p-10 lg:p-14 shadow-[0_24px_64px_-20px_rgba(2,6,23,0.9)]">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-amber-400/12 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-blue-500/20 blur-3xl" />

        <div className="relative z-10 grid items-center gap-8 lg:grid-cols-[1.25fr_0.75fr]">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-[0.2em] text-amber-200">
              <Sparkles className="h-3.5 w-3.5" />
              {totalAnimeCount} Anime • {totalCharCount} Characters
            </div>

            <h1 className="font-display mt-5 text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.08]">
              Draft.{" "}
              <span className="bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-300 bg-clip-text text-transparent">
                Synergize.
              </span>{" "}
              Ascend.
            </h1>

            <p className="mt-4 max-w-2xl text-sm sm:text-base leading-relaxed text-slate-300">
              Command your anime roster across eight tactical roles. Filter your
              favorite Shonen pools, trigger explosive Dynamic Duos, conquer the
              Daily puzzle, or clash in 1v1 Arena battles.
            </p>

            {/* Primary Actions */}
            <div className="mt-7 flex flex-col sm:flex-row flex-wrap gap-3">
              <Link
                to="/select/solo"
                onClick={() => playClickSfx()}
                className="gold-cta inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm sm:text-base font-extrabold transition"
              >
                <Trophy className="h-5 w-5" />
                <span>Solo Draft</span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              <Link
                to="/select/multiplayer"
                onClick={() => playClickSfx()}
                className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-amber-400/45 bg-blue-900/50 px-6 py-3 text-sm sm:text-base font-extrabold text-amber-100 transition hover:bg-blue-800/60"
              >
                <Swords className="h-5 w-5 text-amber-300" />
                <span>1v1 Multiplayer</span>
              </Link>

              <Link
                to="/select/daily"
                onClick={() => playClickSfx()}
                className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-blue-300/25 bg-[#0A1229]/80 px-5 py-3 text-sm font-bold text-slate-100 transition hover:border-sky-300/50 hover:bg-blue-950/70"
              >
                <Calendar className="h-4 w-4 text-sky-300" />
                <span>Daily Draft</span>
              </Link>
            </div>

            {/* Quick-start with saved defaults */}
            <div className="mt-5 flex flex-wrap items-center gap-3 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-blue-300/15 bg-blue-950/60 px-3 py-1.5">
                <ListFilter className="h-3.5 w-3.5 text-amber-300" />
                Active pool:{" "}
                <strong className="text-amber-200 font-mono-num">
                  {activeAnimeCount} anime / {activeCharCount} chars
                </strong>
              </span>
              {hasSavedDefaults && (
                <Link
                  to="/games/draft"
                  onClick={() => {
                    applySavedDefaults();
                    playClickSfx();
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-1.5 font-bold text-emerald-200 transition hover:bg-emerald-500/20"
                >
                  Use My Defaults &amp; Quick-Start →
                </Link>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center justify-center">
            <div className="relative flex flex-col items-center rounded-3xl border border-amber-400/25 bg-[#071026]/85 p-7 text-center shadow-2xl">
              <div className="animate-astral-pulse">
                <FourStarOrb size={120} />
              </div>
              <p className="font-display mt-4 text-lg font-bold text-amber-200">
                Four-Star Crest
              </p>
              <p className="mt-1 max-w-[230px] text-xs text-slate-300">
                8 Core Positions • 9 Power Slots • 24 Ascensions • 14 Disruptions
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section aria-labelledby="how-it-works-heading">
        <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.24em] text-sky-300">
              How It Works
            </p>
            <h2
              id="how-it-works-heading"
              className="font-display mt-1 text-2xl sm:text-3xl font-extrabold text-white"
            >
              Four Steps to an S+ Lineup
            </h2>
          </div>
          <Link
            to="/games"
            className="text-sm font-bold text-amber-300 hover:text-amber-200"
          >
            Explore All Modes →
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s) => (
            <div
              key={s.num}
              className="rounded-2xl border border-blue-300/15 bg-[#0A1229]/90 p-5 shadow-lg transition hover:border-amber-400/40"
            >
              <span className="font-mono-num text-xs font-extrabold tracking-widest text-amber-300">
                STEP {s.num}
              </span>
              <h3 className="mt-2 text-lg font-extrabold text-white">{s.title}</h3>
              <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-300">
                {s.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Strategy Showcase */}
      <section aria-labelledby="strategy-heading">
        <div className="mb-6">
          <p className="text-xs font-extrabold uppercase tracking-[0.24em] text-amber-300">
            Tactical Depth
          </p>
          <h2
            id="strategy-heading"
            className="font-display mt-1 text-2xl sm:text-3xl font-extrabold text-white"
          >
            Strategy Shapes Every Draft
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {strategies.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex items-start gap-4 rounded-2xl border border-blue-300/15 bg-gradient-to-br from-[#0E1B40]/90 to-[#081024] p-5"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-400/10 text-amber-300">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-300">
                    {item.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
