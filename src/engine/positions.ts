import type {
  CorePosition,
  PowerPosition,
  StatKey,
} from "../types/game.ts";

export const CORE_POSITIONS: readonly CorePosition[] = [
  "Captain",
  "Vice Captain",
  "Support",
  "Scout",
  "Strategist",
  "Assassin",
  "Ace",
  "Vanguard",
] as const;

export const ALL_STAT_KEYS: readonly StatKey[] = [
  "leadership",
  "power",
  "utility",
  "speed",
  "iq",
  "defense",
] as const;

export const CORE_POSITION_WEIGHTS: Record<
  CorePosition,
  Partial<Record<StatKey, number>>
> = {
  Captain: { leadership: 0.8, iq: 0.1, power: 0.1 },
  "Vice Captain": { leadership: 0.6, power: 0.2, iq: 0.15, defense: 0.05 },
  Support: { utility: 0.7, iq: 0.2, defense: 0.1 },
  Scout: { speed: 0.6, iq: 0.3, utility: 0.1 },
  Strategist: { iq: 0.8, leadership: 0.15, utility: 0.05 },
  Assassin: { speed: 0.6, power: 0.35, utility: 0.05 },
  Ace: { power: 0.65, speed: 0.2, defense: 0.1, iq: 0.05 },
  Vanguard: { defense: 0.7, leadership: 0.05, power: 0.25 },
};

export const POWER_POSITION_WEIGHTS: Partial<
  Record<PowerPosition, Partial<Record<StatKey, number>>>
> = {
  Juggernaut: { power: 0.5, defense: 0.5 },
  Guardian: { defense: 0.5, utility: 0.3, leadership: 0.2 },
  "Battle Genius": { iq: 0.45, power: 0.3, speed: 0.2, utility: 0.05 },
};

export interface PowerPositionMeta {
  description: string;
  scoringSummary: string;
  matchupPoints: 1 | 2;
  rows: Array<{ label: string; value: string }>;
  note?: string;
}

export const POWER_POSITION_META: Record<PowerPosition, PowerPositionMeta> = {
  Juggernaut: {
    description: "An unstoppable force built to overpower anything in its path.",
    scoringSummary: "50% Power • 50% Defense",
    matchupPoints: 1,
    rows: [
      { label: "Power", value: "50%" },
      { label: "Defense", value: "50%" },
    ],
  },
  Guardian: {
    description: "A defensive anchor capable of protecting and supporting the team.",
    scoringSummary: "50% Defense • 30% Utility • 20% Leadership",
    matchupPoints: 1,
    rows: [
      { label: "Defense", value: "50%" },
      { label: "Utility", value: "30%" },
      { label: "Leadership", value: "20%" },
    ],
  },
  "Battle Genius": {
    description: "Combines elite combat ability with exceptional tactical intelligence.",
    scoringSummary: "45% IQ • 30% Power • 20% Speed • 5% Utility",
    matchupPoints: 1,
    rows: [
      { label: "IQ", value: "45%" },
      { label: "Power", value: "30%" },
      { label: "Speed", value: "20%" },
      { label: "Utility", value: "5%" },
    ],
  },
  Wildcard: {
    description: "A high-risk position that tests a random mix of three attributes.",
    scoringSummary: "3 random attributes averaged equally",
    matchupPoints: 1,
    rows: [
      { label: "Random Attribute #1", value: "33.3%" },
      { label: "Random Attribute #2", value: "33.3%" },
      { label: "Random Attribute #3", value: "33.3%" },
    ],
    note: "The three attributes are rolled once when committed.",
  },
  Specialist: {
    description: "Rewards characters who are exceptional in a small number of areas.",
    scoringSummary: "55% highest • 45% 2nd highest • +1 per 5-pt gap over 3rd (max +3)",
    matchupPoints: 1,
    rows: [
      { label: "Highest Attribute", value: "55%" },
      { label: "2nd Highest", value: "45%" },
      { label: "Gap Bonus", value: "+1 per 5-pt gap (cap +3)" },
    ],
  },
  Prodigy: {
    description: "Rewards exceptionally well-rounded characters.",
    scoringSummary: "60% All-Stat Avg • 40% Weakest Stat • Win = 2 pts",
    matchupPoints: 2,
    rows: [
      { label: "All-Stat Average", value: "60%" },
      { label: "Weakest Attribute", value: "40%" },
    ],
  },
  Apex: {
    description: "Only characters with virtually no weaknesses can dominate this role.",
    scoringSummary: "45% Weakest • 35% 2nd Weakest • 20% 3rd Weakest • Win = 2 pts",
    matchupPoints: 2,
    rows: [
      { label: "Weakest Attribute", value: "45%" },
      { label: "2nd Weakest", value: "35%" },
      { label: "3rd Weakest", value: "20%" },
    ],
  },
  "One Man Army": {
    description: "Designed for characters capable of doing everything themselves.",
    scoringSummary: "6-stat avg + 85+/90+ bonuses • Win = 2 pts",
    matchupPoints: 2,
    rows: [
      { label: "Base Score", value: "Average of all 6 stats" },
      { label: "85–89 Stat", value: "+1 Power each" },
      { label: "90+ Stat", value: "+2 Power each" },
    ],
  },
  Decoy: {
    description: "Turns an opponent's Power Position strength against them.",
    scoringSummary: "Max(Speed, Utility) • Siphons 1–3 from opposing Power Position",
    matchupPoints: 1,
    rows: [
      { label: "Base Score", value: "Higher of Speed or Utility" },
      { label: "Opponent 85–89", value: "Siphon +1 Power" },
      { label: "Opponent 90–94", value: "Siphon +2 Power" },
      { label: "Opponent 95–99", value: "Siphon +3 Power" },
    ],
  },
};

export const ALL_POWER_POSITIONS: readonly PowerPosition[] = Object.keys(
  POWER_POSITION_META
) as PowerPosition[];

export const CORE_POSITION_DESCRIPTIONS: Record<
  CorePosition,
  { roleSummary: string; breakdown: string }
> = {
  Captain: {
    roleSummary: "Commands the squad and rallies morale.",
    breakdown: "80% Leadership • 10% IQ • 10% Power",
  },
  "Vice Captain": {
    roleSummary: "Second-in-command bridging leadership and combat.",
    breakdown: "60% Leadership • 20% Power • 15% IQ • 5% Defense",
  },
  Support: {
    roleSummary: "Sustains, shields, and empowers teammates.",
    breakdown: "70% Utility • 20% IQ • 10% Defense",
  },
  Scout: {
    roleSummary: "Outpaces foes and gathers battlefield intel.",
    breakdown: "60% Speed • 30% IQ • 10% Utility",
  },
  Strategist: {
    roleSummary: "Outthinks opponents and directs battle plans.",
    breakdown: "80% IQ • 15% Leadership • 5% Utility",
  },
  Assassin: {
    roleSummary: "Strikes decisively with lethal speed.",
    breakdown: "60% Speed • 35% Power • 5% Utility",
  },
  Ace: {
    roleSummary: "Primary offensive carry who breaks deadlocks.",
    breakdown: "65% Power • 20% Speed • 10% Defense • 5% IQ",
  },
  Vanguard: {
    roleSummary: "Holds the frontline against overwhelming force.",
    breakdown: "70% Defense • 25% Power • 5% Leadership",
  },
};
