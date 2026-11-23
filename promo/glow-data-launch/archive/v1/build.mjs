// Собирает композиции HyperFrames из src/: index.html (16:9) и vertical.html (9:16).
// Запуск: node build.mjs — пишет build/16x9 и build/9x16 (у каждого свой index.html и копия assets/).
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, existsSync } from "node:fs";
import { COPY, CTA } from "./src/copy.mjs";
import { TIMING } from "./src/timing.mjs";

const here = new URL(".", import.meta.url);
const read = (p) => readFileSync(new URL(p, here), "utf8");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");

const letters = (word) => [...word].map((ch) => (ch === " " ? '<span class="sp"> </span>' : `<span>${esc(ch)}</span>`)).join("");
const values = {
  ...Object.fromEntries(Object.entries(COPY).map(([k, v]) => [k, esc(v)])),
  brandLetters: letters(COPY.brand),
  ctaQuestion: esc(CTA.question),
  ctaAction: esc(CTA.action),
  ctaContact: esc(CTA.contact || ""),
};

let markup = read("src/markup.html").replace(/\{\{(\w+)\}\}/g, (_, k) => {
  if (!(k in values)) throw new Error(`Нет текста для {{${k}}} в src/copy.mjs`);
  return values[k];
});

const css = read("src/film.css");
const DATA = {
  // Всё — из docs/demo-data (вымышленный кабинет). Сотни тысяч сум, нарастающим итогом по дням 1–19 ноября.
  nov: [0, 44, 47, 50, 65, 83, 104, 104, 104, 156, 160, 174, 193, 227, 227, 247, 256, 282, 333], // выручка, demo-summary cur.days.cumRevenue
  oct: [34, 68, 71, 71, 81, 86, 113, 156, 158, 167, 167, 183, 194, 224, 243, 250, 258, 258, 262], // выручка октября, те же дни
  cash: [0, 44, 50, 54, 62, 80, 101, 101, 101, 150, 154, 160, 180, 214, 214, 262, 272, 272, 306], // касса, cur.days.cumCash
  margin: [0, 27, 30, 33, 44, 55, 70, 70, 70, 102, 106, 118, 130, 152, 152, 165, 173, 189, 224], // выручка − списанные препараты
  // выручка по месяцам, млн сум (demo-summary months[].revenue); ноябрь — по 23-е число
  months: [["Дек", 19.4], ["Янв", 18.85], ["Фев", 25.2], ["Мар", 25.4], ["Апр", 27.3], ["Май", 30.3], ["Июн", 25.05], ["Июл", 31.05], ["Авг", 36.7], ["Сен", 39.7], ["Окт", 48.0], ["Ноя", 36.45]],
  // услуги за год, млн сум (demo-summary services.year)
  services: [["Ботулинотерапия", 137.4, 38, "#3E60AA"], ["Контурная пластика губ", 87.65, 24, "#B38A50"], ["Мезотерапия", 56.8, 16, "#438D99"], ["Пилинг", 34.1, 9, "#965447"], ["Чистка лица", 33.35, 9, "#608565"]],
  hasContact: Boolean(CTA.contact),
};

const formats = {
  h: { dir: "16x9", w: 1920, h: 1080 },
  v: { dir: "9x16", w: 1080, h: 1920 },
};
// Каждый формат — свой проект HyperFrames в build/<папка>/ с копией assets/.
function emit(dir, html, withAudio) {
  const out = new URL(`build/${dir}/`, here);
  mkdirSync(out, { recursive: true });
  writeFileSync(new URL("index.html", out), html);
  writeFileSync(new URL("hyperframes.json", out), JSON.stringify({ width: Number(html.match(/data-width="(\d+)"/)[1]), height: Number(html.match(/data-height="(\d+)"/)[1]), fps: 30 }));
  for (const sub of ["fonts", "img", "js"]) cpSync(new URL(`assets/${sub}/`, here), new URL(`assets/${sub}/`, out), { recursive: true });
  const wav = new URL("assets/audio/soundtrack.wav", here);
  if (withAudio && existsSync(wav)) { mkdirSync(new URL("assets/audio/", out), { recursive: true }); cpSync(wav, new URL("assets/audio/soundtrack.wav", out)); }
}

function page(fmt, script, dur, file, title) {
  const { w, h } = formats[fmt];
  return `<!doctype html>
<!-- Собрано build.mjs из src/. Правьте src/, а не этот файл. -->
<html lang="ru" class="fmt-${fmt}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=${w},height=${h}">
<title>${title}</title>
<script src="assets/js/gsap.min.js"></script>
<style>
${css}
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${dur}" data-width="${w}" data-height="${h}">
${markup}
</div>
<script>
window.FMT = "${fmt}";
window.TIMING = ${JSON.stringify(TIMING)};
window.DATA = ${JSON.stringify(DATA)};
</script>
<script>
${script}
</script>
</body>
</html>
`;
}

const lib = read("src/lib.js");
const film = lib + "\n" + read("src/film.js");
for (const [fmt, f] of Object.entries(formats)) {
  emit(f.dir, page(fmt, film, TIMING.total, f.dir, `Glow Data — промо ${f.dir}`), true);
}
writeFileSync(new URL("audio/cues.json", here), JSON.stringify(TIMING, null, 2));

console.log("Собрано: build/16x9, build/9x16");
