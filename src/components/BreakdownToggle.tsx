import { SlidersHorizontal } from "lucide-react";
import { useOptionalDraftConfig } from "../context/DraftConfigContext.tsx";
import { playClickSfx } from "../utils/sfx.ts";

interface BreakdownToggleProps {
  className?: string;
}

export function BreakdownToggle({ className = "" }: BreakdownToggleProps) {
  const ctx = useOptionalDraftConfig();
  if (!ctx) return null;

  const { showAllBreakdowns, toggleShowAllBreakdowns } = ctx;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={showAllBreakdowns}
      onClick={() => {
        playClickSfx();
        toggleShowAllBreakdowns();
      }}
      className={`inline-flex min-h-[40px] items-center justify-between gap-2.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
        showAllBreakdowns
          ? "border-amber-400/60 bg-amber-400/15 text-amber-200 shadow-[0_0_16px_rgba(245,196,81,0.16)]"
          : "border-blue-300/20 bg-[#0A1229]/90 text-slate-200 hover:border-amber-400/40"
      } ${className}`}
    >
      <span className="inline-flex items-center gap-1.5">
        <SlidersHorizontal
          className={`h-3.5 w-3.5 shrink-0 ${
            showAllBreakdowns ? "text-amber-300" : "text-sky-300"
          }`}
          aria-hidden="true"
        />
        <span>Show all breakdowns</span>
      </span>
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition ${
          showAllBreakdowns
            ? "border-amber-300 bg-amber-400"
            : "border-blue-300/30 bg-[#071026]"
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full transition ${
            showAllBreakdowns
              ? "translate-x-4 bg-[#071026]"
              : "translate-x-0.5 bg-slate-300"
          }`}
        />
      </span>
    </button>
  );
}
