// Собирает два проекта HyperFrames из src/: build/16x9 и build/9x16 (у каждого свой index.html и копия assets/).
// Запуск: node build.mjs. Перед ним: node tools/film_data.mjs (числа из демо-кабинета → src/data.json).
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync } from "node:fs";
import { PHRASES, CTA } from "./src/copy.mjs";
import { TIMING } from "./src/timing.mjs";

const here = new URL(".", import.meta.url);
const read = (p) => readFileSync(new URL(p, here), "utf8");
const D = JSON.parse(read("src/data.json"));
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");
const NB = " ";
const sum = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, NB); // полная сумма: 30 550 000

// детерминированный «случай» для декоративных мелочей
let seed = 20261123;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

const MONTHS_G = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const dm = (iso) => { const [, m, d] = iso.split("-").map(Number); return [d, MONTHS_G[m - 1]]; };
const range = (a, b) => { const [d1, m1] = dm(a), [d2, m2] = dm(b); return m1 === m2 ? `${d1}–${d2} ${m2}` : `${d1} ${m1} – ${d2} ${m2}`; };
const initials = (name) => name.split(" ").map((w) => w[0]).join("");

const galleryFiles = ["02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12", "13", "14", "16", "17", "18", "19", "20", "21", "22", "23", "24", "25", "26"].map((n) => `g${n}.jpg`);
const wave = () => Array.from({ length: 22 }, () => `<i style="height:${(25 + rnd() * 75).toFixed(0)}%"></i>`).join("");

const svcTop = D.svc.slice(0, 5);
const svcRest = D.svc.slice(5);
const SERIES = ["#3E60AA", "#B38A50", "#438D99", "#965447", "#5B4360", "#A7ACB8"];
const legend = [...svcTop.map((s, i) => [s.name, s.sum, SERIES[i]]), [`Остальные · ${svcRest.length}`, svcRest.reduce((n, s) => n + s.sum, 0), SERIES[5]]];

const card = (id, label, dot, num, sub, chip, cls = "") =>
  `<div class="kcard ${cls}" id="${id}"><div class="kl"><i class="dot ${dot}"></i>${label}</div>` +
  `<div class="kn"><span class="odo" data-to="${num}"></span><small>сум</small></div>` +
  `<div class="ks">${sub}</div>${chip ? `<div class="chip green">↗ +${chip}${NB}%</div>` : ""}<svg class="spark"></svg></div>`;

const sidePh = TIMING.phrases.filter((p) => !p.custom).map((p) =>
  `<div id="ph-${p.id}" class="ph ${p.place}${p.dark ? " dark" : ""}">${esc(PHRASES[p.id])}</div>`).join("\n");

const values = {
  ...Object.fromEntries(Object.entries(PHRASES).map(([k, v]) => [k, esc(v.replace("{daySum}", sum(D.day.revenue)).replace("{dayCount}", D.day.count))])),
  brandLetters: [..."Glow Data"].map((ch) => (ch === " " ? '<span class="sp"> </span>' : `<span>${ch}</span>`)).join(""),
  noteLines: Array.from({ length: 11 }, (_, i) => `<i style="width:${(38 + rnd() * 55).toFixed(0)}%;margin-left:${i % 3 === 0 ? 0 : (rnd() * 10).toFixed(0)}%"></i>`).join(""),
  galleryThumbs: galleryFiles.map((f) => `<img src="assets/img/${f}" alt="">`).join(""),
  nightThumbs: Array.from({ length: 96 }, (_, i) => `<img src="assets/img/${galleryFiles[(i * 7 + Math.floor(i / 24) * 5) % 24]}" alt="">`).join(""),
  wave1: wave(), wave2: wave(), wave3: wave(),
  calcKeys: ["C", "±", "%", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "0", "00", ",", "="].map((k) => `<i>${k}</i>`).join(""),
  weekStrip: [["пн", 16], ["вт", 17], ["ср", 18], ["чт", 19], ["пт", 20], ["сб", 21], ["вс", 22]].map(([d, n]) => `<div class="wd${n === 19 ? " on" : ""}"><span>${d}</span><b>${n}</b></div>`).join(""),
  todayRows: D.day.rows.map((r) => `<div class="rec${r.time === D.hero.time ? " hero" : ""}"${r.time === D.hero.time ? ' id="row-hero"' : ""}><div class="rt">${r.time}</div><div class="rn"><b>${esc(r.name)}</b><span>${esc(r.service)}</span></div></div>`).join(""),
  dayCount: D.day.count,
  heroName: esc(D.hero.name), heroTime: D.hero.time, heroService: esc(D.hero.service), heroFace: D.hero.face,
  heroPrep: esc(D.hero.prep), heroBatch: D.hero.batch, heroSeries: D.hero.series,
  heroAmount: sum(D.hero.paidFromAdvance), advBefore: sum(D.hero.advBefore),
  baName: esc(D.ba.name), baFace: D.ba.face,
  remindRows: [true, false].map((od) => {
    const rows = D.remind.filter((r) => r.overdue === od);
    return `<div class="rm-g${od ? " od" : ""}">${od ? "Срок прошёл" : "Пора написать"} <span>${rows.length}</span></div>` +
      rows.map((r, i) => `<div class="rm-r${od && i === 0 ? " first" : ""}"${od && i === 0 ? ' id="rmFirst"' : ""}><div class="rm-t"><b>${esc(r.name)}</b><span>${esc(r.text)}</span><em class="${od ? "od" : ""}">${range(r.from, r.to)}</em></div><div class="rm-c"><svg viewBox="0 0 24 24"><path d="M5 12.5 L10 17.5 L19 7"/></svg></div></div>`).join("");
  }).join(""),
  cash: sum(D.fin.cash), cashPrev: sum(D.fin.cashPrev), cashPct: D.fin.cashPct,
  wallCards:
    card("k-cash", "Касса", "navy", D.fin.cash, "Пришло деньгами минус возвраты", D.fin.cashPct, "main") +
    `<div class="krow">` +
    card("k-rev", "Выручка", "teal", D.fin.revenue, "Услуги оказаны, оплачены или&nbsp;нет", D.fin.revenuePct) +
    card("k-mar", "Остаток после затрат", "green", D.fin.margin, "Выручка минус препараты", D.fin.marginPct) +
    card("k-adv", "Авансы клиентов", "blue", D.fin.advances, "Оплачено вперёд", 0) +
    card("k-debt", "Долги клиентов", "red", D.fin.debts, "Клиенты должны за&nbsp;услуги", 0) + `</div>`,
  yearBars: D.months.map((m, i) => {
    const lab = i === 0 || i === 10 ? `<span class="bv" id="${i === 0 ? "bvDec" : "bvOct"}">${sum(m.cash)}</span>` : "";
    return `<div class="bar${i === 11 ? " part" : ""}" data-v="${m.cash}">${lab}<i></i><em>${i === 11 ? "1–19 ноя" : m.label}</em></div>`;
  }).join(""),
  svc0: sum(svcTop[0].sum), svc0Name: esc(svcTop[0].name.toLowerCase()),
  legendRows: legend.map(([n, v, c], i) => `<div class="lg" data-i="${i}"><i style="background:${c}"></i><b>${esc(n)}</b><span>${sum(v)}<small> сум</small></span></div>`).join(""),
  advances: sum(D.fin.advances), debts: sum(D.fin.debts),
  holderRows: D.fin.holders.map((h) => `<div class="hl"><span>${esc(h.name)}</span><b>${sum(h.sum)}</b></div>`).join(""),
  debtorRows: D.fin.debtors.map((h) => `<div class="hl"><span>${esc(h.name)}</span><b>${sum(h.sum)}</b></div>`).join(""),
  daySum: sum(D.day.revenue),
  contact: esc(CTA.contact || ""), privacy: esc(CTA.privacy || ""),
  sidePhrases: sidePh,
};

let markup = read("src/markup.html").replace(/\{\{(\w+)\}\}/g, (_, k) => {
  if (!(k in values)) throw new Error(`Нет значения для {{${k}}}`);
  return values[k];
});

const css = read("src/film.css");
const DATA = {
  ...D,
  legend, series: SERIES,
  hasContact: Boolean(CTA.contact), hasPrivacy: Boolean(CTA.privacy),
};

const formats = { h: { dir: "16x9", w: 1920, h: 1080 }, v: { dir: "9x16", w: 1080, h: 1920 } };
function emit(dir, html) {
  const out = new URL(`build/${dir}/`, here);
  mkdirSync(out, { recursive: true });
  writeFileSync(new URL("index.html", out), html);
  const [w, h] = [Number(html.match(/data-width="(\d+)"/)[1]), Number(html.match(/data-height="(\d+)"/)[1])];
  writeFileSync(new URL("hyperframes.json", out), JSON.stringify({ width: w, height: h, fps: 30 }));
  for (const sub of ["fonts", "img", "js"]) cpSync(new URL(`assets/${sub}/`, here), new URL(`assets/${sub}/`, out), { recursive: true });
  const wav = new URL("assets/audio/soundtrack.wav", here);
  if (existsSync(wav)) { mkdirSync(new URL("assets/audio/", out), { recursive: true }); cpSync(wav, new URL("assets/audio/soundtrack.wav", out)); }
}

const script = ["src/lib.js", "src/acts/a1-night.js", "src/acts/a3-day.js", "src/acts/a4-money.js", "src/acts/a5-end.js", "src/acts/main.js"].map(read).join("\n");
function page(fmt) {
  const { w, h, dir } = formats[fmt];
  return `<!doctype html>
<!-- Собрано build.mjs из src/. Правьте src/, а не этот файл. -->
<html lang="ru" class="fmt-${fmt}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=${w},height=${h}">
<title>Glow Data — промо ${dir}</title>
<script src="assets/js/gsap.min.js"></script>
<style>
${css}
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${TIMING.total}" data-width="${w}" data-height="${h}">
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
for (const fmt of Object.keys(formats)) emit(formats[fmt].dir, page(fmt));
writeFileSync(new URL("audio/cues.json", here), JSON.stringify(TIMING, null, 2));
console.log("Собрано: build/16x9, build/9x16");
