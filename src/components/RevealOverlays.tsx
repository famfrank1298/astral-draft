import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Link } from "react-router-dom";
import { Scale, Sparkles, X, Zap } from "lucide-react";
import type { Character, DraftPick, DynamicDuoTier } from "../types/game.ts";
import { CORE_POSITIONS, CORE_POSITION_DESCRIPTIONS } from "../engine/positions.ts";
import { FourStarOrb } from "./FourStarOrb.tsx";
import { PositionIcon } from "./PositionIcon.tsx";
import { CharacterPortrait } from "./CharacterPortrait.tsx";

export interface DuoBannerState {
  tier: DynamicDuoTier;
  bonus: number;
  firstCharacter: Character;
  secondCharacter: Character;
}

export function HighPickOverlay({ pick }: { pick: DraftPick | null }) {
  return (
    <MotionConfig reducedMotion="user">
    <AnimatePresence>
      {pick && (
        <motion.div
          key={`${pick.character.id}-${pick.grade}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#050914]/90 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ scale: 0.84, y: 16 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-sm overflow-hidden rounded-3xl border-2 border-amber-300 bg-gradient-to-b from-[#101D42] to-[#050914] p-6 text-center shadow-[0_0_70px_rgba(245,196,81,0.45)]"
          >
            <div className="mx-auto mb-3 flex justify-center">
              <FourStarOrb size={52} />
            </div>
            <p className="text-xs font-extrabold uppercase tracking-[0.28em] text-sky-300">
              {pick.grade === "U"
                ? "Ultra Ascension"
                : pick.grade === "S+"
                ? "Limit Break"
                : "Elite Pick"}
            </p>
            <h2 className="font-display mt-1 text-3xl font-extrabold bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-200 bg-clip-text text-transparent">
              Grade {pick.grade} • {pick.power}
            </h2>
            <div className="relative mx-auto mt-4 h-44 w-33 overflow-hidden rounded-2xl border-2 border-amber-300/70 shadow-xl">
              <CharacterPortrait
                imageUrl={pick.character.imageUrl}
                name={pick.character.name}
                loading="eager"
              />
            </div>
            <p className="mt-3 text-lg font-extrabold text-white">
              {pick.character.name}
            </p>
            <p className="text-xs font-semibold text-amber-200/90">
              Locked at {pick.position}
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </MotionConfig>
  );
}

export function DynamicDuoOverlay({ duo }: { duo: DuoBannerState | null }) {
  return (
    <MotionConfig reducedMotion="user">
    <AnimatePresence>
      {duo && (
        <motion.div
          key={`${duo.firstCharacter.id}-${duo.secondCharacter.id}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#050914]/92 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ scale: 0.85, y: 18 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md rounded-3xl border-2 border-amber-300 bg-gradient-to-b from-[#16285A] to-[#071026] p-6 text-center shadow-[0_0_80px_rgba(245,196,81,0.5)]"
          >
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-400/15 px-3 py-1 text-xs font-extrabold uppercase tracking-[0.22em] text-amber-200">
              <Zap className="h-3.5 w-3.5" />
              {duo.tier} Dynamic Duo (+{duo.bonus} Each)
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              {[duo.firstCharacter, duo.secondCharacter].map((c) => (
                <div
                  key={c.id}
                  className="overflow-hidden rounded-2xl border border-amber-300/50 bg-[#0A1229]"
                >
                  <div className="relative aspect-[3/4] w-full">
                    <CharacterPortrait
                      imageUrl={c.imageUrl}
                      name={c.name}
                      loading="eager"
                    />
                  </div>
                  <p className="truncate px-2 py-2 text-xs font-extrabold text-white">
                    {c.name}
                  </p>
                </div>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </MotionConfig>
  );
}

export function HowToPlayModal({
  open,
  onClose,
  mode = "solo",
}: {
  open: boolean;
  onClose: () => void;
  mode?: "solo" | "daily" | "multiplayer";
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="how-to-play-title"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88dvh] w-full sm:max-w-xl overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-amber-400/35 bg-[#0A1229] p-5 sm:p-6 shadow-2xl safe-bottom"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.24em] text-sky-300">
              {mode === "daily"
                ? "Daily Draft Rules"
                : mode === "multiplayer"
                ? "1v1 Arena Rules"
                : "Blind Draft Rules"}
            </p>
            <h2
              id="how-to-play-title"
              className="font-display mt-1 text-xl font-extrabold text-amber-200"
            >
              How to Play Animaestro
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rules"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-blue-900/50 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-sm leading-relaxed text-slate-200">
          <div className="rounded-2xl border border-blue-300/15 bg-[#101D42]/60 p-4 space-y-1.5">
            <h3 className="font-bold text-amber-200 flex items-center gap-1.5">
              <Sparkles className="h-4 w-4" />
              Core Flow
            </h3>
            <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-slate-300">
              <li>
                You draw <strong>1 unseen anime character</strong> per round from your
                selected anime pool.
              </li>
              <li>
                Drag (desktop) or tap a position + confirm (mobile) to lock the character
                into an open slot. Placements are permanent.
              </li>
              {mode === "solo" && (
                <li>
                  <strong>Fate Rewrite</strong> lets you redraw your current character{" "}
                  <strong>once</strong> per game.
                </li>
              )}
              {mode === "daily" && (
                <li>
                  <strong>No rerolls</strong> in Daily Draft. Every player with the same
                  anime pool faces the exact same date-seeded 8-character lineup.
                </li>
              )}
              {mode === "multiplayer" && (
                <li>
                  Draft <strong>9 rounds</strong> (8 Core Positions + 1 chosen Power
                  Position), then unleash an <strong>Ascension</strong> buff and an
                  opponent <strong>Disruption</strong>!
                </li>
              )}
            </ul>
          </div>

          <div className="rounded-2xl border border-blue-300/15 bg-[#101D42]/60 p-4 space-y-2">
            <h3 className="font-bold text-amber-200">Synergies &amp; Ultra Rarities</h3>
            <ul className="list-disc pl-5 space-y-1 text-xs text-slate-300">
              <li>
                <strong>Series Link:</strong> Placing 2, 3, or 4+ characters from the
                same anime grants +1, +2, or +3 Power each.
              </li>
              <li>
                <strong>Dynamic Duos:</strong> Iconic pairs (e.g., Naruto &amp; Sasuke,
                Hinata &amp; Kageyama) grant +3 (Linked), +4 (Iconic), or +5 (Dynamic).
              </li>
              <li>
                <strong>Ultra Slots:</strong> Placing an Ultra character in their
                signature slot guarantees <strong>99 Power (Grade U)</strong> and immunity
                to Disruptions.
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-blue-200">
              8 Core Positions
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CORE_POSITIONS.map((pos) => (
                <div
                  key={pos}
                  className="rounded-xl border border-blue-300/15 bg-[#071026] px-3 py-2"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
                    <PositionIcon position={pos} className="h-3.5 w-3.5" />
                    <span>{pos}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-300">
                    {CORE_POSITION_DESCRIPTIONS[pos].breakdown}
                  </p>
                </div>
              ))}
            </div>
          </div>
          <div className="pt-1 flex justify-end">
            <Link
              to="/scoring"
              onClick={onClose}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-xs font-extrabold text-amber-200 hover:bg-amber-400/20"
            >
              <Scale className="h-3.5 w-3.5" />
              <span>How Stats &amp; Ratings Work</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
