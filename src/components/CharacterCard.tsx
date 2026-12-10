import { useState } from "react";
import type { Character, PickGrade } from "../types/game.ts";
import { Sparkles, Zap } from "lucide-react";

const STAT_LABELS: Array<{ key: keyof Character["stats"]; short: string }> = [
  { key: "leadership", short: "LDR" },
  { key: "power", short: "PWR" },
  { key: "utility", short: "UTL" },
  { key: "speed", short: "SPD" },
  { key: "iq", short: "IQ" },
  { key: "defense", short: "DEF" },
];

export function getGradeFrameClasses(grade?: PickGrade): {
  border: string;
  badge: string;
} {
  switch (grade) {
    case "U":
      return {
        border:
          "border-amber-200 ring-2 ring-sky-300/70 shadow-[0_0_28px_rgba(245,196,81,0.55),0_0_48px_rgba(56,189,248,0.35)]",
        badge:
          "bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 text-[#071026]",
      };
    case "S+":
      return {
        border:
          "border-amber-400 ring-1 ring-amber-300/60 shadow-[0_0_24px_rgba(245,196,81,0.45)]",
        badge: "bg-gradient-to-r from-amber-300 to-orange-400 text-[#071026]",
      };
    case "S":
      return {
        border:
          "border-sky-300 shadow-[0_0_22px_rgba(56,189,248,0.4)]",
        badge: "bg-sky-300 text-[#071026]",
      };
    case "A+":
      return {
        border:
          "border-indigo-400 shadow-[0_0_16px_rgba(129,140,248,0.35)]",
        badge: "bg-indigo-400 text-[#071026]",
      };
    case "A":
      return {
        border:
          "border-emerald-400/80 shadow-[0_0_14px_rgba(52,211,153,0.28)]",
        badge: "bg-emerald-400 text-[#071026]",
      };
    default:
      return {
        border: "border-blue-300/25",
        badge: "bg-blue-900/90 text-amber-200 border border-amber-400/30",
      };
  }
}

interface CharacterCardProps {
  character: Character;
  grade?: PickGrade;
  power?: number;
  positionLabel?: string;
  hasSynergy?: boolean;
  dynamicDuoTier?: string | null;
  showStats?: boolean;
  draggable?: boolean;
  onDragStart?: () => void;
  compact?: boolean;
}

export function CharacterCard({
  character,
  grade,
  power,
  positionLabel,
  hasSynergy,
  dynamicDuoTier,
  showStats = false,
  draggable = false,
  onDragStart,
  compact = false,
}: CharacterCardProps) {
  const [loaded, setLoaded] = useState(false);
  const frame = getGradeFrameClasses(grade);
  const imgSrc = `${import.meta.env.BASE_URL}${character.imageUrl}`;

  return (
    <div
      draggable={draggable}
      onDragStart={onDragStart}
      className={`group relative overflow-hidden rounded-2xl border-2 bg-[#0A1229] transition-all select-none ${
        draggable ? "cursor-grab active:cursor-grabbing" : ""
      } ${frame.border}`}
    >
      {/* Portrait Container (uniform 3:4 aspect ratio) */}
      <div
        className={`relative w-full overflow-hidden bg-[#0F1B3D] ${
          compact ? "aspect-[4/5]" : "aspect-[3/4]"
        }`}
      >
        {!loaded && (
          <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-[#0F1B3D] via-[#172B63] to-[#0A1229]" />
        )}
        <img
          src={imgSrc}
          alt={character.name}
          draggable={false}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          className={`h-full w-full object-cover object-top transition-opacity duration-300 ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050914] via-[#050914]/25 to-transparent" />

        {/* Top Badges */}
        <div className="absolute inset-x-2 top-2 flex items-start justify-between gap-1.5">
          {character.rarity?.type === "Ultra" ? (
            <span className="inline-flex max-w-[115px] sm:max-w-none items-center gap-1 truncate rounded-full border border-amber-200/80 bg-[#050914]/80 px-2 py-0.5 text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-amber-200 backdrop-blur-md">
              <Sparkles className="h-3 w-3 shrink-0 text-sky-300" />
              <span className="truncate">Ultra {character.rarity.position}</span>
            </span>
          ) : positionLabel ? (
            <span className="max-w-[96px] sm:max-w-none truncate rounded-full border border-blue-300/30 bg-[#050914]/75 px-2 py-0.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-blue-100 backdrop-blur-md">
              {positionLabel}
            </span>
          ) : (
            <span />
          )}

          {grade && (
            <span
              className={`font-mono-num shrink-0 whitespace-nowrap rounded-lg px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-xs font-extrabold shadow-md ${frame.badge}`}
            >
              {grade}
              {typeof power === "number" ? `•${power}` : ""}
            </span>
          )}
        </div>

        {/* Bottom Identity Overlay */}
        <div className="absolute inset-x-3 bottom-2.5">
          <div className="flex flex-wrap gap-1.5 mb-1">
            {hasSynergy && (
              <span className="rounded-md border border-sky-300/40 bg-sky-400/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-200 backdrop-blur-md">
                Series Link
              </span>
            )}
            {dynamicDuoTier && (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-300/50 bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200 backdrop-blur-md">
                <Zap className="h-3 w-3" />
                {dynamicDuoTier} Duo
              </span>
            )}
          </div>
          <p className="truncate text-sm sm:text-base font-extrabold text-white drop-shadow">
            {character.name}
          </p>
          <p className="truncate text-[11px] font-semibold text-amber-200/90">
            {character.anime}
          </p>
        </div>
      </div>

      {/* Optional Stat Strip (hidden during Blind Draft unless revealed or in Results) */}
      {showStats && (
        <div className="grid grid-cols-6 gap-1 border-t border-blue-300/15 bg-[#071026] px-2 py-2 text-center">
          {STAT_LABELS.map(({ key, short }) => (
            <div key={key}>
              <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                {short}
              </div>
              <div className="font-mono-num text-xs font-bold text-amber-200">
                {character.stats[key]}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
