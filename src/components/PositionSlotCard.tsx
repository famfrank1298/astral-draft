import { useState } from "react";
import { Info, Lock, Sparkles, Zap } from "lucide-react";
import type { DraftPick, DraftPosition } from "../types/game.ts";
import {
  CORE_POSITION_DESCRIPTIONS,
  POWER_POSITION_META,
} from "../engine/positions.ts";
import { PositionIcon } from "./PositionIcon.tsx";
import { getGradeFrameClasses } from "./CharacterCard.tsx";
import { CharacterPortrait } from "./CharacterPortrait.tsx";
import { useOptionalDraftConfig } from "../context/DraftConfigContext.tsx";

interface PositionSlotCardProps {
  position: DraftPosition;
  pick?: DraftPick;
  isSelected?: boolean;
  isDragOver?: boolean;
  isPowerPosition?: boolean;
  disabled?: boolean;
  showBreakdownToggle?: boolean;
  onClick?: () => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDragLeave?: () => void;
  onDrop?: (e: React.DragEvent) => void;
}

export function PositionSlotCard({
  position,
  pick,
  isSelected = false,
  isDragOver = false,
  isPowerPosition = false,
  disabled = false,
  showBreakdownToggle = true,
  onClick,
  onDragOver,
  onDragLeave,
  onDrop,
}: PositionSlotCardProps) {
  const [showInfo, setShowInfo] = useState(false);
  const showAllBreakdowns = useOptionalDraftConfig()?.showAllBreakdowns ?? false;
  const isBreakdownOpen = showAllBreakdowns || showInfo;

  const infoText =
    position in CORE_POSITION_DESCRIPTIONS
      ? CORE_POSITION_DESCRIPTIONS[
          position as keyof typeof CORE_POSITION_DESCRIPTIONS
        ].breakdown
      : POWER_POSITION_META[position as keyof typeof POWER_POSITION_META]
          ?.scoringSummary ?? "";

  if (pick) {
    const frame = getGradeFrameClasses(pick.grade);
    return (
      <div
        className={`relative flex items-center gap-3 overflow-hidden rounded-2xl border-2 bg-[#0A1229]/95 p-2.5 transition ${frame.border}`}
      >
        <div className="relative h-20 w-15 shrink-0 overflow-hidden rounded-xl border border-blue-300/20 bg-[#101D42]">
          <CharacterPortrait
            imageUrl={pick.character.imageUrl}
            name={pick.character.name}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-200">
              <PositionIcon position={position} className="h-3.5 w-3.5 text-amber-300" />
              {position}
              {isPowerPosition && (
                <span className="rounded bg-sky-400/20 px-1.5 py-0.5 text-[9px] text-sky-200">
                  Power Slot
                </span>
              )}
            </span>
            <Lock className="h-3 w-3 text-slate-400 shrink-0" aria-hidden="true" />
          </div>

          <p className="mt-0.5 truncate text-sm font-extrabold text-white">
            {pick.character.name}
          </p>
          <p className="truncate text-[11px] text-blue-200/80">
            {pick.character.anime}
          </p>

          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span
              className={`font-mono-num rounded-md px-1.5 py-0.5 text-[11px] font-extrabold ${frame.badge}`}
            >
              {pick.grade} • {pick.power}
            </span>
            {pick.hasSynergy && (
              <span className="inline-flex items-center gap-0.5 rounded-md border border-sky-300/35 bg-sky-400/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                <Sparkles className="h-2.5 w-2.5" />+{pick.seriesLinkBonus}
              </span>
            )}
            {pick.hasDynamicDuo && (
              <span className="inline-flex items-center gap-0.5 rounded-md border border-amber-300/45 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                <Zap className="h-2.5 w-2.5" />+{pick.dynamicDuoBonus}
              </span>
            )}
          </div>
          {showAllBreakdowns && showBreakdownToggle && infoText && (
            <p className="mt-1.5 border-t border-blue-300/10 pt-1 text-[10px] font-medium leading-snug text-sky-200/85">
              Weights: {infoText}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={`relative rounded-2xl border-2 transition-all ${
        isSelected
          ? "border-amber-300 bg-blue-900/65 shadow-[0_0_24px_rgba(245,196,81,0.3)]"
          : isDragOver
          ? "border-sky-300 bg-blue-900/55 scale-[1.01] shadow-[0_0_24px_rgba(56,189,248,0.28)]"
          : isPowerPosition
          ? "border-amber-400/35 bg-[#101D42]/80 hover:border-amber-300/60"
          : "border-blue-300/20 bg-[#0A1229]/85 hover:border-amber-400/45 hover:bg-[#101D42]/80"
      }`}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        aria-pressed={isSelected}
        className="flex min-h-[82px] w-full flex-col justify-between p-3 text-left disabled:cursor-not-allowed disabled:opacity-60"
      >
        <div className="flex w-full items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border ${
                isSelected
                  ? "border-amber-300 bg-amber-400/20 text-amber-200"
                  : "border-blue-300/20 bg-blue-950/70 text-amber-300"
              }`}
            >
              <PositionIcon position={position} className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-extrabold text-white flex items-center gap-1.5">
                {position}
                {isPowerPosition && (
                  <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-amber-200">
                    Power
                  </span>
                )}
              </p>
              <p className="text-[11px] font-medium text-slate-400">
                {isSelected
                  ? "Tap again to lock pick"
                  : "Drop or tap to assign"}
              </p>
            </div>
          </div>

          {isSelected && (
            <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#071026]">
              Selected
            </span>
          )}
        </div>
      </button>

      {showBreakdownToggle && infoText && (
        <div className="border-t border-blue-300/10 px-3 py-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          {showAllBreakdowns ? (
            <>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-sky-300/85">
                <Info className="h-3 w-3 shrink-0" aria-hidden="true" />
                Weights
              </span>
              <span className="text-[11px] font-medium leading-snug text-amber-200/90">
                {infoText}
              </span>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowInfo((v) => !v);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-200/80 hover:text-amber-200"
              >
                <Info className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showInfo ? "Hide weights" : "Position weights"}</span>
              </button>
              {isBreakdownOpen && (
                <span className="text-[10px] font-medium leading-snug text-amber-200/90 text-right">
                  {infoText}
                </span>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
