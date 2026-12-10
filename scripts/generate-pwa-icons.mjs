import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const PUBLIC_DIR = path.resolve("public");
const ICONS_DIR = path.join(PUBLIC_DIR, "icons");
fs.mkdirSync(ICONS_DIR, { recursive: true });

const fourPointStar = (cx, cy, r) => {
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

function buildOrbSvg(size, { maskable = false } = {}) {
  const pad = maskable ? size * 0.14 : 0;
  const vb = 64;
  const bg = maskable
    ? `<rect width="${size}" height="${size}" fill="#050914"/>`
    : `<rect width="${size}" height="${size}" rx="${Math.round(size * 0.22)}" fill="#050914"/>`;

  const innerSize = size - pad * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    ${bg}
    <svg x="${pad}" y="${pad}" width="${innerSize}" height="${innerSize}" viewBox="0 0 ${vb} ${vb}">
      <defs>
        <radialGradient id="orbGrad" cx="35%" cy="28%" r="72%">
          <stop offset="0%" stop-color="#FEF9C3"/>
          <stop offset="35%" stop-color="#F5C451"/>
          <stop offset="78%" stop-color="#C88412"/>
          <stop offset="100%" stop-color="#7C4A03"/>
        </radialGradient>
        <linearGradient id="ringGrad" x1="0" y1="0" x2="64" y2="64">
          <stop offset="0%" stop-color="#60A5FA"/>
          <stop offset="50%" stop-color="#1D4ED8"/>
          <stop offset="100%" stop-color="#F5C451"/>
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="28" stroke="url(#ringGrad)" stroke-width="2.5" fill="#0A1229"/>
      <circle cx="32" cy="32" r="21" fill="url(#orbGrad)"/>
      <ellipse cx="25" cy="21" rx="7.5" ry="4.2" transform="rotate(-24 25 21)" fill="#FFFFFF" opacity="0.48"/>
      <path d="${fourPointStar(32, 21.5, 5.2)}" fill="#0A1229"/>
      <path d="${fourPointStar(23.5, 32, 4.7)}" fill="#0A1229"/>
      <path d="${fourPointStar(40.5, 32, 4.7)}" fill="#0A1229"/>
      <path d="${fourPointStar(32, 42.5, 5.2)}" fill="#0A1229"/>
      <circle cx="32" cy="21.5" r="1.2" fill="#FDE68A"/>
      <circle cx="23.5" cy="32" r="1.1" fill="#FDE68A"/>
      <circle cx="40.5" cy="32" r="1.1" fill="#FDE68A"/>
      <circle cx="32" cy="42.5" r="1.2" fill="#FDE68A"/>
    </svg>
  </svg>`;
}

// 1. SVG favicon
const faviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <radialGradient id="orbGrad" cx="35%" cy="28%" r="72%">
      <stop offset="0%" stop-color="#FEF9C3"/>
      <stop offset="35%" stop-color="#F5C451"/>
      <stop offset="78%" stop-color="#C88412"/>
      <stop offset="100%" stop-color="#7C4A03"/>
    </radialGradient>
    <linearGradient id="ringGrad" x1="0" y1="0" x2="64" y2="64">
      <stop offset="0%" stop-color="#60A5FA"/>
      <stop offset="50%" stop-color="#1D4ED8"/>
      <stop offset="100%" stop-color="#F5C451"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="16" fill="#050914"/>
  <circle cx="32" cy="32" r="27" stroke="url(#ringGrad)" stroke-width="2.4" fill="#0A1229"/>
  <circle cx="32" cy="32" r="20.5" fill="url(#orbGrad)"/>
  <ellipse cx="25" cy="21" rx="7" ry="4" transform="rotate(-24 25 21)" fill="#FFFFFF" opacity="0.48"/>
  <path d="${fourPointStar(32, 21.5, 5)}" fill="#0A1229"/>
  <path d="${fourPointStar(23.5, 32, 4.5)}" fill="#0A1229"/>
  <path d="${fourPointStar(40.5, 32, 4.5)}" fill="#0A1229"/>
  <path d="${fourPointStar(32, 42.5, 5)}" fill="#0A1229"/>
  <circle cx="32" cy="21.5" r="1.15" fill="#FDE68A"/>
  <circle cx="23.5" cy="32" r="1.05" fill="#FDE68A"/>
  <circle cx="40.5" cy="32" r="1.05" fill="#FDE68A"/>
  <circle cx="32" cy="42.5" r="1.15" fill="#FDE68A"/>
</svg>`;
fs.writeFileSync(path.join(PUBLIC_DIR, "favicon.svg"), faviconSvg);

// 2. PNG app icons
await sharp(Buffer.from(buildOrbSvg(192))).png().toFile(path.join(ICONS_DIR, "icon-192.png"));
await sharp(Buffer.from(buildOrbSvg(512))).png().toFile(path.join(ICONS_DIR, "icon-512.png"));
await sharp(Buffer.from(buildOrbSvg(512, { maskable: true })))
  .png()
  .toFile(path.join(ICONS_DIR, "icon-maskable-512.png"));
await sharp(Buffer.from(buildOrbSvg(180)))
  .png()
  .toFile(path.join(ICONS_DIR, "apple-touch-icon.png"));

console.log("Generated favicon.svg and PWA PNG icons.");
