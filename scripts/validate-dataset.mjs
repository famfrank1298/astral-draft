// Placeholder dataset validator — expanded in feat/shonen-dataset
import fs from "node:fs";
import path from "node:path";

const dataPath = path.resolve("src/data/characters.json");
if (!fs.existsSync(dataPath)) {
  console.log("Dataset not yet generated — skipping validation in scaffold.");
  process.exit(0);
}
