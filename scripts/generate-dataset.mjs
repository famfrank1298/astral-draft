import fs from "node:fs";
import path from "node:path";

const ORIGINAL_PATH = "/tmp/animaid_inspect/original_dataset.json";
const OUT_PATH = path.resolve("src/data/dataset.json");

const originalRaw = JSON.parse(fs.readFileSync(ORIGINAL_PATH, "utf8"));

const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/['’!.:]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const ORIGINAL_ANIME_META = {
  "Akame ga Kill!": { category: "Dark Shonen", isShonen: true, era: "Golden Era (2000–2014)" },
  "Assassination Classroom": { category: "Battle Shonen", isShonen: true, era: "Modern (2015+)" },
  "Attack on Titan": { category: "Dark Shonen", isShonen: true, era: "Golden Era (2000–2014)" },
  "Baki": { category: "Battle Shonen", isShonen: true, era: "Classic (Pre-2000)" },
  "Berserk": { category: "Seinen & Sci-Fi", isShonen: false, era: "Classic (Pre-2000)" },
  "Black Clover": { category: "Battle Shonen", isShonen: true, era: "Modern (2015+)" },
  "Bleach": { category: "Battle Shonen", isShonen: true, era: "Golden Era (2000–2014)" },
  "Blue Exorcist": { category: "Supernatural Shonen", isShonen: true, era: "Golden Era (2000–2014)" },
  "Blue Lock": { category: "Sports Shonen", isShonen: true, era: "Modern (2015+)" },
  "Chainsaw Man": { category: "Dark Shonen", isShonen: true, era: "Modern (2015+)" },
  "Classroom of the Elite": { category: "Seinen & Sci-Fi", isShonen: false, era: "Modern (2015+)" },
  "Code Geass": { category: "Seinen & Sci-Fi", isShonen: false, era: "Golden Era (2000–2014)" },
  "Cowboy Bebop": { category: "Seinen & Sci-Fi", isShonen: false, era: "Classic (Pre-2000)" },
  "Cyberpunk: Edgerunners": { category: "Seinen & Sci-Fi", isShonen: false, era: "Modern (2015+)" },
  "Dandadan": { category: "New-Gen Shonen", isShonen: true, era: "Modern (2015+)" },
  "Death Note": { category: "Dark Shonen", isShonen: true, era: "Golden Era (2000–2014)" },
  "Demon Slayer": { category: "Battle Shonen", isShonen: true, era: "Modern (2015+)" },
  "Dr. Stone": { category: "New-Gen Shonen", isShonen: true, era: "Modern (2015+)" },
  "Dragon Ball": { category: "Classic Shonen", isShonen: true, era: "Classic (Pre-2000)" },
  "Fairy Tail": { category: "Battle Shonen", isShonen: true, era: "Golden Era (2000–2014)" },
  "Fate": { category: "Isekai & Fantasy", isShonen: false, era: "Golden Era (2000–2014)" },
  "Fire Force": { category: "Battle Shonen", isShonen: true, era: "Modern (2015+)" },
  "Frieren: Beyond Journey's End": { category: "Isekai & Fantasy", isShonen: true, era: "Modern (2015+)" },
  "Fullmetal Alchemist: Brotherhood": { category: "Classic Shonen", isShonen: true, era: "Golden Era (2000–2014)" },
  "Gachiakuta": { category: "New-Gen Shonen", isShonen: true, era: "Modern (2015+)" },
  "Gintama": { category: "Comedy & Slice of Life", isShonen: true, era: "Golden Era (2000–2014)" },
  "Gurren Lagann": { category: "Seinen & Sci-Fi", isShonen: false, era: "Golden Era (2000–2014)" },
  "Hell's Paradise": { category: "Dark Shonen", isShonen: true, era: "Modern (2015+)" },
  "High School DxD": { category: "Isekai & Fantasy", isShonen: false, era: "Golden Era (2000–2014)" },
  "Hunter x Hunter": { category: "Classic Shonen", isShonen: true, era: "Classic (Pre-2000)" },
  "JoJo's Bizarre Adventure": { category: "Classic Shonen", isShonen: true, era: "Classic (Pre-2000)" },
  "Jujutsu Kaisen": { category: "Dark Shonen", isShonen: true, era: "Modern (2015+)" },
  "Kaiju No. 8": { category: "New-Gen Shonen", isShonen: true, era: "Modern (2015+)" },
  "Kingdom": { category: "Seinen & Sci-Fi", isShonen: false, era: "Golden Era (2000–2014)" },
  "Mob Psycho 100": { category: "Supernatural Shonen", isShonen: true, era: "Modern (2015+)" },
  "Monster": { category: "Seinen & Sci-Fi", isShonen: false, era: "Golden Era (2000–2014)" },
  "Mushoku Tensei": { category: "Isekai & Fantasy", isShonen: false, era: "Modern (2015+)" },
  "My Hero Academia": { category: "Battle Shonen", isShonen: true, era: "Modern (2015+)" },
  "Naruto": { category: "Battle Shonen", isShonen: true, era: "Golden Era (2000–2014)" },
  "Neon Genesis Evangelion": { category: "Seinen & Sci-Fi", isShonen: false, era: "Classic (Pre-2000)" },
  "Nippon Sangoku": { category: "Seinen & Sci-Fi", isShonen: false, era: "Modern (2015+)" },
  "No Game No Life": { category: "Isekai & Fantasy", isShonen: false, era: "Golden Era (2000–2014)" },
  "One Piece": { category: "Classic Shonen", isShonen: true, era: "Classic (Pre-2000)" },
  "One Punch Man": { category: "Seinen & Sci-Fi", isShonen: false, era: "Modern (2015+)" },
  "Overlord": { category: "Isekai & Fantasy", isShonen: false, era: "Modern (2015+)" },
  "Re:Zero": { category: "Isekai & Fantasy", isShonen: false, era: "Modern (2015+)" },
  "Sailor Moon": { category: "Classic Shonen", isShonen: false, era: "Classic (Pre-2000)" },
  "Seven Deadly Sins": { category: "Battle Shonen", isShonen: true, era: "Golden Era (2000–2014)" },
  "Solo Leveling": { category: "New-Gen Shonen", isShonen: true, era: "Modern (2015+)" },
  "Soul Eater": { category: "Supernatural Shonen", isShonen: true, era: "Golden Era (2000–2014)" },
  "Spy x Family": { category: "Comedy & Slice of Life", isShonen: true, era: "Modern (2015+)" },
  "Sword Art Online": { category: "Isekai & Fantasy", isShonen: false, era: "Golden Era (2000–2014)" },
  "That Time I Got Reincarnated as a Slime": { category: "Isekai & Fantasy", isShonen: true, era: "Modern (2015+)" },
  "The Disastrous Life of Saiki K.": { category: "Comedy & Slice of Life", isShonen: true, era: "Modern (2015+)" },
  "The God of High School": { category: "Battle Shonen", isShonen: true, era: "Modern (2015+)" },
  "The Misfit of Demon King Academy": { category: "Isekai & Fantasy", isShonen: false, era: "Modern (2015+)" },
  "Tokyo Ghoul": { category: "Seinen & Sci-Fi", isShonen: false, era: "Golden Era (2000–2014)" },
  "Tokyo Revengers": { category: "Battle Shonen", isShonen: true, era: "Modern (2015+)" },
  "Vinland Saga": { category: "Seinen & Sci-Fi", isShonen: false, era: "Modern (2015+)" },
  "Yu Yu Hakusho": { category: "Classic Shonen", isShonen: true, era: "Classic (Pre-2000)" },
};

// Preferred transformation hints for original iconic characters
const ORIGINAL_PORTRAIT_HINTS = {
  "naruto-uzumaki": "Baryon Mode OR Six Paths Sage Mode",
  "sasuke-uchiha": "Rinnegan Eternal Mangekyo",
  "kakashi-hatake": "Double Mangekyo Sharingan",
  "madara-uchiha": "Six Paths Ten Tails",
  "obito-uchiha": "Ten Tails Jinchuriki",
  "might-guy": "Eight Gates Night Guy",
  "monkey-d-luffy": "Gear 5 Nika",
  "roronoa-zoro": "King of Hell Asura",
  "sanji": "Ifrit Jambe Germa",
  "kaido": "Hybrid Dragon Form",
  "ichigo-kurosaki": "True Bankai Horn of Salvation",
  "sosuke-aizen": "Hogyoku Muken",
  "kenpachi-zaraki": "Bankai Oni",
  "toshiro-hitsugaya": "Adult Bankai Daiguren Hyorinmaru",
  "byakuya-kuchiki": "Senbonzakura Kageyoshi",
  "son-goku": "Mastered Ultra Instinct",
  "vegeta": "Ultra Ego OR Super Saiyan Blue Evolved",
  "son-gohan": "Beast Gohan",
  "piccolo": "Orange Piccolo",
  "frieza": "Black Frieza OR Golden Frieza",
  "broly": "Full Power Super Saiyan",
  "eren-yeager": "Founding Titan OR Attack Titan",
  "tanjiro-kamado": "Sun Breathing Demon Slayer Mark",
  "nezuko-kamado": "Awakened Demon Form",
  "zenitsu-agatsuma": "Thunder Breathing Godspeed",
  "yuji-itadori": "Black Flash Cursed Energy",
  "satoru-gojo": "Hollow Purple Awakened",
  "ryomen-sukuna": "Heian Era True Form",
  "yuta-okkotsu": "Ring Rika Domain",
  "megumi-fushiguro": "Chimera Shadow Garden",
  "izuku-midoriya": "Full Cowling Dark Deku",
  "katsuki-bakugo": "Cluster Awakened",
  "shoto-todoroki": "Phosphor Half-Cold Half-Hot",
  "all-might": "True Form Muscle",
  "gon-freecss": "Adult Gon Transformation",
  "killua-zoldyck": "Godspeed Kanmuru",
  "kurapika": "Emperor Time Scarlet Eyes",
  "asta": "Devil Union Black Asta",
  "yuno": "Spirit Dive Saint Stage",
  "natsu-dragneel": "Dragon Force Lightning Flame",
  "denji": "Chainsaw Man Hybrid Form",
  "sung-jin-woo": "Shadow Monarch",
  "shinra-kusakabe": "Adolla Burst Shinrabanshoman",
  "meliodas": "Assault Mode Demon King",
  "escanor": "The One Ultimate",
  "saitama": "Serious Punch Mode",
  "garou": "Cosmic Fear Mode",
  "mob-kageyama": "100 Percent ??? Mode",
  "shigeo-kageyama": "100 Percent ??? Mode",
  "yusuke-urameshi": "Mazoku Demon Form",
  "ken-kaneki": "Kakuja Centipede",
  "simon": "Tengen Toppa Gurren Lagann",
};

// 25 Brand-New Shonen Anime, Top 10 Main Characters Each (250 characters)
const EXPANDED_SHONEN = [
  {
    title: "Haikyu!!",
    category: "Sports Shonen",
    era: "Golden Era (2000–2014)",
    characters: [
      { id: "shoyo-hinata", name: "Shoyo Hinata", stats: { leadership: 82, power: 78, utility: 74, speed: 97, iq: 80, defense: 76 }, rarity: { type: "Ultra", position: "Scout" }, dynamicDuos: [{ partnerId: "tobio-kageyama", tier: "Dynamic" }], portraitHint: "Fly High Karasuno #10 spike action" },
      { id: "tobio-kageyama", name: "Tobio Kageyama", stats: { leadership: 84, power: 76, utility: 95, speed: 84, iq: 96, defense: 74 }, portraitHint: "King of the Court setter toss" },
      { id: "daichi-sawamura", name: "Daichi Sawamura", stats: { leadership: 96, power: 68, utility: 85, speed: 75, iq: 88, defense: 93 } },
      { id: "yu-nishinoya", name: "Yu Nishinoya", stats: { leadership: 78, power: 55, utility: 90, speed: 94, iq: 82, defense: 97 }, dynamicDuos: [{ partnerId: "asahi-azumane", tier: "Linked" }] },
      { id: "kei-tsukishima", name: "Kei Tsukishima", stats: { leadership: 74, power: 72, utility: 84, speed: 70, iq: 95, defense: 91 } },
      { id: "koshi-sugawara", name: "Koshi Sugawara", stats: { leadership: 92, power: 56, utility: 91, speed: 70, iq: 91, defense: 76 } },
      { id: "asahi-azumane", name: "Asahi Azumane", stats: { leadership: 76, power: 89, utility: 64, speed: 74, iq: 74, defense: 78 } },
      { id: "ryunosuke-tanaka", name: "Ryunosuke Tanaka", stats: { leadership: 80, power: 83, utility: 68, speed: 78, iq: 72, defense: 77 } },
      { id: "toru-oikawa", name: "Toru Oikawa", stats: { leadership: 95, power: 82, utility: 94, speed: 83, iq: 95, defense: 80 }, dynamicDuos: [{ partnerId: "tobio-kageyama", tier: "Iconic" }] },
      { id: "kenma-kozume", name: "Kenma Kozume", stats: { leadership: 78, power: 45, utility: 92, speed: 62, iq: 98, defense: 74 }, dynamicDuos: [{ partnerId: "shoyo-hinata", tier: "Linked" }] },
    ],
  },
  {
    title: "Kuroko's Basketball",
    category: "Sports Shonen",
    era: "Golden Era (2000–2014)",
    characters: [
      { id: "tetsuya-kuroko", name: "Tetsuya Kuroko", stats: { leadership: 80, power: 40, utility: 98, speed: 76, iq: 95, defense: 68 }, rarity: { type: "Ultra", position: "Support" }, dynamicDuos: [{ partnerId: "taiga-kagami", tier: "Dynamic" }], portraitHint: "Phantom Sixth Man Misdirection Overflow" },
      { id: "taiga-kagami", name: "Taiga Kagami", stats: { leadership: 84, power: 92, utility: 66, speed: 90, iq: 74, defense: 86 }, portraitHint: "True Zone Meteor Jam" },
      { id: "seijuro-akashi", name: "Seijuro Akashi", stats: { leadership: 99, power: 80, utility: 92, speed: 88, iq: 98, defense: 86 }, portraitHint: "Emperor Eye Zone" },
      { id: "daiki-aomine", name: "Daiki Aomine", stats: { leadership: 68, power: 93, utility: 70, speed: 97, iq: 82, defense: 84 }, portraitHint: "Zone Formless Shot" },
      { id: "shintaro-midorima", name: "Shintaro Midorima", stats: { leadership: 76, power: 84, utility: 88, speed: 72, iq: 92, defense: 82 } },
      { id: "ryota-kise", name: "Ryota Kise", stats: { leadership: 75, power: 88, utility: 94, speed: 91, iq: 85, defense: 83 }, portraitHint: "Perfect Copy Zone" },
      { id: "atsushi-murasakibara", name: "Atsushi Murasakibara", stats: { leadership: 60, power: 94, utility: 58, speed: 74, iq: 68, defense: 98 }, portraitHint: "Thor's Hammer Zone" },
      { id: "teppei-kiyoshi", name: "Teppei Kiyoshi", stats: { leadership: 91, power: 80, utility: 86, speed: 70, iq: 86, defense: 88 } },
      { id: "junpei-hyuga", name: "Junpei Hyuga", stats: { leadership: 90, power: 75, utility: 80, speed: 72, iq: 86, defense: 74 } },
      { id: "riko-aida", name: "Riko Aida", stats: { leadership: 93, power: 25, utility: 91, speed: 45, iq: 95, defense: 35 } },
    ],
  },
  {
    title: "Slam Dunk",
    category: "Sports Shonen",
    era: "Classic (Pre-2000)",
    characters: [
      { id: "hanamichi-sakuragi", name: "Hanamichi Sakuragi", stats: { leadership: 72, power: 86, utility: 64, speed: 88, iq: 58, defense: 90 }, dynamicDuos: [{ partnerId: "kaede-rukawa", tier: "Iconic" }] },
      { id: "kaede-rukawa", name: "Kaede Rukawa", stats: { leadership: 70, power: 89, utility: 72, speed: 91, iq: 84, defense: 80 } },
      { id: "takenori-akagi", name: "Takenori Akagi", stats: { leadership: 96, power: 87, utility: 74, speed: 68, iq: 86, defense: 94 } },
      { id: "hisashi-mitsui", name: "Hisashi Mitsui", stats: { leadership: 80, power: 82, utility: 84, speed: 75, iq: 85, defense: 72 } },
      { id: "ryota-miyagi", name: "Ryota Miyagi", stats: { leadership: 86, power: 68, utility: 90, speed: 95, iq: 88, defense: 76 } },
      { id: "kiminobu-kogure", name: "Kiminobu Kogure", stats: { leadership: 88, power: 62, utility: 82, speed: 68, iq: 84, defense: 72 } },
      { id: "akira-sendoh", name: "Akira Sendoh", stats: { leadership: 90, power: 88, utility: 90, speed: 88, iq: 92, defense: 82 } },
      { id: "shinichi-maki", name: "Shinichi Maki", stats: { leadership: 95, power: 88, utility: 86, speed: 86, iq: 91, defense: 86 } },
      { id: "kenji-fujima", name: "Kenji Fujima", stats: { leadership: 92, power: 74, utility: 88, speed: 85, iq: 93, defense: 74 } },
      { id: "eiji-sawakita", name: "Eiji Sawakita", stats: { leadership: 78, power: 92, utility: 76, speed: 93, iq: 86, defense: 85 } },
    ],
  },
  {
    title: "Hajime no Ippo",
    category: "Sports Shonen",
    era: "Classic (Pre-2000)",
    characters: [
      { id: "ippo-makunouchi", name: "Ippo Makunouchi", stats: { leadership: 82, power: 95, utility: 58, speed: 84, iq: 74, defense: 92 }, rarity: { type: "Ultra", position: "Ace" }, dynamicDuos: [{ partnerId: "mamoru-takamura", tier: "Linked" }], portraitHint: "Dempsey Roll action" },
      { id: "mamoru-takamura", name: "Mamoru Takamura", stats: { leadership: 84, power: 97, utility: 62, speed: 90, iq: 86, defense: 94 } },
      { id: "ichiro-miyata", name: "Ichiro Miyata", stats: { leadership: 76, power: 78, utility: 72, speed: 97, iq: 91, defense: 74 }, dynamicDuos: [{ partnerId: "ippo-makunouchi", tier: "Iconic" }] },
      { id: "takeshi-sendo", name: "Takeshi Sendo", stats: { leadership: 80, power: 94, utility: 50, speed: 84, iq: 70, defense: 89 } },
      { id: "ryo-mashiba", name: "Ryo Mashiba", stats: { leadership: 65, power: 86, utility: 66, speed: 86, iq: 82, defense: 80 } },
      { id: "eiji-date", name: "Eiji Date", stats: { leadership: 88, power: 86, utility: 76, speed: 85, iq: 92, defense: 86 } },
      { id: "alexander-volg-zangief", name: "Alexander Volg Zangief", stats: { leadership: 82, power: 88, utility: 78, speed: 88, iq: 93, defense: 85 } },
      { id: "masaru-aoki", name: "Masaru Aoki", stats: { leadership: 70, power: 72, utility: 76, speed: 70, iq: 74, defense: 76 } },
      { id: "tatsuya-kimura", name: "Tatsuya Kimura", stats: { leadership: 74, power: 74, utility: 76, speed: 80, iq: 82, defense: 76 } },
      { id: "genji-kamogawa", name: "Genji Kamogawa", stats: { leadership: 96, power: 55, utility: 88, speed: 40, iq: 96, defense: 60 } },
    ],
  },
  {
    title: "Eyeshield 21",
    category: "Sports Shonen",
    era: "Golden Era (2000–2014)",
    characters: [
      { id: "sena-kobayakawa", name: "Sena Kobayakawa", stats: { leadership: 76, power: 74, utility: 72, speed: 98, iq: 78, defense: 65 }, dynamicDuos: [{ partnerId: "yoichi-hiruma", tier: "Dynamic" }], portraitHint: "Devil Bat Ghost" },
      { id: "yoichi-hiruma", name: "Yoichi Hiruma", stats: { leadership: 96, power: 68, utility: 94, speed: 76, iq: 98, defense: 64 } },
      { id: "ryokan-kurita", name: "Ryokan Kurita", stats: { leadership: 78, power: 92, utility: 66, speed: 48, iq: 70, defense: 96 } },
      { id: "taro-raimon", name: "Taro Raimon", stats: { leadership: 72, power: 64, utility: 86, speed: 88, iq: 78, defense: 72 } },
      { id: "seijuro-shin", name: "Seijuro Shin", stats: { leadership: 88, power: 90, utility: 74, speed: 95, iq: 86, defense: 94 }, dynamicDuos: [{ partnerId: "sena-kobayakawa", tier: "Iconic" }] },
      { id: "agon-kongo", name: "Agon Kongo", stats: { leadership: 62, power: 90, utility: 82, speed: 94, iq: 88, defense: 86 } },
      { id: "haruto-sakuraba", name: "Haruto Sakuraba", stats: { leadership: 74, power: 76, utility: 82, speed: 84, iq: 80, defense: 72 } },
      { id: "panther-patrick-spencer", name: "Patrick Spencer (Panther)", stats: { leadership: 76, power: 82, utility: 74, speed: 99, iq: 80, defense: 74 } },
      { id: "yamato-takeru", name: "Takeru Yamato", stats: { leadership: 90, power: 91, utility: 78, speed: 92, iq: 88, defense: 88 } },
      { id: "mamori-anezaki", name: "Mamori Anezaki", stats: { leadership: 86, power: 25, utility: 90, speed: 50, iq: 94, defense: 45 } },
    ],
  },
  {
    title: "Rurouni Kenshin",
    category: "Classic Shonen",
    era: "Classic (Pre-2000)",
    characters: [
      { id: "kenshin-himura", name: "Kenshin Himura", stats: { leadership: 88, power: 92, utility: 78, speed: 98, iq: 90, defense: 84 }, rarity: { type: "Ultra", position: "Assassin" }, dynamicDuos: [{ partnerId: "hajime-saito", tier: "Linked" }], portraitHint: "Battousai golden eyes" },
      { id: "kaoru-kamiya", name: "Kaoru Kamiya", stats: { leadership: 82, power: 58, utility: 80, speed: 70, iq: 78, defense: 62 } },
      { id: "sanosuke-sagara", name: "Sanosuke Sagara", stats: { leadership: 76, power: 89, utility: 56, speed: 78, iq: 68, defense: 92 } },
      { id: "yahiko-myojin", name: "Yahiko Myojin", stats: { leadership: 74, power: 68, utility: 64, speed: 80, iq: 74, defense: 70 } },
      { id: "hajime-saito", name: "Hajime Saito", stats: { leadership: 85, power: 90, utility: 72, speed: 93, iq: 91, defense: 84 } },
      { id: "aoshi-shinomori", name: "Aoshi Shinomori", stats: { leadership: 84, power: 88, utility: 76, speed: 94, iq: 88, defense: 82 } },
      { id: "makoto-shishio", name: "Makoto Shishio", stats: { leadership: 92, power: 95, utility: 76, speed: 88, iq: 92, defense: 89 }, dynamicDuos: [{ partnerId: "sojiro-seta", tier: "Linked" }] },
      { id: "sojiro-seta", name: "Sojiro Seta", stats: { leadership: 55, power: 86, utility: 64, speed: 97, iq: 78, defense: 74 } },
      { id: "seijuro-hiko-xiii", name: "Seijuro Hiko XIII", stats: { leadership: 80, power: 98, utility: 74, speed: 95, iq: 90, defense: 93 } },
      { id: "misao-makimachi", name: "Misao Makimachi", stats: { leadership: 76, power: 64, utility: 86, speed: 90, iq: 80, defense: 66 } },
    ],
  },
  {
    title: "Inuyasha",
    category: "Classic Shonen",
    era: "Classic (Pre-2000)",
    characters: [
      { id: "inuyasha", name: "Inuyasha", stats: { leadership: 82, power: 92, utility: 64, speed: 89, iq: 66, defense: 88 }, dynamicDuos: [{ partnerId: "kagome-higurashi", tier: "Iconic" }, { partnerId: "sesshomaru", tier: "Iconic" }], portraitHint: "Full Demon Form OR Tessaiga" },
      { id: "kagome-higurashi", name: "Kagome Higurashi", stats: { leadership: 84, power: 78, utility: 92, speed: 68, iq: 84, defense: 72 } },
      { id: "sesshomaru", name: "Sesshomaru", stats: { leadership: 86, power: 97, utility: 82, speed: 94, iq: 90, defense: 94 }, portraitHint: "Bakusaiga True Demon Form" },
      { id: "miroku", name: "Miroku", stats: { leadership: 78, power: 80, utility: 88, speed: 74, iq: 88, defense: 72 } },
      { id: "sango", name: "Sango", stats: { leadership: 80, power: 82, utility: 84, speed: 84, iq: 82, defense: 82 } },
      { id: "shippo", name: "Shippo", stats: { leadership: 52, power: 40, utility: 78, speed: 74, iq: 72, defense: 48 } },
      { id: "kikyo", name: "Kikyo", stats: { leadership: 84, power: 88, utility: 91, speed: 76, iq: 92, defense: 80 } },
      { id: "naraku", name: "Naraku", stats: { leadership: 88, power: 93, utility: 94, speed: 80, iq: 96, defense: 92 } },
      { id: "koga", name: "Koga", stats: { leadership: 82, power: 82, utility: 66, speed: 94, iq: 74, defense: 78 } },
      { id: "kagura-inuyasha", name: "Kagura (Inuyasha)", stats: { leadership: 65, power: 82, utility: 84, speed: 88, iq: 84, defense: 72 } },
    ],
  },
  {
    title: "Saint Seiya",
    category: "Classic Shonen",
    era: "Classic (Pre-2000)",
    characters: [
      { id: "pegasus-seiya", name: "Pegasus Seiya", stats: { leadership: 90, power: 95, utility: 66, speed: 96, iq: 72, defense: 92 }, dynamicDuos: [{ partnerId: "dragon-shiryu", tier: "Linked" }], portraitHint: "God Cloth Pegasus" },
      { id: "dragon-shiryu", name: "Dragon Shiryu", stats: { leadership: 82, power: 91, utility: 70, speed: 86, iq: 84, defense: 96 }, portraitHint: "God Cloth Dragon" },
      { id: "cygnus-hyoga", name: "Cygnus Hyoga", stats: { leadership: 78, power: 90, utility: 82, speed: 88, iq: 85, defense: 88 } },
      { id: "andromeda-shun", name: "Andromeda Shun", stats: { leadership: 76, power: 89, utility: 92, speed: 84, iq: 84, defense: 91 } },
      { id: "phoenix-ikki", name: "Phoenix Ikki", stats: { leadership: 80, power: 96, utility: 80, speed: 92, iq: 86, defense: 93 }, dynamicDuos: [{ partnerId: "andromeda-shun", tier: "Iconic" }] },
      { id: "saori-kido", name: "Saori Kido (Athena)", stats: { leadership: 98, power: 92, utility: 96, speed: 75, iq: 94, defense: 94 } },
      { id: "gemini-saga", name: "Gemini Saga", stats: { leadership: 90, power: 97, utility: 86, speed: 94, iq: 92, defense: 90 } },
      { id: "virgo-shaka", name: "Virgo Shaka", stats: { leadership: 82, power: 97, utility: 94, speed: 92, iq: 96, defense: 94 } },
      { id: "sagittarius-aiolos", name: "Sagittarius Aiolos", stats: { leadership: 94, power: 94, utility: 84, speed: 94, iq: 90, defense: 90 } },
      { id: "aries-mu", name: "Aries Mu", stats: { leadership: 86, power: 90, utility: 95, speed: 88, iq: 93, defense: 95 } },
    ],
  },
  {
    title: "Fist of the North Star",
    category: "Classic Shonen",
    era: "Classic (Pre-2000)",
    characters: [
      { id: "kenshiro", name: "Kenshiro", stats: { leadership: 88, power: 98, utility: 76, speed: 95, iq: 86, defense: 97 }, rarity: { type: "Ultra", position: "Vanguard" }, dynamicDuos: [{ partnerId: "rei-hokuto", tier: "Linked" }], portraitHint: "Musou Tensei aura" },
      { id: "raoh", name: "Raoh", stats: { leadership: 96, power: 98, utility: 70, speed: 88, iq: 88, defense: 96 } },
      { id: "toki", name: "Toki", stats: { leadership: 90, power: 94, utility: 95, speed: 93, iq: 94, defense: 86 } },
      { id: "rei-hokuto", name: "Rei", stats: { leadership: 78, power: 88, utility: 72, speed: 94, iq: 82, defense: 80 } },
      { id: "shin-hokuto", name: "Shin", stats: { leadership: 84, power: 86, utility: 66, speed: 88, iq: 80, defense: 80 } },
      { id: "souther", name: "Souther", stats: { leadership: 90, power: 93, utility: 74, speed: 90, iq: 84, defense: 91 } },
      { id: "jagi", name: "Jagi", stats: { leadership: 64, power: 72, utility: 76, speed: 70, iq: 68, defense: 68 } },
      { id: "juza", name: "Juza", stats: { leadership: 72, power: 89, utility: 74, speed: 92, iq: 84, defense: 82 } },
      { id: "mamiya", name: "Mamiya", stats: { leadership: 80, power: 68, utility: 82, speed: 78, iq: 80, defense: 70 } },
      { id: "kaioh", name: "Kaioh", stats: { leadership: 92, power: 97, utility: 78, speed: 89, iq: 86, defense: 94 } },
    ],
  },
  {
    title: "Shaman King",
    category: "Supernatural Shonen",
    era: "Classic (Pre-2000)",
    characters: [
      { id: "yoh-asakura", name: "Yoh Asakura", stats: { leadership: 88, power: 92, utility: 86, speed: 86, iq: 84, defense: 88 }, dynamicDuos: [{ partnerId: "amidamaru", tier: "Dynamic" }], portraitHint: "Spirit of Earth Over Soul" },
      { id: "anna-kyoyama", name: "Anna Kyoyama", stats: { leadership: 96, power: 86, utility: 94, speed: 72, iq: 93, defense: 84 } },
      { id: "hao-asakura", name: "Hao Asakura", stats: { leadership: 94, power: 99, utility: 95, speed: 92, iq: 97, defense: 96 }, portraitHint: "Spirit of Fire Great Spirit" },
      { id: "ren-tao", name: "Ren Tao", stats: { leadership: 80, power: 91, utility: 78, speed: 92, iq: 84, defense: 84 } },
      { id: "horohoro", name: "Horohoro", stats: { leadership: 74, power: 86, utility: 84, speed: 84, iq: 74, defense: 82 } },
      { id: "ryunosuke-umemiya", name: "Ryunosuke Umemiya", stats: { leadership: 78, power: 82, utility: 76, speed: 78, iq: 72, defense: 84 } },
      { id: "faust-viii", name: "Faust VIII", stats: { leadership: 62, power: 82, utility: 96, speed: 68, iq: 90, defense: 78 } },
      { id: "lyserg-diethel", name: "Lyserg Diethel", stats: { leadership: 74, power: 84, utility: 90, speed: 88, iq: 91, defense: 76 } },
      { id: "chocolove-mcdonnell", name: "Chocolove McDonnell", stats: { leadership: 70, power: 84, utility: 80, speed: 91, iq: 76, defense: 78 } },
      { id: "amidamaru", name: "Amidamaru", stats: { leadership: 78, power: 90, utility: 74, speed: 90, iq: 82, defense: 86 } },
    ],
  },
  {
    title: "D.Gray-man",
    category: "Dark Shonen",
    era: "Golden Era (2000–2014)",
    characters: [
      { id: "allen-walker", name: "Allen Walker", stats: { leadership: 86, power: 92, utility: 88, speed: 86, iq: 84, defense: 88 }, dynamicDuos: [{ partnerId: "yu-kanda", tier: "Linked" }], portraitHint: "Crown Clown Innocence" },
      { id: "yu-kanda", name: "Yu Kanda", stats: { leadership: 72, power: 91, utility: 70, speed: 92, iq: 80, defense: 88 } },
      { id: "lavi", name: "Lavi", stats: { leadership: 80, power: 84, utility: 88, speed: 84, iq: 93, defense: 78 } },
      { id: "lenalee-lee", name: "Lenalee Lee", stats: { leadership: 82, power: 84, utility: 80, speed: 96, iq: 82, defense: 80 }, portraitHint: "Crystal Dark Boots" },
      { id: "cross-marian", name: "Cross Marian", stats: { leadership: 84, power: 95, utility: 92, speed: 86, iq: 93, defense: 88 } },
      { id: "tyki-mikk", name: "Tyki Mikk", stats: { leadership: 76, power: 93, utility: 90, speed: 88, iq: 86, defense: 88 } },
      { id: "road-kamelot", name: "Road Kamelot", stats: { leadership: 74, power: 86, utility: 95, speed: 78, iq: 92, defense: 84 } },
      { id: "millennium-earl", name: "Millennium Earl", stats: { leadership: 96, power: 97, utility: 94, speed: 82, iq: 95, defense: 95 } },
      { id: "aleister-krory-iii", name: "Arystar Krory III", stats: { leadership: 64, power: 87, utility: 66, speed: 84, iq: 72, defense: 84 } },
      { id: "miranda-lotto", name: "Miranda Lotto", stats: { leadership: 60, power: 45, utility: 97, speed: 55, iq: 78, defense: 72 } },
    ],
  },
  {
    title: "Katekyo Hitman Reborn!",
    category: "Battle Shonen",
    era: "Golden Era (2000–2014)",
    characters: [
      { id: "tsunayoshi-sawada", name: "Tsunayoshi Sawada", stats: { leadership: 94, power: 94, utility: 88, speed: 93, iq: 84, defense: 90 }, dynamicDuos: [{ partnerId: "hayato-gokudera", tier: "Linked" }], portraitHint: "Hyper Dying Will Mode" },
      { id: "reborn", name: "Reborn", stats: { leadership: 97, power: 92, utility: 94, speed: 92, iq: 98, defense: 86 } },
      { id: "hayato-gokudera", name: "Hayato Gokudera", stats: { leadership: 80, power: 86, utility: 92, speed: 82, iq: 91, defense: 80 } },
      { id: "takeshi-yamamoto", name: "Takeshi Yamamoto", stats: { leadership: 82, power: 89, utility: 78, speed: 91, iq: 82, defense: 85 } },
      { id: "kyoya-hibari", name: "Kyoya Hibari", stats: { leadership: 78, power: 94, utility: 72, speed: 94, iq: 88, defense: 88 } },
      { id: "mukuro-rokudo", name: "Mukuro Rokudo", stats: { leadership: 82, power: 91, utility: 96, speed: 86, iq: 94, defense: 82 } },
      { id: "ryohei-sasagawa", name: "Ryohei Sasagawa", stats: { leadership: 82, power: 86, utility: 72, speed: 82, iq: 68, defense: 92 } },
      { id: "lambo", name: "Lambo", stats: { leadership: 50, power: 78, utility: 70, speed: 68, iq: 55, defense: 86 } },
      { id: "xanxus", name: "Xanxus", stats: { leadership: 90, power: 94, utility: 74, speed: 86, iq: 84, defense: 88 } },
      { id: "byakuran", name: "Byakuran", stats: { leadership: 92, power: 95, utility: 95, speed: 88, iq: 96, defense: 90 } },
    ],
  },
  {
    title: "Magi: The Labyrinth of Magic",
    category: "Battle Shonen",
    era: "Golden Era (2000–2014)",
    characters: [
      { id: "aladdin-magi", name: "Aladdin", stats: { leadership: 88, power: 95, utility: 97, speed: 84, iq: 94, defense: 90 }, dynamicDuos: [{ partnerId: "alibaba-saluja", tier: "Dynamic" }], portraitHint: "Solomon's Wisdom Magi" },
      { id: "alibaba-saluja", name: "Alibaba Saluja", stats: { leadership: 92, power: 91, utility: 80, speed: 93, iq: 86, defense: 84 }, portraitHint: "Amon Djinn Equip" },
      { id: "morgiana", name: "Morgiana", stats: { leadership: 72, power: 92, utility: 74, speed: 96, iq: 78, defense: 88 } },
      { id: "sinbad", name: "Sinbad", stats: { leadership: 99, power: 98, utility: 96, speed: 93, iq: 97, defense: 94 }, rarity: { type: "Ultra", position: "Captain" }, portraitHint: "Baal Djinn Equip" },
      { id: "jafar-magi", name: "Ja'far", stats: { leadership: 84, power: 80, utility: 88, speed: 91, iq: 94, defense: 76 } },
      { id: "hakuryuu-ren", name: "Hakuryuu Ren", stats: { leadership: 84, power: 90, utility: 86, speed: 86, iq: 86, defense: 82 } },
      { id: "kouen-ren", name: "Kouen Ren", stats: { leadership: 95, power: 95, utility: 88, speed: 84, iq: 95, defense: 92 } },
      { id: "judar", name: "Judar", stats: { leadership: 68, power: 94, utility: 90, speed: 86, iq: 86, defense: 82 } },
      { id: "yunan", name: "Yunan", stats: { leadership: 80, power: 90, utility: 95, speed: 82, iq: 94, defense: 88 } },
      { id: "tomas-masrur", name: "Masrur", stats: { leadership: 74, power: 91, utility: 68, speed: 92, iq: 78, defense: 90 } },
    ],
  },
  {
    title: "World Trigger",
    category: "Battle Shonen",
    era: "Golden Era (2000–2014)",
    characters: [
      { id: "yuma-kuga", name: "Yuma Kuga", stats: { leadership: 78, power: 90, utility: 88, speed: 95, iq: 90, defense: 84 }, dynamicDuos: [{ partnerId: "osamu-mikumo", tier: "Dynamic" }], portraitHint: "Black Trigger form" },
      { id: "osamu-mikumo", name: "Osamu Mikumo", stats: { leadership: 92, power: 52, utility: 90, speed: 58, iq: 95, defense: 66 } },
      { id: "chika-amatori", name: "Chika Amatori", stats: { leadership: 66, power: 95, utility: 88, speed: 55, iq: 76, defense: 84 } },
      { id: "yuichi-jin", name: "Yuichi Jin", stats: { leadership: 88, power: 91, utility: 95, speed: 90, iq: 96, defense: 86 } },
      { id: "kei-tachikawa", name: "Kei Tachikawa", stats: { leadership: 84, power: 93, utility: 70, speed: 91, iq: 86, defense: 84 } },
      { id: "shuji-miwa", name: "Shuji Miwa", stats: { leadership: 88, power: 84, utility: 82, speed: 86, iq: 89, defense: 80 } },
      { id: "kyosuke-karasuma", name: "Kyosuke Karasuma", stats: { leadership: 82, power: 86, utility: 86, speed: 86, iq: 88, defense: 86 } },
      { id: "hyuse", name: "Hyuse", stats: { leadership: 80, power: 90, utility: 88, speed: 86, iq: 92, defense: 89 } },
      { id: "masataka-ninomiya", name: "Masataka Ninomiya", stats: { leadership: 90, power: 92, utility: 84, speed: 78, iq: 91, defense: 88 } },
      { id: "kirie-konami", name: "Kirie Konami", stats: { leadership: 74, power: 92, utility: 72, speed: 93, iq: 78, defense: 82 } },
    ],
  },
  {
    title: "Toriko",
    category: "Battle Shonen",
    era: "Golden Era (2000–2014)",
    characters: [
      { id: "toriko", name: "Toriko", stats: { leadership: 88, power: 96, utility: 78, speed: 88, iq: 76, defense: 93 }, dynamicDuos: [{ partnerId: "komatsu", tier: "Dynamic" }], portraitHint: "Red Oni Appetite Energy" },
      { id: "komatsu", name: "Komatsu", stats: { leadership: 70, power: 30, utility: 96, speed: 55, iq: 92, defense: 45 } },
      { id: "coco-toriko", name: "Coco", stats: { leadership: 82, power: 89, utility: 92, speed: 84, iq: 94, defense: 84 } },
      { id: "sunny-toriko", name: "Sunny", stats: { leadership: 74, power: 90, utility: 90, speed: 84, iq: 84, defense: 88 } },
      { id: "zebra-toriko", name: "Zebra", stats: { leadership: 72, power: 95, utility: 82, speed: 88, iq: 78, defense: 91 } },
      { id: "starjun", name: "Starjun", stats: { leadership: 84, power: 96, utility: 80, speed: 92, iq: 88, defense: 92 } },
      { id: "ichiryu", name: "Ichiryu", stats: { leadership: 97, power: 98, utility: 90, speed: 90, iq: 93, defense: 95 } },
      { id: "midora", name: "Midora", stats: { leadership: 92, power: 99, utility: 92, speed: 94, iq: 90, defense: 96 } },
      { id: "jiro-toriko", name: "Jiro", stats: { leadership: 82, power: 98, utility: 84, speed: 92, iq: 86, defense: 95 } },
      { id: "bambina", name: "Bambina", stats: { leadership: 70, power: 98, utility: 60, speed: 97, iq: 66, defense: 96 } },
    ],
  },
  {
    title: "The Promised Neverland",
    category: "Dark Shonen",
    era: "Modern (2015+)",
    characters: [
      { id: "emma-tpn", name: "Emma", stats: { leadership: 95, power: 58, utility: 86, speed: 88, iq: 89, defense: 74 }, dynamicDuos: [{ partnerId: "norman", tier: "Dynamic" }] },
      { id: "norman", name: "Norman", stats: { leadership: 94, power: 45, utility: 90, speed: 62, iq: 99, defense: 58 }, rarity: { type: "Ultra", position: "Strategist" } },
      { id: "ray-tpn", name: "Ray", stats: { leadership: 82, power: 55, utility: 92, speed: 78, iq: 97, defense: 66 } },
      { id: "isabella-tpn", name: "Isabella", stats: { leadership: 90, power: 68, utility: 88, speed: 76, iq: 95, defense: 74 } },
      { id: "sister-krone", name: "Sister Krone", stats: { leadership: 68, power: 80, utility: 74, speed: 82, iq: 80, defense: 78 } },
      { id: "gilda-tpn", name: "Gilda", stats: { leadership: 74, power: 42, utility: 84, speed: 68, iq: 86, defense: 60 } },
      { id: "don-tpn", name: "Don", stats: { leadership: 78, power: 62, utility: 74, speed: 78, iq: 74, defense: 72 } },
      { id: "phil-tpn", name: "Phil", stats: { leadership: 72, power: 20, utility: 80, speed: 58, iq: 92, defense: 45 } },
      { id: "sonju", name: "Sonju", stats: { leadership: 76, power: 92, utility: 80, speed: 90, iq: 86, defense: 88 } },
      { id: "mujika", name: "Mujika", stats: { leadership: 80, power: 76, utility: 96, speed: 78, iq: 88, defense: 82 } },
    ],
  },
  {
    title: "Food Wars!: Shokugeki no Soma",
    category: "Battle Shonen",
    era: "Modern (2015+)",
    characters: [
      { id: "soma-yukihira", name: "Soma Yukihira", stats: { leadership: 86, power: 72, utility: 94, speed: 84, iq: 93, defense: 76 }, dynamicDuos: [{ partnerId: "erina-nakiri", tier: "Iconic" }] },
      { id: "erina-nakiri", name: "Erina Nakiri", stats: { leadership: 94, power: 70, utility: 95, speed: 76, iq: 96, defense: 74 } },
      { id: "megumi-tadokoro", name: "Megumi Tadokoro", stats: { leadership: 74, power: 56, utility: 95, speed: 66, iq: 84, defense: 78 } },
      { id: "takumi-aldini", name: "Takumi Aldini", stats: { leadership: 82, power: 68, utility: 86, speed: 82, iq: 88, defense: 72 } },
      { id: "alice-nakiri", name: "Alice Nakiri", stats: { leadership: 76, power: 62, utility: 94, speed: 74, iq: 95, defense: 66 } },
      { id: "ryo-kurokiba", name: "Ryo Kurokiba", stats: { leadership: 68, power: 82, utility: 84, speed: 86, iq: 82, defense: 78 } },
      { id: "akira-hayama", name: "Akira Hayama", stats: { leadership: 72, power: 70, utility: 91, speed: 80, iq: 92, defense: 72 } },
      { id: "satoshi-isshiki", name: "Satoshi Isshiki", stats: { leadership: 90, power: 74, utility: 92, speed: 82, iq: 94, defense: 78 } },
      { id: "joichiro-yukihira", name: "Joichiro Yukihira", stats: { leadership: 92, power: 80, utility: 97, speed: 84, iq: 97, defense: 80 } },
      { id: "eishi-tsukasa", name: "Eishi Tsukasa", stats: { leadership: 84, power: 76, utility: 96, speed: 82, iq: 95, defense: 76 } },
    ],
  },
  {
    title: "Noragami",
    category: "Supernatural Shonen",
    era: "Golden Era (2000–2014)",
    characters: [
      { id: "yato", name: "Yato", stats: { leadership: 80, power: 91, utility: 82, speed: 94, iq: 84, defense: 84 }, dynamicDuos: [{ partnerId: "yukine", tier: "Linked" }, { partnerId: "hiyori-iki", tier: "Linked" }] },
      { id: "hiyori-iki", name: "Hiyori Iki", stats: { leadership: 78, power: 66, utility: 86, speed: 82, iq: 82, defense: 72 } },
      { id: "yukine", name: "Yukine", stats: { leadership: 72, power: 86, utility: 84, speed: 86, iq: 78, defense: 88 } },
      { id: "bishamon", name: "Bishamon", stats: { leadership: 93, power: 94, utility: 84, speed: 90, iq: 86, defense: 92 }, dynamicDuos: [{ partnerId: "kazuma-noragami", tier: "Iconic" }] },
      { id: "kazuma-noragami", name: "Kazuma", stats: { leadership: 84, power: 72, utility: 94, speed: 82, iq: 95, defense: 78 } },
      { id: "kofuku", name: "Kofuku", stats: { leadership: 64, power: 84, utility: 86, speed: 68, iq: 72, defense: 76 } },
      { id: "daikoku", name: "Daikoku", stats: { leadership: 82, power: 80, utility: 78, speed: 74, iq: 80, defense: 90 } },
      { id: "tenjin", name: "Tenjin", stats: { leadership: 88, power: 78, utility: 92, speed: 74, iq: 95, defense: 80 } },
      { id: "nora-noragami", name: "Nora", stats: { leadership: 60, power: 84, utility: 90, speed: 86, iq: 88, defense: 78 } },
      { id: "ebisu-noragami", name: "Ebisu", stats: { leadership: 88, power: 78, utility: 90, speed: 72, iq: 92, defense: 80 } },
    ],
  },
  {
    title: "Seraph of the End",
    category: "Dark Shonen",
    era: "Modern (2015+)",
    characters: [
      { id: "yuichiro-hyakuya", name: "Yuichiro Hyakuya", stats: { leadership: 84, power: 92, utility: 66, speed: 88, iq: 68, defense: 86 }, dynamicDuos: [{ partnerId: "mikaela-hyakuya", tier: "Dynamic" }], portraitHint: "Seraph Salt King form" },
      { id: "mikaela-hyakuya", name: "Mikaela Hyakuya", stats: { leadership: 78, power: 91, utility: 74, speed: 93, iq: 84, defense: 86 } },
      { id: "shinoa-hiragi", name: "Shinoa Hiragi", stats: { leadership: 90, power: 76, utility: 88, speed: 80, iq: 91, defense: 78 } },
      { id: "guren-ichinose", name: "Guren Ichinose", stats: { leadership: 94, power: 90, utility: 86, speed: 88, iq: 92, defense: 84 } },
      { id: "ferid-bathory", name: "Ferid Bathory", stats: { leadership: 78, power: 92, utility: 86, speed: 92, iq: 94, defense: 84 } },
      { id: "krul-tepes", name: "Krul Tepes", stats: { leadership: 92, power: 95, utility: 84, speed: 94, iq: 90, defense: 90 } },
      { id: "yoichi-saotome", name: "Yoichi Saotome", stats: { leadership: 68, power: 76, utility: 88, speed: 78, iq: 82, defense: 66 } },
      { id: "shiho-kimizuki", name: "Shiho Kimizuki", stats: { leadership: 76, power: 82, utility: 76, speed: 82, iq: 78, defense: 80 } },
      { id: "mitsuba-sangu", name: "Mitsuba Sangu", stats: { leadership: 78, power: 80, utility: 78, speed: 78, iq: 80, defense: 82 } },
      { id: "crowley-eusford", name: "Crowley Eusford", stats: { leadership: 80, power: 93, utility: 74, speed: 90, iq: 84, defense: 89 } },
    ],
  },
  {
    title: "Claymore",
    category: "Dark Shonen",
    era: "Golden Era (2000–2014)",
    characters: [
      { id: "clare-claymore", name: "Clare", stats: { leadership: 82, power: 91, utility: 76, speed: 95, iq: 86, defense: 84 }, dynamicDuos: [{ partnerId: "teresa-claymore", tier: "Dynamic" }], portraitHint: "Awakened Quicksword" },
      { id: "teresa-claymore", name: "Teresa", stats: { leadership: 88, power: 98, utility: 84, speed: 97, iq: 94, defense: 94 }, portraitHint: "Teresa of the Faint Smile Awakened" },
      { id: "miria-claymore", name: "Miria", stats: { leadership: 96, power: 88, utility: 86, speed: 96, iq: 94, defense: 82 } },
      { id: "raki-claymore", name: "Raki", stats: { leadership: 68, power: 68, utility: 76, speed: 72, iq: 74, defense: 68 } },
      { id: "priscilla-claymore", name: "Priscilla", stats: { leadership: 58, power: 98, utility: 72, speed: 95, iq: 76, defense: 95 } },
      { id: "irene-claymore", name: "Irene", stats: { leadership: 78, power: 88, utility: 76, speed: 97, iq: 88, defense: 78 } },
      { id: "helen-claymore", name: "Helen", stats: { leadership: 72, power: 84, utility: 82, speed: 82, iq: 76, defense: 84 } },
      { id: "deneve-claymore", name: "Deneve", stats: { leadership: 82, power: 82, utility: 84, speed: 80, iq: 84, defense: 93 } },
      { id: "galatea-claymore", name: "Galatea", stats: { leadership: 80, power: 86, utility: 95, speed: 82, iq: 93, defense: 88 } },
      { id: "isley-claymore", name: "Isley", stats: { leadership: 90, power: 96, utility: 82, speed: 90, iq: 90, defense: 94 } },
    ],
  },
  {
    title: "Zatch Bell!",
    category: "Supernatural Shonen",
    era: "Golden Era (2000–2014)",
    characters: [
      { id: "zatch-bell", name: "Zatch Bell", stats: { leadership: 90, power: 92, utility: 82, speed: 84, iq: 68, defense: 88 }, dynamicDuos: [{ partnerId: "kiyo-takamine", tier: "Dynamic" }], portraitHint: "Golden Book Bao Zakeruga" },
      { id: "kiyo-takamine", name: "Kiyo Takamine", stats: { leadership: 92, power: 40, utility: 92, speed: 62, iq: 98, defense: 58 } },
      { id: "brago", name: "Brago", stats: { leadership: 84, power: 95, utility: 78, speed: 86, iq: 86, defense: 90 } },
      { id: "tia-zatch", name: "Tia", stats: { leadership: 74, power: 70, utility: 96, speed: 74, iq: 80, defense: 92 } },
      { id: "kanchome", name: "Kanchome", stats: { leadership: 60, power: 68, utility: 94, speed: 72, iq: 70, defense: 74 } },
      { id: "umagon", name: "Ponygon (Umagon)", stats: { leadership: 64, power: 82, utility: 78, speed: 96, iq: 68, defense: 88 } },
      { id: "zeon-bell", name: "Zeno Bell", stats: { leadership: 82, power: 95, utility: 82, speed: 93, iq: 88, defense: 88 } },
      { id: "bari-zatch", name: "Bari", stats: { leadership: 78, power: 92, utility: 66, speed: 86, iq: 80, defense: 92 } },
      { id: "wonrei", name: "Wonrei", stats: { leadership: 80, power: 88, utility: 74, speed: 88, iq: 82, defense: 88 } },
      { id: "clear-note", name: "Clear Note", stats: { leadership: 66, power: 97, utility: 86, speed: 90, iq: 84, defense: 93 } },
    ],
  },
  {
    title: "Mashle: Magic and Muscles",
    category: "New-Gen Shonen",
    era: "Modern (2015+)",
    characters: [
      { id: "mash-burnedead", name: "Mash Burnedead", stats: { leadership: 80, power: 97, utility: 68, speed: 94, iq: 64, defense: 95 }, dynamicDuos: [{ partnerId: "lance-crown", tier: "Linked" }], portraitHint: "Unlimited Physical Mode" },
      { id: "lance-crown", name: "Lance Crown", stats: { leadership: 84, power: 88, utility: 86, speed: 82, iq: 93, defense: 84 } },
      { id: "dot-barrett", name: "Dot Barrett", stats: { leadership: 72, power: 88, utility: 72, speed: 78, iq: 72, defense: 82 } },
      { id: "finn-ames", name: "Finn Ames", stats: { leadership: 68, power: 48, utility: 92, speed: 74, iq: 80, defense: 70 } },
      { id: "lemon-irvine", name: "Lemon Irvine", stats: { leadership: 60, power: 54, utility: 80, speed: 66, iq: 74, defense: 66 } },
      { id: "rayne-ames", name: "Rayne Ames", stats: { leadership: 90, power: 93, utility: 84, speed: 88, iq: 90, defense: 88 } },
      { id: "wahlberg-baigan", name: "Wahlberg Baigan", stats: { leadership: 95, power: 96, utility: 92, speed: 84, iq: 94, defense: 90 } },
      { id: "innocent-zero", name: "Innocent Zero", stats: { leadership: 90, power: 98, utility: 95, speed: 90, iq: 94, defense: 93 } },
      { id: "abel-walker", name: "Abel Walker", stats: { leadership: 84, power: 84, utility: 90, speed: 78, iq: 88, defense: 80 } },
      { id: "abyss-razor", name: "Abyss Razor", stats: { leadership: 70, power: 84, utility: 78, speed: 94, iq: 82, defense: 78 } },
    ],
  },
  {
    title: "Undead Unluck",
    category: "New-Gen Shonen",
    era: "Modern (2015+)",
    characters: [
      { id: "andy-undead", name: "Andy", stats: { leadership: 84, power: 94, utility: 88, speed: 90, iq: 86, defense: 98 }, dynamicDuos: [{ partnerId: "fuuko-izumo", tier: "Dynamic" }], portraitHint: "Victor Undead Blood" },
      { id: "fuuko-izumo", name: "Fuuko Izumo", stats: { leadership: 93, power: 82, utility: 94, speed: 78, iq: 90, defense: 78 } },
      { id: "juiz-undead", name: "Juiz", stats: { leadership: 97, power: 92, utility: 94, speed: 88, iq: 95, defense: 88 } },
      { id: "shen-xiang", name: "Shen Xiang", stats: { leadership: 78, power: 88, utility: 88, speed: 91, iq: 88, defense: 82 } },
      { id: "billy-alfred", name: "Billy Alfred", stats: { leadership: 88, power: 91, utility: 94, speed: 86, iq: 93, defense: 86 } },
      { id: "rip-tristan", name: "Rip Tristan", stats: { leadership: 74, power: 86, utility: 88, speed: 93, iq: 86, defense: 78 } },
      { id: "gina-chamber", name: "Gina Chamber", stats: { leadership: 76, power: 84, utility: 90, speed: 78, iq: 82, defense: 91 } },
      { id: "victor-undead", name: "Victor", stats: { leadership: 86, power: 97, utility: 90, speed: 93, iq: 91, defense: 98 } },
      { id: "nico-vorgeil", name: "Nico Vorgeil", stats: { leadership: 80, power: 70, utility: 96, speed: 74, iq: 97, defense: 78 } },
      { id: "feng-kowloon", name: "Feng Kowloon", stats: { leadership: 68, power: 94, utility: 74, speed: 94, iq: 84, defense: 88 } },
    ],
  },
  {
    title: "Sakamoto Days",
    category: "New-Gen Shonen",
    era: "Modern (2015+)",
    characters: [
      { id: "taro-sakamoto", name: "Taro Sakamoto", stats: { leadership: 90, power: 95, utility: 92, speed: 95, iq: 93, defense: 92 }, dynamicDuos: [{ partnerId: "shin-asakura", tier: "Dynamic" }], portraitHint: "Prime Skinny Sakamoto" },
      { id: "shin-asakura", name: "Shin Asakura", stats: { leadership: 76, power: 80, utility: 92, speed: 88, iq: 88, defense: 78 } },
      { id: "lu-shaotang", name: "Lu Shaotang", stats: { leadership: 72, power: 78, utility: 74, speed: 84, iq: 72, defense: 76 } },
      { id: "yoichi-nagumo", name: "Yoichi Nagumo", stats: { leadership: 82, power: 92, utility: 94, speed: 95, iq: 95, defense: 86 } },
      { id: "shishiba", name: "Shishiba", stats: { leadership: 80, power: 91, utility: 80, speed: 90, iq: 88, defense: 86 } },
      { id: "osaragi", name: "Osaragi", stats: { leadership: 62, power: 92, utility: 66, speed: 91, iq: 70, defense: 86 } },
      { id: "kei-uzuki", name: "Kei Uzuki (Slur)", stats: { leadership: 92, power: 95, utility: 88, speed: 92, iq: 94, defense: 90 } },
      { id: "gaku-sakamoto", name: "Gaku", stats: { leadership: 68, power: 94, utility: 64, speed: 93, iq: 78, defense: 90 } },
      { id: "takamura-sakamoto", name: "Takamura (Order)", stats: { leadership: 70, power: 98, utility: 66, speed: 96, iq: 82, defense: 94 } },
      { id: "akira-akao", name: "Akira Akao", stats: { leadership: 70, power: 82, utility: 82, speed: 88, iq: 86, defense: 76 } },
    ],
  },
  {
    title: "Wind Breaker",
    category: "New-Gen Shonen",
    era: "Modern (2015+)",
    characters: [
      { id: "haruka-sakura", name: "Haruka Sakura", stats: { leadership: 84, power: 88, utility: 66, speed: 92, iq: 76, defense: 86 }, dynamicDuos: [{ partnerId: "hayato-suo", tier: "Linked" }] },
      { id: "hajime-umemiya", name: "Hajime Umemiya", stats: { leadership: 97, power: 93, utility: 84, speed: 86, iq: 84, defense: 92 } },
      { id: "hayato-suo", name: "Hayato Suo", stats: { leadership: 82, power: 84, utility: 86, speed: 91, iq: 92, defense: 84 } },
      { id: "akihiko-nirei", name: "Akihiko Nirei", stats: { leadership: 74, power: 35, utility: 90, speed: 62, iq: 89, defense: 54 } },
      { id: "kyotaro-sugishita", name: "Kyotaro Sugishita", stats: { leadership: 62, power: 90, utility: 52, speed: 82, iq: 64, defense: 89 } },
      { id: "toma-hiragi", name: "Toma Hiragi", stats: { leadership: 90, power: 89, utility: 76, speed: 82, iq: 84, defense: 89 } },
      { id: "ren-kaji", name: "Ren Kaji", stats: { leadership: 86, power: 88, utility: 72, speed: 86, iq: 80, defense: 86 } },
      { id: "jo-togame", name: "Jo Togame", stats: { leadership: 84, power: 89, utility: 74, speed: 86, iq: 82, defense: 88 } },
      { id: "choji-tomiyama", name: "Choji Tomiyama", stats: { leadership: 86, power: 87, utility: 68, speed: 94, iq: 76, defense: 82 } },
      { id: "tsubakino-tasuku", name: "Tasuku Tsubakino", stats: { leadership: 88, power: 88, utility: 82, speed: 88, iq: 85, defense: 85 } },
    ],
  },
];

// Assemble anime list & character list
const animeMap = new Map();

// 1. Original 385 characters
const originalChars = originalRaw.map((c) => {
  if (!animeMap.has(c.anime)) {
    const meta = ORIGINAL_ANIME_META[c.anime];
    if (!meta) throw new Error(`Missing metadata for original anime: ${c.anime}`);
    animeMap.set(c.anime, {
      id: slugify(c.anime),
      title: c.anime,
      category: meta.category,
      isShonen: meta.isShonen,
      era: meta.era,
      source: "original",
      characterCount: 0,
    });
  }
  animeMap.get(c.anime).characterCount += 1;

  const out = {
    id: c.id,
    name: c.name,
    anime: c.anime,
    imageUrl: `characters/${c.id}.webp`,
    source: "original",
    stats: { ...c.stats },
  };
  if (c.rarity) out.rarity = { ...c.rarity };
  if (c.dynamicDuos) {
    out.dynamicDuos = c.dynamicDuos.map((d) => ({
      partnerId: d.partnerId,
      tier: d.tier,
    }));
  }
  if (ORIGINAL_PORTRAIT_HINTS[c.id]) {
    out.portraitHint = ORIGINAL_PORTRAIT_HINTS[c.id];
  }
  return out;
});

// 2. Expanded 25 Shonen anime (250 characters)
const expandedChars = [];
for (const series of EXPANDED_SHONEN) {
  if (animeMap.has(series.title)) {
    throw new Error(`Duplicate anime title in expansion: ${series.title}`);
  }
  if (series.characters.length !== 10) {
    throw new Error(`Expanded series ${series.title} must have 10 characters, got ${series.characters.length}`);
  }
  animeMap.set(series.title, {
    id: slugify(series.title),
    title: series.title,
    category: series.category,
    isShonen: true,
    era: series.era,
    source: "expanded",
    characterCount: series.characters.length,
  });

  for (const c of series.characters) {
    const out = {
      id: c.id,
      name: c.name,
      anime: series.title,
      imageUrl: `characters/${c.id}.webp`,
      source: "expanded",
      stats: { ...c.stats },
    };
    if (c.rarity) out.rarity = { ...c.rarity };
    if (c.dynamicDuos) {
      out.dynamicDuos = c.dynamicDuos.map((d) => ({
        partnerId: d.partnerId,
        tier: d.tier,
      }));
    }
    if (c.portraitHint) out.portraitHint = c.portraitHint;
    expandedChars.push(out);
  }
}

const dataset = {
  version: "1.0.0",
  anime: [...animeMap.values()].sort((a, b) => a.title.localeCompare(b.title)),
  characters: [...originalChars, ...expandedChars],
};

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, JSON.stringify(dataset, null, 2) + "\n");
console.log(`Generated dataset.json: ${dataset.anime.length} anime, ${dataset.characters.length} characters (${originalChars.length} original + ${expandedChars.length} expanded).`);
