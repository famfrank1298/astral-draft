import fs from "node:fs";
import path from "node:path";

const DATA_PATH = path.resolve("src/data/dataset.json");
const PUBLIC_DIR = path.resolve("public");
const STAT_KEYS = ["leadership", "power", "utility", "speed", "iq", "defense"];
const VALID_POSITIONS = new Set([
  "Captain",
  "Vice Captain",
  "Support",
  "Scout",
  "Strategist",
  "Assassin",
  "Ace",
  "Vanguard",
]);
const VALID_TIERS = new Set(["Linked", "Iconic", "Dynamic"]);

const dataset = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));

const errors = [];
if (!dataset.version || !Array.isArray(dataset.anime) || !Array.isArray(dataset.characters)) {
  errors.push("Invalid top-level dataset structure.");
}

const animeTitles = new Set();
const animeIds = new Set();
for (const a of dataset.anime) {
  if (!a.id || !a.title || !a.category || typeof a.isShonen !== "boolean" || !a.era) {
    errors.push(`Invalid anime entry: ${JSON.stringify(a)}`);
  }
  if (animeTitles.has(a.title)) errors.push(`Duplicate anime title: ${a.title}`);
  if (animeIds.has(a.id)) errors.push(`Duplicate anime id: ${a.id}`);
  animeTitles.add(a.title);
  animeIds.add(a.id);
}

const charIds = new Set();
const countsByAnime = new Map();
for (const c of dataset.characters) {
  if (!c.id || !c.name || !c.anime || !c.imageUrl) {
    errors.push(`Missing fields on character: ${JSON.stringify(c)}`);
  } else if (!fs.existsSync(path.join(PUBLIC_DIR, c.imageUrl))) {
    errors.push(`Missing portrait image for ${c.id}: ${c.imageUrl}`);
  }
  if (charIds.has(c.id)) errors.push(`Duplicate character id: ${c.id}`);
  charIds.add(c.id);

  if (!animeTitles.has(c.anime)) {
    errors.push(`Character ${c.id} references unknown anime: ${c.anime}`);
  }
  countsByAnime.set(c.anime, (countsByAnime.get(c.anime) ?? 0) + 1);

  if (!["original", "expanded"].includes(c.source)) {
    errors.push(`Invalid source on ${c.id}: ${c.source}`);
  }

  for (const k of STAT_KEYS) {
    const val = c.stats?.[k];
    if (typeof val !== "number" || !Number.isInteger(val) || val < 1 || val > 99) {
      errors.push(`Invalid stat ${k}=${val} on ${c.id}`);
    }
  }

  if (c.rarity) {
    if (c.rarity.type !== "Ultra" || !VALID_POSITIONS.has(c.rarity.position)) {
      errors.push(`Invalid rarity on ${c.id}: ${JSON.stringify(c.rarity)}`);
    }
  }
}

// Validate Dynamic Duos & anime counts
for (const c of dataset.characters) {
  for (const d of c.dynamicDuos ?? []) {
    if (!charIds.has(d.partnerId)) {
      errors.push(`Character ${c.id} has dynamicDuo referencing missing partnerId: ${d.partnerId}`);
    }
    if (d.partnerId === c.id) {
      errors.push(`Character ${c.id} has self-referencing dynamicDuo`);
    }
    if (!VALID_TIERS.has(d.tier)) {
      errors.push(`Character ${c.id} has invalid dynamicDuo tier: ${d.tier}`);
    }
  }
}

for (const a of dataset.anime) {
  const actual = countsByAnime.get(a.title) ?? 0;
  if (actual !== a.characterCount) {
    errors.push(`Anime ${a.title} characterCount=${a.characterCount} != actual ${actual}`);
  }
  if (actual < 10) {
    errors.push(`Anime ${a.title} must have at least 10 characters, found ${actual}`);
  }
  if (a.source === "expanded") {
    if (!a.isShonen) errors.push(`Expanded anime ${a.title} must have isShonen=true`);
    if (actual !== 10) errors.push(`Expanded anime ${a.title} must have 10 characters, found ${actual}`);
  }
}

if (errors.length > 0) {
  console.error("Dataset validation failed:\n" + errors.map((e) => " - " + e).join("\n"));
  process.exit(1);
}

console.log(
  `Dataset valid: ${dataset.anime.length} anime, ${dataset.characters.length} characters.`
);
