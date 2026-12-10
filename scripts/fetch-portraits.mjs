import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const DATASET_PATH = path.resolve("src/data/dataset.json");
const OUT_DIR = path.resolve("public/characters");
const UA = "AnimaestroPortraitBuilder/1.0 (https://github.com/famfrank1298/astral-draft)";

fs.mkdirSync(OUT_DIR, { recursive: true });

const dataset = JSON.parse(fs.readFileSync(DATASET_PATH, "utf8"));
const force = process.argv.includes("--force");

const WIKI_MAP = {
  "Naruto": "naruto",
  "One Piece": "onepiece",
  "Bleach": "bleach",
  "Dragon Ball": "dragonball",
  "Attack on Titan": "attackontitan",
  "Demon Slayer": "kimetsu-no-yaiba",
  "Jujutsu Kaisen": "jujutsu-kaisen",
  "My Hero Academia": "bokunoheroacademia",
  "Hunter x Hunter": "hunterxhunter",
  "Black Clover": "blackclover",
  "Fairy Tail": "fairytail",
  "Chainsaw Man": "chainsaw-man",
  "Solo Leveling": "solo-leveling",
  "Fire Force": "fire-force",
  "Seven Deadly Sins": "nanatsu-no-taizai",
  "One Punch Man": "onepunchman",
  "Mob Psycho 100": "mob-psycho-100",
  "Yu Yu Hakusho": "yuyuhakusho",
  "Tokyo Ghoul": "tokyoghoul",
  "Gurren Lagann": "gurrenlagann",
  "Haikyu!!": "haikyuu",
  "Kuroko's Basketball": "kurokonobasuke",
  "Hajime no Ippo": "ippo",
  "Eyeshield 21": "eyeshield21",
  "Rurouni Kenshin": "kenshin",
  "Inuyasha": "inuyasha",
  "Saint Seiya": "saintseiya",
  "Fist of the North Star": "hokuto",
  "Shaman King": "shamanking",
  "D.Gray-man": "dgrayman",
  "Katekyo Hitman Reborn!": "reborn",
  "Magi: The Labyrinth of Magic": "magi",
  "World Trigger": "worldtrigger",
  "Toriko": "toriko",
  "Seraph of the End": "owarinoseraph",
  "Claymore": "claymore",
  "Zatch Bell!": "zatchbell",
  "Mashle: Magic and Muscles": "mashle",
  "Undead Unluck": "undead-unluck",
  "Sakamoto Days": "sakamoto-days",
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const norm = (s) =>
  s
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/[^a-z0-9]/g, "");

function nameMatches(targetName, candidateNames) {
  const t = norm(targetName);
  const tTokens = targetName
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .split(/\s+/)
    .filter((w) => w.length > 2);

  for (const cand of candidateNames) {
    if (!cand) continue;
    const c = norm(cand);
    if (c === t || c.includes(t) || t.includes(c)) return true;
    // Reverse order "Last First" vs "First Last"
    const parts = cand.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
    if (tTokens.length >= 2 && parts.length >= 2) {
      const overlap = tTokens.filter((w) => parts.includes(w));
      if (overlap.length >= 2) return true;
    }
  }
  return false;
}

async function fetchJson(url, opts = {}, retries = 3) {
  for (let i = 0; i < retries; i++) {
    const res = await fetch(url, {
      ...opts,
      headers: { "User-Agent": UA, ...(opts.headers ?? {}) },
    });
    if (res.status === 429 || res.status >= 500) {
      const wait = 1200 * (i + 1);
      await sleep(wait);
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  }
  throw new Error(`Retries exhausted for ${url}`);
}

async function searchFandomImage(wiki, query) {
  try {
    const searchUrl = `https://${wiki}.fandom.com/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query
    )}&srnamespace=6&srlimit=6&format=json`;
    const data = await fetchJson(searchUrl);
    const titles = (data.query?.search ?? []).map((s) => s.title);
    if (!titles.length) return null;

    const infoUrl = `https://${wiki}.fandom.com/api.php?action=query&titles=${encodeURIComponent(
      titles.join("|")
    )}&prop=imageinfo&iiprop=url|size|mime&format=json`;
    const info = await fetchJson(infoUrl);
    const pages = Object.values(info.query?.pages ?? {});
    const valid = pages
      .map((p) => ({
        title: p.title ?? "",
        url: p.imageinfo?.[0]?.url,
        w: p.imageinfo?.[0]?.width ?? 0,
        h: p.imageinfo?.[0]?.height ?? 0,
        mime: p.imageinfo?.[0]?.mime ?? "",
      }))
      .filter(
        (x) =>
          x.url &&
          x.w >= 260 &&
          x.h >= 260 &&
          ["image/png", "image/jpeg", "image/webp"].includes(x.mime) &&
          !/logo|icon|symbol|badge|chapter|volume|cover|manga/i.test(x.title)
      );
    if (!valid.length) return null;
    // Prefer portrait-ish or square images first, else highest resolution
    valid.sort((a, b) => {
      const aRatio = Math.abs(a.w / a.h - 0.75);
      const bRatio = Math.abs(b.w / b.h - 0.75);
      return aRatio - bRatio;
    });
    return valid[0].url;
  } catch {
    return null;
  }
}

async function queryAniListAnime(title) {
  const query = `
    query ($search: String) {
      Media(search: $search, type: ANIME) {
        title { english romaji }
        characters(sort: FAVOURITES_DESC, perPage: 25) {
          nodes {
            name { full alternative }
            image { large }
          }
        }
      }
    }
  `;
  const res = await fetchJson("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables: { search: title } }),
  });
  return res.data?.Media?.characters?.nodes ?? [];
}

async function queryAniListCharacter(name) {
  const query = `
    query ($search: String) {
      Character(search: $search) {
        name { full alternative }
        image { large }
      }
    }
  `;
  try {
    const res = await fetchJson("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables: { search: name } }),
    });
    return res.data?.Character ?? null;
  } catch {
    return null;
  }
}

async function queryJikanCharacter(name) {
  try {
    const res = await fetchJson(
      `https://api.jikan.moe/v4/characters?q=${encodeURIComponent(name)}&limit=3`
    );
    const hit = res.data?.[0];
    return hit?.images?.webp?.image_url ?? hit?.images?.jpg?.image_url ?? null;
  } catch {
    return null;
  }
}

async function saveUniformWebp(imageUrl, outPath) {
  const res = await fetch(imageUrl, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`Download failed ${res.status} for ${imageUrl}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await sharp(buf)
    .resize(360, 480, { fit: "cover", position: "attention" })
    .webp({ quality: 80 })
    .toFile(outPath);
}

async function createFallbackMonogram(char, outPath) {
  const initials = char.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="480" viewBox="0 0 360 480">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0B1739"/>
        <stop offset="100%" stop-color="#1E3A8A"/>
      </linearGradient>
    </defs>
    <rect width="360" height="480" fill="url(#bg)"/>
    <circle cx="180" cy="210" r="96" fill="none" stroke="#F5C451" stroke-width="4" opacity="0.7"/>
    <text x="180" y="228" text-anchor="middle" font-family="sans-serif" font-size="72" font-weight="800" fill="#FDE68A">${initials}</text>
  </svg>`;
  await sharp(Buffer.from(svg)).webp({ quality: 85 }).toFile(outPath);
}

// Group characters by anime
const byAnime = new Map();
for (const c of dataset.characters) {
  if (!byAnime.has(c.anime)) byAnime.set(c.anime, []);
  byAnime.get(c.anime).push(c);
}

let stats = { skipped: 0, fandom: 0, anilistBatch: 0, anilistSingle: 0, jikan: 0, fallback: 0 };

// Build AniList pool per anime first (only if any character in that anime needs fetching)
const animeNodesCache = new Map();

for (const [animeTitle, chars] of byAnime.entries()) {
  const needsAny = chars.some((c) => force || !fs.existsSync(path.join(OUT_DIR, `${c.id}.webp`)));
  if (!needsAny) {
    stats.skipped += chars.length;
    continue;
  }

  try {
    const nodes = await queryAniListAnime(animeTitle);
    animeNodesCache.set(animeTitle, nodes);
    await sleep(680); // Stay well within AniList 90 req/min rate limit
  } catch (e) {
    console.warn(`AniList batch failed for ${animeTitle}: ${e.message}`);
    animeNodesCache.set(animeTitle, []);
  }

  for (const c of chars) {
    const outPath = path.join(OUT_DIR, `${c.id}.webp`);
    if (!force && fs.existsSync(outPath)) {
      stats.skipped += 1;
      continue;
    }

    let url = null;
    let sourceTag = "";

    // 1. Prefer Fandom transformation image when portraitHint exists
    if (c.portraitHint && WIKI_MAP[c.anime]) {
      const cleanName = c.name.replace(/\(.*?\)/g, "").trim();
      const firstHint = c.portraitHint.split(" OR ")[0].trim();
      url = await searchFandomImage(WIKI_MAP[c.anime], `${cleanName} ${firstHint}`);
      if (url) sourceTag = "fandom";
      await sleep(150);
    }

    // 2. Match in AniList anime character nodes
    if (!url) {
      const nodes = animeNodesCache.get(animeTitle) ?? [];
      const match = nodes.find((n) =>
        nameMatches(c.name, [n.name?.full, ...(n.name?.alternative ?? [])])
      );
      if (match?.image?.large && !match.image.large.includes("default.jpg")) {
        url = match.image.large;
        sourceTag = "anilistBatch";
      }
    }

    // 3. Single AniList Character query fallback
    if (!url) {
      const cleanQuery = c.name.replace(/\(.*?\)/g, "").trim();
      const single = await queryAniListCharacter(cleanQuery);
      await sleep(680);
      if (single?.image?.large && !single.image.large.includes("default.jpg")) {
        url = single.image.large;
        sourceTag = "anilistSingle";
      }
    }

    // 4. Jikan fallback
    if (!url) {
      const cleanQuery = c.name.replace(/\(.*?\)/g, "").trim();
      url = await queryJikanCharacter(cleanQuery);
      await sleep(450);
      if (url) sourceTag = "jikan";
    }

    // Download & resize to uniform 360x480 WebP
    if (url) {
      try {
        await saveUniformWebp(url, outPath);
        stats[sourceTag] += 1;
        continue;
      } catch (err) {
        console.warn(`Image process failed for ${c.id} (${url}): ${err.message}`);
      }
    }

    await createFallbackMonogram(c, outPath);
    stats.fallback += 1;
    console.warn(`Fallback monogram used for ${c.id} (${c.name} - ${c.anime})`);
  }

  console.log(`Processed ${animeTitle} ->`, stats);
}

console.log("Portrait pipeline complete:", stats);
