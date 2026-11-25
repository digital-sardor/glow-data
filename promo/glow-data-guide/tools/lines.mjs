// Фразы диктора из script.md → voice/lines/ch<N>.json (по главам) и voice/lines/all.json.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const ROOT = new URL("..", import.meta.url).pathname;
const md = readFileSync(ROOT + "script.md", "utf8");
const out = {}; let ch = null;
for (const line of md.split("\n")) {
  const h = line.match(/^## (\d+) · /); if (h) { ch = h[1]; out[ch] = []; continue; }
  const m = line.match(/^- `([\w-]+)`.*?VO: (.+?)(?: · Д:|$)/);
  if (m && ch != null) out[ch].push({ id: m[1], text: m[2].trim(), plate: (line.match(/Ш: (.+?) · VO/) || [])[1] || null });
}
mkdirSync(ROOT + "voice/lines", { recursive: true });
let words = 0;
for (const [c, ls] of Object.entries(out)) { writeFileSync(ROOT + `voice/lines/ch${c}.json`, JSON.stringify(ls, null, 1)); words += ls.reduce((n, l) => n + l.text.split(/\s+/).length, 0); }
writeFileSync(ROOT + "voice/lines/all.json", JSON.stringify(out, null, 1));
console.log(Object.entries(out).map(([c, l]) => `гл.${c}: ${l.length} фраз, ${l.reduce((n, x) => n + x.text.split(/\s+/).length, 0)} слов`).join("\n") + `\nвсего слов: ${words}, оценка ${(words / 140).toFixed(1)} мин речи`);
