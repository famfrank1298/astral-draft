import {
  Brain,
  Crosshair,
  Crown,
  Eye,
  Flame,
  Shield,
  Sparkles,
  Swords,
  Zap,
} from "lucide-react";
import type { DraftPosition } from "../types/game.ts";

export function PositionIcon({
  position,
  className = "h-4 w-4",
}: {
  position: DraftPosition;
  className?: string;
}) {
  switch (position) {
    case "Captain":
      return <Crown className={className} aria-hidden="true" />;
    case "Vice Captain":
      return <Swords className={className} aria-hidden="true" />;
    case "Support":
      return <Sparkles className={className} aria-hidden="true" />;
    case "Scout":
      return <Eye className={className} aria-hidden="true" />;
    case "Strategist":
      return <Brain className={className} aria-hidden="true" />;
    case "Assassin":
      return <Crosshair className={className} aria-hidden="true" />;
    case "Ace":
      return <Flame className={className} aria-hidden="true" />;
    case "Vanguard":
      return <Shield className={className} aria-hidden="true" />;
    default:
      return <Zap className={className} aria-hidden="true" />;
  }
}
