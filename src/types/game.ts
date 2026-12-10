export type StatKey =
  | "leadership"
  | "power"
  | "utility"
  | "speed"
  | "iq"
  | "defense";

export type CorePosition =
  | "Captain"
  | "Vice Captain"
  | "Support"
  | "Scout"
  | "Strategist"
  | "Assassin"
  | "Ace"
  | "Vanguard";

export type PowerPosition =
  | "Juggernaut"
  | "Guardian"
  | "Battle Genius"
  | "Wildcard"
  | "Specialist"
  | "Prodigy"
  | "Apex"
  | "One Man Army"
  | "Decoy";

export type DraftPosition = CorePosition | PowerPosition;

export type PickGrade =
  | "U"
  | "S+"
  | "S"
  | "A+"
  | "A"
  | "B+"
  | "B"
  | "C"
  | "D"
  | "F";

export type TeamGrade = "Legendary" | "S" | "A" | "B" | "C" | "D";

export type DynamicDuoTier = "Linked" | "Iconic" | "Dynamic";

export type AnimeCategory =
  | "Battle Shonen"
  | "Dark Shonen"
  | "Sports Shonen"
  | "Supernatural Shonen"
  | "Classic Shonen"
  | "New-Gen Shonen"
  | "Isekai & Fantasy"
  | "Seinen & Sci-Fi"
  | "Comedy & Slice of Life";

export type AnimeEra =
  | "Classic (Pre-2000)"
  | "Golden Era (2000–2014)"
  | "Modern (2015+)";

export interface AnimeSeries {
  id: string;
  title: string;
  category: AnimeCategory;
  isShonen: boolean;
  era: AnimeEra;
  source: "original" | "expanded";
  characterCount: number;
}

export interface CharacterStats {
  leadership: number;
  power: number;
  utility: number;
  speed: number;
  iq: number;
  defense: number;
}

export interface DynamicDuoLink {
  partnerId: string;
  tier: DynamicDuoTier;
}

export interface Character {
  id: string;
  name: string;
  anime: string;
  imageUrl: string;
  source: "original" | "expanded";
  stats: CharacterStats;
  rarity?: {
    type: "Ultra";
    position: CorePosition;
  };
  dynamicDuos?: DynamicDuoLink[];
  /** Optional hint for portrait curation (preferred transformation vs base form) */
  portraitHint?: string;
}

export interface DatasetFile {
  version: string;
  anime: AnimeSeries[];
  characters: Character[];
}

export interface DraftPick {
  character: Character;
  position: DraftPosition;
  basePower: number;
  power: number;
  grade: PickGrade;
  hasSynergy: boolean;
  seriesLinkBonus: number;
  hasDynamicDuo: boolean;
  dynamicDuoBonus: number;
  dynamicDuoTier: DynamicDuoTier | null;
  dynamicDuoPartnerId: string | null;
  ascensionBonus: number;
  disruptionPenalty: number;
  wildcardStats?: StatKey[];
}

export type AscensionId =
  | "Comeback Story"
  | "Perfect Chemistry"
  | "Elite Core"
  | "Second Wind"
  | "Power Surge"
  | "Master Tactician"
  | "Balanced Formation"
  | "Underdogs"
  | "Momentum"
  | "Star Player"
  | "Chain Reaction"
  | "Command Structure"
  | "Unstoppable Force"
  | "Utility Network"
  | "Last Stand"
  | "Dynamic Duo"
  | "Perfect Fit"
  | "Power Through Numbers"
  | "Anime Alliance"
  | "Anchor Point"
  | "Strike Team"
  | "Wide Formation"
  | "One for All"
  | "All for One";

export type DisruptionId =
  | "Sabotage"
  | "Pressure Point"
  | "Disrupt Formation"
  | "Break the Line"
  | "Cut the Supply"
  | "Target Lock"
  | "Anti-Synergy"
  | "Crush Momentum"
  | "Expose Weakness"
  | "Level the Field"
  | "Isolation"
  | "Decapitation Strike"
  | "Disarm"
  | "Fortress Breaker";

export interface SoloDraftResult {
  picks: DraftPick[];
  totalPower: number;
  averagePower: number;
  grade: TeamGrade;
  isNewHighScore: boolean;
  selectedAnimeIds: string[];
  completedAt: string;
}
