import { Link } from "react-router-dom";
import { ArrowRight, Calendar, CheckCircle2, Swords, Trophy } from "lucide-react";
import { useDraftConfig } from "../context/DraftConfigContext.tsx";
import { playClickSfx } from "../utils/sfx.ts";

export function GamesHubPage() {
  const { hasSavedDefaults, applySavedDefaults, selectedAnimeIds, selectedPoolCharacters } =
    useDraftConfig();

  const modes = [
    {
      title: "Solo Blind Draft",
      badge: "Featured",
      desc: "Draft 8 unseen characters from your selected anime pool, use 1 Fate Rewrite reroll, and chase a Legendary 750+ lineup.",
      selectTo: "/select/solo",
      quickTo: "/games/draft",
      icon: Trophy,
      accent: "border-amber-400/45 from-[#122252] to-[#0A1229]",
    },
    {
      title: "Daily Draft",
      badge: "Daily Puzzle",
      desc: "Zero rerolls. Face today's deterministic Pacific-date draw from your chosen anime pool and compare against the 8! optimal solution.",
      selectTo: "/select/daily",
      quickTo: "/daily",
      icon: Calendar,
      accent: "border-sky-400/35 from-[#0D1E47] to-[#0A1229]",
    },
    {
      title: "1v1 Multiplayer Arena",
      badge: "Online + Pass & Play",
      desc: "9-round tactical showdown with Power Positions, Ascensions, opponent Disruptions, and Decoy siphons — online room codes or local hot-seat.",
      selectTo: "/select/multiplayer",
      quickTo: "/games/draft/multiplayer",
      icon: Swords,
      accent: "border-amber-300/35 from-[#101D42] to-[#071026]",
    },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.24em] text-amber-300">
            Arena Modes
          </p>
          <h1 className="font-display mt-1 text-3xl sm:text-4xl font-extrabold text-white">
            Choose Your Draft Mode
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            Every mode begins with your anime pool selection so you control the roster.
          </p>
        </div>

        {hasSavedDefaults && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Saved default ready ({selectedAnimeIds.length} anime /{" "}
              {selectedPoolCharacters.length} chars)
            </span>
          </div>
        )}
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        {modes.map((m) => {
          const Icon = m.icon;
          return (
            <div
              key={m.title}
              className={`flex flex-col justify-between rounded-3xl border bg-gradient-to-b p-6 shadow-xl ${m.accent}`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-400/10 text-amber-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-full border border-blue-300/25 bg-blue-950/70 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-200">
                    {m.badge}
                  </span>
                </div>

                <h2 className="font-display mt-5 text-xl font-extrabold text-white">
                  {m.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  {m.desc}
                </p>
              </div>

              <div className="mt-6 space-y-2.5">
                <Link
                  to={m.selectTo}
                  onClick={() => playClickSfx()}
                  className="gold-cta flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-extrabold transition"
                >
                  <span>Select Anime &amp; Play</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>

                {hasSavedDefaults && (
                  <Link
                    to={m.quickTo}
                    onClick={() => {
                      applySavedDefaults();
                      playClickSfx();
                    }}
                    className="flex min-h-[44px] w-full items-center justify-center rounded-2xl border border-blue-300/25 bg-blue-950/60 px-4 py-2.5 text-xs font-bold text-amber-200 transition hover:border-amber-400/50 hover:bg-blue-900/60"
                  >
                    Quick-Start with Saved Defaults →
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
