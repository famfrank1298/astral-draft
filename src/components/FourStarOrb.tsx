import { useId } from "react";

interface FourStarOrbProps {
  size?: number;
  className?: string;
  glow?: boolean;
}

/**
 * Brand emblem: Four-Star Celestial Orb — golden four-star relic enclosed
 * in a sapphire cosmic ring, replacing all heart iconography.
 */
export function FourStarOrb({
  size = 36,
  className = "",
  glow = true,
}: FourStarOrbProps) {
  const uid = useId().replace(/:/g, "");
  const orbGrad = `orb-${uid}`;
  const ringGrad = `ring-${uid}`;
  const starGrad = `star-${uid}`;

  // Four-pointed astral star helper path centered at (cx, cy) with radius r
  const fourPointStar = (cx: number, cy: number, r: number) => {
    const inner = r * 0.34;
    return [
      `M ${cx} ${cy - r}`,
      `L ${cx + inner} ${cy - inner}`,
      `L ${cx + r} ${cy}`,
      `L ${cx + inner} ${cy + inner}`,
      `L ${cx} ${cy + r}`,
      `L ${cx - inner} ${cy + inner}`,
      `L ${cx - r} ${cy}`,
      `L ${cx - inner} ${cy - inner}`,
      "Z",
    ].join(" ");
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`${glow ? "drop-shadow-[0_0_12px_rgba(245,196,81,0.45)]" : ""} ${className}`}
    >
      <defs>
        <radialGradient id={orbGrad} cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#FEF9C3" />
          <stop offset="35%" stopColor="#F5C451" />
          <stop offset="78%" stopColor="#C88412" />
          <stop offset="100%" stopColor="#7C4A03" />
        </radialGradient>
        <linearGradient id={ringGrad} x1="0" y1="0" x2="64" y2="64">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="50%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#F5C451" />
        </linearGradient>
        <linearGradient id={starGrad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0A1229" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
      </defs>

      {/* Outer sapphire-gold celestial orbit ring */}
      <circle
        cx="32"
        cy="32"
        r="29"
        stroke={`url(#${ringGrad})`}
        strokeWidth="2.4"
        opacity="0.9"
      />
      <circle
        cx="32"
        cy="32"
        r="24.5"
        fill="#0A1229"
        stroke="#38BDF8"
        strokeOpacity="0.35"
        strokeWidth="1"
      />

      {/* Luminous Golden Four-Star Sphere */}
      <circle cx="32" cy="32" r="21" fill={`url(#${orbGrad})`} />

      {/* Specular crest reflection */}
      <ellipse
        cx="25"
        cy="21"
        rx="7.5"
        ry="4.2"
        transform="rotate(-24 25 21)"
        fill="#FFFFFF"
        opacity="0.48"
      />

      {/* Classic 4-star constellation rendered as four-pointed astral sparks */}
      <path d={fourPointStar(32, 21.5, 5.2)} fill={`url(#${starGrad})`} />
      <path d={fourPointStar(23.5, 32, 4.7)} fill={`url(#${starGrad})`} />
      <path d={fourPointStar(40.5, 32, 4.7)} fill={`url(#${starGrad})`} />
      <path d={fourPointStar(32, 42.5, 5.2)} fill={`url(#${starGrad})`} />

      {/* Subtle gold inner highlights on each star */}
      <circle cx="32" cy="21.5" r="1.15" fill="#FDE68A" />
      <circle cx="23.5" cy="32" r="1.05" fill="#FDE68A" />
      <circle cx="40.5" cy="32" r="1.05" fill="#FDE68A" />
      <circle cx="32" cy="42.5" r="1.15" fill="#FDE68A" />
    </svg>
  );
}
