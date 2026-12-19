// Compiles poems/*.md into site/data/poems.json.
// Usage: node scripts/build.mjs
import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parsePoem, shapeProblems } from "../site/js/format.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "poems");
const files = (await readdir(dir)).filter((f) => /^\d+.*\.md$/.test(f)).sort();

const poems = [];
let warnings = 0;
for (const f of files) {
  const p = parsePoem(await readFile(join(dir, f), "utf8"), parseInt(f, 10));
  if (!p.roman.length) {
    console.warn(`! ${f}: no "# Roman" section — skipped`);
    warnings++;
    continue;
  }
  for (const msg of shapeProblems(p)) {
    console.warn(`! ${f}: ${msg}`);
    warnings++;
  }
  delete p.notify;
  poems.push(p);
}
poems.sort((a, b) => a.number - b.number);

const seen = new Set();
for (const p of poems) {
  if (seen.has(p.number)) console.warn(`! duplicate poem number ${p.number}`), warnings++;
  seen.add(p.number);
}

await mkdir(join(root, "site", "data"), { recursive: true });
await writeFile(
  join(root, "site", "data", "poems.json"),
  JSON.stringify({ built: new Date().toISOString(), poems })
);
console.log(`Built ${poems.length} poems${warnings ? `, ${warnings} warning(s)` : ""}.`);
