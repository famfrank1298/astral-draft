import { Link } from "react-router-dom";
import {
  ArrowRight,
  Brain,
  Crown,
  Flame,
  Globe2,
  MessageSquarePlus,
  Scale,
  Shield,
  Sparkles,
  Users,
  Wrench,
  Zap,
} from "lucide-react";
import { playClickSfx } from "../utils/sfx.ts";

const ATTRIBUTE_PILLARS = [
  {
    name: "Leadership",
    icon: Crown,
    summary:
      "Command presence, ability to rally allies, inspire loyalty, and lead a crew, squad, or nation under pressure.",
    examples: "Captains, kings, commanders, and moral anchors of their series.",
  },
  {
    name: "Power",
    icon: Flame,
    summary:
      "Raw offensive potency, destructive ceiling, signature attacks, and finishing force within their world.",
    examples: "Heavy hitters, frontline Aces, and decisive combat threats.",
  },
  {
    name: "Utility",
    icon: Wrench,
    summary:
      "Breadth of non-brute tools: healing, support techniques, versatility, special gadgets, curses, or tactical flexibility.",
    examples: "Medics, alchemists, tech specialists, and multi-tool fighters.",
  },
  {
    name: "Speed",
    icon: Zap,
    summary:
      "Movement pace, reaction timing, stealth reflexes, and ability to strike first or cover ground rapidly.",
    examples: "Assassins, Scouts, speedsters, and razor-sharp duelists.",
  },
  {
    name: "IQ",
    icon: Brain,
    summary:
      "Battle IQ, foresight, deduction, analytical judgment, and ability to out-think rivals before a punch is thrown.",
    examples: "Masterminds, detectives, tacticians, and playmakers.",
  },
  {
    name: "Defense",
    icon: Shield,
    summary:
      "Durability, endurance, guard techniques, willpower to absorb punishment, and ability to hold the line.",
    examples: "Vanguards, tanks, shields, and unbreakable frontline walls.",
  },
];

const PRINCIPLES = [
  {
    icon: Globe2,
    title: "In-Universe Scaling + Cross-Anime Balance",
    body: "Each character is judged by how dominant they are within their own story while staying fair across genres. A brilliant detective or sports playmaker will not match a cosmic warrior in raw Power or Defense, yet they can stand near the top in IQ, Leadership, or Utility so every series brings real strategic value to a draft.",
  },
  {
    icon: Scale,
    title: "Peak Strength Relative to the General Cast",
    body: "Grades weigh both where a character ranks inside their own universe and how their toolkit holds up on a broader cross-anime scale. Side characters, rookies, and grounded humans keep realistic room below legends, while iconic peaks reflect true ceiling rather than flat inflation.",
  },
  {
    icon: Sparkles,
    title: "Role-Focused Strengths & Intentional Flaws",
    body: "Great cards have identity rather than maxed stats across the board. A glass-cannon assassin might carry elite Speed and Power with modest Defense, while a genius strategist wins with IQ and Utility rather than fists. Drafting is about finding the role where a character’s peaks shine.",
  },
  {
    icon: Users,
    title: "Position Fit, Chemistry & Hidden Upside",
    body: "Match scores look at how well a character’s strengths fit the position you chose—plus how your squad connects together. Pairing iconic rivals or allies creates Dynamic Duos, drafting multiple heroes from the same series triggers Series Links, and placing certain legends in their signature roles unlocks hidden Ultra upside.",
  },
];

export function ScoringPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12 space-y-10">
      {/* Hero Header */}
      <section className="relative overflow-hidden rounded-3xl border border-amber-400/30 bg-gradient-to-br from-[#0D193D] via-[#0A1229] to-[#060C1E] p-6 sm:p-10 shadow-2xl">
        <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-amber-400/12 blur-3xl" />
        <div className="relative z-10 max-w-3xl space-y-3">
          <p className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.22em] text-amber-200">
            <Scale className="h-3.5 w-3.5" />
            Rating Philosophy
          </p>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-white">
            How Characters Are Rated &amp; Scored
          </h1>
          <p className="text-sm sm:text-base leading-relaxed text-slate-300">
            Animaestro compares icons from completely different genres—from planetary
            battle shonen and dark fantasy to psychological thrillers and sports
            dramas. Here is the overall logic behind how every character earns their
            profile and how your draft decisions turn those traits into a winning lineup.
          </p>
        </div>
      </section>

      {/* Core Rating Philosophy */}
      <section className="space-y-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.22em] text-sky-300">
            The Big Picture
          </p>
          <h2 className="font-display mt-1 text-xl sm:text-2xl font-extrabold text-white">
            Balancing Diverse Anime Worlds
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {PRINCIPLES.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.title}
                className="rounded-2xl border border-blue-300/15 bg-[#0A1229]/85 p-5 space-y-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-400/10 text-amber-300">
                    <Icon className="h-4.5 w-4.5" />
                  </span>
                  <h3 className="font-display text-base font-bold text-amber-200">
                    {item.title}
                  </h3>
                </div>
                <p className="text-xs sm:text-sm leading-relaxed text-slate-300">
                  {item.body}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      {/* Six Core Metrics */}
      <section className="space-y-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.22em] text-amber-300">
            The Six Metrics
          </p>
          <h2 className="font-display mt-1 text-xl sm:text-2xl font-extrabold text-white">
            What Each Attribute Represents
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-300">
            Every character is evaluated across six distinct dimensions so smart
            teambuilding rewards more than just who hits the hardest.
          </p>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {ATTRIBUTE_PILLARS.map((attr) => {
            const Icon = attr.icon;
            return (
              <div
                key={attr.name}
                className="rounded-2xl border border-blue-300/15 bg-[#071026]/90 p-4 space-y-2"
              >
                <div className="flex items-center gap-2 text-amber-200">
                  <Icon className="h-4 w-4 shrink-0 text-amber-300" />
                  <h3 className="font-display text-sm font-extrabold">{attr.name}</h3>
                </div>
                <p className="text-xs leading-relaxed text-slate-300">
                  {attr.summary}
                </p>
                <p className="text-[11px] font-medium text-sky-300/90">
                  Best suited for: {attr.examples}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Plays Out in a Match */}
      <section className="rounded-3xl border border-blue-300/20 bg-[#0A1229]/90 p-6 sm:p-8 space-y-4">
        <h2 className="font-display text-lg sm:text-2xl font-extrabold text-amber-200">
          How Choices Turn Into Squad Power
        </h2>
        <div className="grid gap-4 sm:grid-cols-3 text-xs sm:text-sm text-slate-300">
          <div className="rounded-2xl border border-blue-300/15 bg-[#071026]/80 p-4 space-y-1.5">
            <h3 className="font-bold text-white">1. Fit the Right Role</h3>
            <p className="leading-relaxed">
              Every position prioritizes the traits that matter most for that job—
              Commanders need Leadership, Scouts rely on Speed and IQ, and Vanguards
              lean on Defense and Power.
            </p>
          </div>
          <div className="rounded-2xl border border-blue-300/15 bg-[#071026]/80 p-4 space-y-1.5">
            <h3 className="font-bold text-white">2. Draft Team Chemistry</h3>
            <p className="leading-relaxed">
              Characters from the same show boost each other through Series Links,
              and legendary partners or rivals trigger extra Dynamic Duo bonuses when
              drafted together.
            </p>
          </div>
          <div className="rounded-2xl border border-blue-300/15 bg-[#071026]/80 p-4 space-y-1.5">
            <h3 className="font-bold text-white">3. Trust Your Instincts</h3>
            <p className="leading-relaxed">
              Hidden signature fits reward reading a character accurately without
              handing away the answer—plus 1v1 Arena Power Positions add high-stakes
              tactical matchups.
            </p>
          </div>
        </div>
      </section>

      {/* Footer CTA / Feedback */}
      <section className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-5">
        <div className="space-y-1">
          <h2 className="font-display text-base font-extrabold text-amber-200 flex items-center gap-2">
            <MessageSquarePlus className="h-4 w-4" />
            Disagree with a Character Rating?
          </h2>
          <p className="text-xs text-slate-200">
            Use the <strong>Feedback</strong> button in the header anytime to suggest
            stat adjustments or better signature roles.
          </p>
        </div>
        <Link
          to="/select/solo"
          onClick={() => playClickSfx()}
          className="gold-cta inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs sm:text-sm font-extrabold transition"
        >
          <span>Jump Into a Draft</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </section>
    </div>
  );
}
