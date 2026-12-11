import { useState } from "react";
import { FourStarOrb } from "./FourStarOrb.tsx";

interface CharacterPortraitProps {
  imageUrl?: string;
  name: string;
  anime?: string;
  className?: string;
  imgClassName?: string;
  loading?: "lazy" | "eager";
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function PortraitImage({
  src,
  name,
  anime,
  className,
  imgClassName,
  loading,
}: {
  src: string;
  name: string;
  anime?: string;
  className: string;
  imgClassName: string;
  loading: "lazy" | "eager";
}) {
  const [status, setStatus] = useState<"loading" | "loaded" | "error">(
    src ? "loading" : "error"
  );

  if (!src || status === "error") {
    return (
      <div
        role="img"
        aria-label={`${name} portrait fallback`}
        className={`flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-[#0B1739] via-[#12255B] to-[#071026] p-2 text-center ${className}`}
      >
        <FourStarOrb size={40} glow={false} />
        <span className="font-display text-lg font-extrabold tracking-wider text-amber-200">
          {getInitials(name) || "?"}
        </span>
        {anime && (
          <span className="line-clamp-1 text-[9px] font-semibold uppercase tracking-wider text-blue-200/70">
            {anime}
          </span>
        )}
      </div>
    );
  }

  return (
    <>
      {status === "loading" && (
        <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-[#0F1B3D] via-[#172B63] to-[#0A1229]" />
      )}
      <img
        src={src}
        alt={name}
        draggable={false}
        loading={loading}
        decoding="async"
        onLoad={() => setStatus("loaded")}
        onError={() => setStatus("error")}
        className={`${imgClassName} transition-opacity duration-300 ${
          status === "loaded" ? "opacity-100" : "opacity-0"
        }`}
      />
    </>
  );
}

/**
 * Renders a character portrait with a blue-and-gold Four-Star Celestial Orb
 * fallback whenever the image URL is missing or fails to load.
 */
export function CharacterPortrait({
  imageUrl,
  name,
  anime,
  className = "",
  imgClassName = "h-full w-full object-cover object-top",
  loading = "lazy",
}: CharacterPortraitProps) {
  const trimmed = imageUrl?.trim() ?? "";
  const src = trimmed ? `${import.meta.env.BASE_URL}${trimmed}` : "";

  return (
    <PortraitImage
      key={src || "missing"}
      src={src}
      name={name}
      anime={anime}
      className={className}
      imgClassName={imgClassName}
      loading={loading}
    />
  );
}
