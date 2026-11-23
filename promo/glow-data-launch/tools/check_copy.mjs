// Проверка надписей: node tools/check_copy.mjs
// 1) каждая фраза на экране не меньше 1,2 с + 0,25 с на слово;
// 2) нет запрещённых слов и восклицаний;
// 3) суммы целиком: без «млн», без запятых и точек внутри чисел.
import fs from "node:fs";
import { PHRASES } from "../src/copy.mjs";
import { TIMING } from "../src/timing.mjs";

const data = JSON.parse(fs.readFileSync(new URL("../src/data.json", import.meta.url)));
const fill = (s) => s.replace("{daySum}", String(data.day.revenue)).replace("{dayCount}", String(data.day.count));
const BAD = [/платформ/i, /решени/i, /функционал/i, /!/, /млн/i, /\d[,.]\d/];
let bad = 0;
for (const p of TIMING.phrases) {
  const text = fill(PHRASES[p.id] || "");
  const words = text.replace(/[—–…«»]/g, " ").split(/\s+/).filter(Boolean).length;
  const need = 1.2 + 0.25 * words;
  const have = +(p.out - p.in).toFixed(2);
  const errs = [];
  if (have < need) errs.push(`мало времени: ${have} с, нужно ${need.toFixed(2)} с`);
  for (const r of BAD) if (r.test(text)) errs.push(`запрещено: ${r}`);
  if (errs.length) bad++;
  console.log(`${errs.length ? "✗" : "✓"} ${p.id} ${p.in.toFixed(2)}–${p.out.toFixed(2)} «${text.replace(/\n/g, " ")}» ${errs.join("; ")}`);
}
console.log(bad ? `Ошибок: ${bad}` : "Все надписи в порядке.");
process.exit(bad ? 1 : 0);
