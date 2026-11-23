/* Glow Data — промо. Один таймлайн на весь ролик; время событий совпадает с src/timing.mjs (шумы). */
const tl = gsap.timeline({ paused: true });
const D = window.DATA;
const IN = "expo.out", OUT = "power3.in", CAM = "power2.inOut";

/* ---------- подготовка: слова, графики, размеры (до любых твинов) ---------- */
$$(".line, .sub-line").forEach(splitWords);
$$(".cta .q").forEach(splitWords);

// сплайны карточек
const sparks = {};
for (const svg of $$(".k-spark")) {
  const key = svg.dataset.series;
  const vals = { rev: D.nov, cash: D.cash, margin: D.margin }[key];
  const p = sparkPaths(svg, vals, { top: 0.12, bottom: 0.92 });
  $(".ln", svg).setAttribute("d", p.line);
  $(".area", svg).setAttribute("d", p.area);
  const tip = $(".tip", svg); tip.setAttribute("cx", p.pts.at(-1)[0] - 10); tip.setAttribute("cy", p.pts.at(-1)[1]);
  sparks[key] = { svg, len: $(".ln", svg).getTotalLength(), ...p };
}
{ // мини-сплайн в телефоне
  const svg = $(".mini-spark"); const r = svg.getBoundingClientRect();
  const p = sparkPaths(svg, D.nov, { top: 0.1, bottom: 0.95 });
  $(".ln", svg).setAttribute("d", p.line); $(".area", svg).setAttribute("d", p.area);
}
// большой график: ноябрь против октября
const bc = (() => {
  const svg = $("#big-chart");
  const r = svg.getBoundingClientRect(), w = r.width, h = r.height;
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  const max = 360, X = (i) => (i / 18) * w, Y = (v) => h - 8 - (v / max) * (h - 30);
  const g = $(".grid", svg);
  for (const v of [100, 200, 300]) {
    const y = Y(v);
    g.insertAdjacentHTML("beforeend", `<line x1="0" x2="${w}" y1="${y}" y2="${y}"/><text x="0" y="${y - 10}" font-size="${isV ? 18 : 20}" font-weight="650" fill="#9AA3B0">${v / 10} млн</text>`);
  }
  const cur = smoothPath(D.nov.map((v, i) => [X(i), Y(v)]));
  const prev = smoothPath(D.oct.map((v, i) => [X(i), Y(v)]));
  $("#bc-line").setAttribute("d", cur);
  $("#bc-prev").setAttribute("d", prev);
  $("#bc-area").setAttribute("d", `${cur} L${w},${h} L0,${h} Z`);
  const tip = $("#bc-tip"); tip.setAttribute("cx", X(18)); tip.setAttribute("cy", Y(D.nov[18]));
  return { len: $("#bc-line").getTotalLength(), plen: $("#bc-prev").getTotalLength(), w, h };
})();
// столбцы года
{
  const box = $("#bars"), max = 48, hMax = box.getBoundingClientRect().height - (isV ? 70 : 84);
  const pal = ["#BFCDF5", "#A9BEFF", "#93AAF0", "#7D96E6", "#6F8FE8", "#5878D2", "#4A69C4", "#3E5CB8", "#3451AD", "#2A49A6", "#1B3788"];
  const sorted = D.months.map((m) => m[1]).slice().sort((a, b) => a - b);
  D.months.forEach(([label, v], i) => {
    const rank = sorted.indexOf(v) / (sorted.length - 1);
    const c = pal[Math.round(rank * (pal.length - 1))];
    const best = v === max, part = i === D.months.length - 1;
    const bg = best ? "linear-gradient(180deg,#6F8FE8 0%,#2347A8 55%,#1B3788 100%)"
      : part ? "linear-gradient(180deg,rgba(169,190,255,.55),rgba(169,190,255,.25))"
      : `linear-gradient(180deg, ${c}CC 0%, ${c} 100%)`;
    box.insertAdjacentHTML("beforeend", `<div class="bar-col${best ? " best" : ""}${part ? " part" : ""}"><span class="v">${fmtMln(v, 1)}</span><div class="b" style="height:${(v / max) * hMax}px;background:${bg}"></div><span class="m">${part ? label + "*" : label}</span></div>`);
  });
}
// услуги
{
  const box = $("#svc"), max = D.services[0][1];
  for (const [name, v, pc, c] of D.services) {
    box.insertAdjacentHTML("beforeend", `<div class="svc-row"><div class="n"><i class="k-dot" style="--c:${c}"></i>${name}</div><div class="t"><div class="f" style="width:${(v / max) * 100}%;background:linear-gradient(90deg, ${c}55, ${c})"></div></div><div class="val">${fmtMln(v, 1)} <small>млн</small></div></div>`);
  }
}

// телефон: центр строки Дилнозы, касания
const phone = $("#phone");
const pr = phone.getBoundingClientRect();
const rel = (el) => { const r = el.getBoundingClientRect(); return { x: r.left - pr.left, y: r.top - pr.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; };
const rowD = rel($("#row-dilnoza"));
const tick1 = rel($("#rem-1 .tick"));
const finTile = rel($(".fin-tile"));
const REMIND_DX = isV ? 0 : 300 - 1180;   // телефон уезжает влево в сцене «кому написать»

// лист закрытия: геометрия
const sheet = $("#sheet");
const sr = sheet.getBoundingClientRect();
const ghost = $("#row-ghost");
Object.assign(ghost.style, { left: sr.left + "px", top: sr.top + "px", width: sr.width + "px", height: sr.height + "px" });
const sPos = (sel) => { const r = $(sel).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
const fBefore = sPos("#shot-before"), fAfter = sPos("#shot-after"), fChip = sPos("#pay-chip"), fBtn = sPos("#btn-close");

/* ---------- помощники движения ---------- */
function wordsIn(sel, t, { stagger = 0.07, dur = 0.55, y = 26 } = {}) {
  const el = typeof sel === "string" ? $(sel) : sel;
  tl.set(el, { opacity: 1 }, t);
  tl.fromTo($$(".w", el), { opacity: 0, y, filter: "blur(10px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: dur, ease: IN, stagger, immediateRender: false }, t);
}
function lineOut(sel, t, dur = 0.35) {
  tl.to(sel, { opacity: 0, y: -14, filter: "blur(10px)", duration: dur, ease: OUT }, t);
}
function tap(finger, x, y, tIn, tTap) {
  tl.fromTo(finger, { x: x + 90, y: y + 140, opacity: 0, scale: 1.1 }, { x, y, opacity: 1, scale: 1, duration: tTap - tIn - 0.05, ease: "power2.out", immediateRender: false }, tIn);
  tl.to(finger, { scale: 0.82, duration: 0.08, ease: "power2.in" }, tTap - 0.05);
  tl.to(finger, { scale: 1, duration: 0.18, ease: "power2.out" }, tTap + 0.05);
}
function pop(sel, t, { from = 0.9, y = 30, dur = 0.7 } = {}) {
  tl.fromTo(sel, { opacity: 0, scale: from, y }, { opacity: 1, scale: 1, y: 0, duration: dur, ease: IN, immediateRender: false }, t);
}
function drawLine(path, len, t, dur, ease = "power2.inOut") {
  tl.set(path, { strokeDasharray: len, strokeDashoffset: len }, 0);
  tl.to(path, { strokeDashoffset: 0, duration: dur, ease }, t);
}

/* ---------- фон: свет плывёт по дню ---------- */
const G = $("#ground");
tl.set(G, { "--ax": "16%", "--ay": "10%", "--ac": "rgba(220,228,249,0.9)", "--bx": "88%", "--by": "92%", "--bc": "rgba(240,228,212,0.7)" }, 0);
tl.to(G, { "--ax": "30%", "--ay": "6%", duration: 12, ease: "none" }, 0);
// утро: холодный свет слева сверху
tl.to(G, { "--ax": "10%", "--ay": "4%", "--ac": "rgba(214,224,250,0.95)", "--bc": "rgba(240,228,212,0.45)", duration: 3, ease: CAM }, 16.4);
// день: тёплый свет переходит наверх справа
tl.to(G, { "--ax": "82%", "--ay": "8%", "--ac": "rgba(244,230,210,0.85)", "--bx": "8%", "--by": "92%", "--bc": "rgba(220,228,249,0.75)", duration: 12, ease: "sine.inOut" }, 21.6);
// деньги: прохладный, дорогой свет
tl.to(G, { "--ax": "86%", "--ay": "4%", "--ac": "rgba(214,224,250,1)", "--bx": "6%", "--by": "96%", "--bc": "rgba(214,236,232,0.8)", duration: 4, ease: CAM }, 41.6);

/* =====================================================================
   1. Крючок и хаос (0–12)
   ===================================================================== */
const CH = {
  st1: [-8, 0.86], st2: [6, 0.86], st3: [5, 0.86], st4: [-4, 0.86], st5: [9, 0.86], st6: [-6, 0.86],
  "obj-note": [-6, 1], "obj-chat": [4, 1], "obj-gallery": [-3, 1],
  "obj-debt1": [6, 1], "obj-debt2": [-5, 1], "obj-debt3": [3, 1], "obj-calc": [-7, 1],
};
const LATE = ["obj-debt1", "obj-debt2", "obj-debt3", "obj-calc"];
for (const [id, [rot, sc]] of Object.entries(CH)) {
  const late = LATE.includes(id);
  tl.set("#" + id, { rotation: rot, scale: sc, opacity: late ? 0 : (id.startsWith("st") ? 0.75 : 0.92) }, 0);
}
tl.set("#band", { opacity: 1 }, 0);
// камера медленно дышит вперёд весь хаос
tl.fromTo("#chaos-cam", { scale: 1 }, { scale: 1.06, duration: 11.4, ease: "none" }, 0);
// дальние фото чуть плывут — живой стол
for (const [i, id] of Object.keys(CH).filter((k) => k.startsWith("st")).entries()) {
  tl.to("#" + id, { y: (i % 2 ? -1 : 1) * (18 + (i % 3) * 8), duration: 11.3, ease: "sine.inOut" }, 0);
}
// крючок: первая строка уже стоит, «две смены» входит по словам
tl.set("#hook", { opacity: 1 }, 0);
tl.set($$("#hook .row2 .w"), { opacity: 0 }, 0);
tl.fromTo($$("#hook .row2 .w"), { opacity: 0, y: 40, filter: "blur(14px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.6, ease: IN, stagger: 0.15, immediateRender: false }, 0.6);
lineOut("#hook", 3.4);

const focus = (id, t, dx, dy) => {
  tl.to("#" + id, { scale: 1.12, x: dx, y: dy, opacity: 1, duration: 0.7, ease: IN }, t);
};
const unfocus = (id, t, dx, dy) => {
  tl.to("#" + id, { scale: 1, x: 0, y: 0, opacity: 0.5, duration: 0.6, ease: CAM }, t);
};
const dimAll = (t, except) => {
  const ids = ["obj-note", "obj-chat", "obj-gallery"].filter((i) => !except.includes(i));
  tl.to(ids.map((i) => "#" + i), { opacity: 0.42, duration: 0.6, ease: CAM }, t);
};
// 1) записи — в блокноте
dimAll(3.6, ["obj-note"]);
focus("obj-note", 3.6, isV ? 30 : 60, isV ? 20 : 10);
wordsIn("#chaos1", 3.8);
lineOut("#chaos1", 6.05);
// 2) фото — где-то в галерее
unfocus("obj-note", 6.2, isV ? 30 : 60, isV ? 20 : 10);
focus("obj-gallery", 6.25, isV ? 20 : -60, isV ? -30 : -30);
tl.to(".gal-grid", { y: -40, duration: 2.6, ease: "power1.inOut" }, 6.3);
wordsIn("#chaos2", 6.4);
lineOut("#chaos2", 8.7);
// 3) долги — в голове: стикеры и калькулятор влетают
unfocus("obj-gallery", 8.85, isV ? 20 : -60, isV ? -30 : -30);
tl.to("#obj-chat", { opacity: 0.42, duration: 0.5 }, 8.85);
[["obj-debt1", 9.0, -260], ["obj-debt2", 9.15, 220], ["obj-debt3", 9.3, -200], ["obj-calc", 9.45, 260]].forEach(([id, t, dx]) => {
  const [rot] = CH[id];
  tl.fromTo("#" + id, { opacity: 0, scale: 1.5, rotation: rot + (dx > 0 ? 14 : -14), x: dx * 0.4, y: -120 },
    { opacity: 1, scale: 1.04, rotation: rot, x: 0, y: 0, duration: 0.55, ease: "power4.out", immediateRender: false }, t);
});
wordsIn("#chaos3", 9.0);
lineOut("#chaos3", 11.4);
// всё всасывается в светящуюся точку
const cx = FW / 2, cy = FH / 2;
Object.keys(CH).forEach((id, i) => {
  const el = $("#" + id);
  const dx = cx - (el.offsetLeft + el.offsetWidth / 2), dy = cy - (el.offsetTop + el.offsetHeight / 2);
  tl.to(el, { x: dx, y: dy, scale: 0.04, rotation: `+=${(i % 2 ? 1 : -1) * 40}`, opacity: 0, filter: "blur(6px)", duration: 0.55, ease: "power3.in" }, 11.45 + (i % 5) * 0.03);
});
tl.to("#band", { opacity: 0, duration: 0.3 }, 11.5);
tl.fromTo("#dot", { opacity: 0, scale: 0.2 }, { opacity: 1, scale: 1, duration: 0.35, ease: IN, immediateRender: false }, 11.6);
tl.fromTo("#glow", { opacity: 0, scale: 0.08 }, { opacity: 0.8, scale: 0.12, duration: 0.4, ease: "power2.in", immediateRender: false }, 11.6);
// вспышка на сильную долю 12,0
tl.to("#flash", { opacity: 0.95, duration: 0.06, ease: "none" }, 11.96);
tl.to("#flash", { opacity: 0, duration: 0.9, ease: "power2.out" }, 12.04);
tl.to("#dot", { opacity: 0, scale: 3, duration: 0.3 }, 12.0);

/* =====================================================================
   2. Название (12–16.8)
   ===================================================================== */
tl.fromTo("#glow", { opacity: 0.8, scale: 0.12 }, { opacity: 1, scale: 1, duration: 1.2, ease: IN, immediateRender: false }, 12.0);
tl.fromTo("#core", { opacity: 0, scale: 0.3 }, { opacity: 0.9, scale: 1, duration: 1.0, ease: IN, immediateRender: false }, 12.0);
const markL = $$("#mark span:not(.sp)");
tl.fromTo(markL, { opacity: 0, y: 50, filter: "blur(18px)", scale: 1.08 }, { opacity: 1, y: 0, filter: "blur(0px)", scale: 1, duration: 0.8, ease: IN, stagger: { each: 0.06, from: "center" }, immediateRender: false }, 12.15);
wordsIn("#brand-line", 13.1, { stagger: 0.08 });
tl.to("#core", { opacity: 0.55, duration: 2, ease: "sine.inOut" }, 13.2);
tl.to(markL, { opacity: 0, y: -20, filter: "blur(12px)", duration: 0.4, ease: OUT, stagger: { each: 0.025, from: "edges" } }, 15.95);
lineOut("#brand-line", 16.0);
// свет сжимается и уходит в телефон
const phC = { x: pr.left + pr.width / 2 - FW / 2, y: pr.top + 520 - FH / 2 };
tl.to(["#glow", "#core"], { x: phC.x, y: phC.y, scale: 0.36, duration: 0.8, ease: CAM }, 16.1);
tl.to(["#glow", "#core"], { opacity: 0, duration: 0.6, ease: "power2.in" }, 16.6);

/* =====================================================================
   3. День (16.8–21.6)
   ===================================================================== */
tl.set("#scr-today", { opacity: 1 }, 0);
tl.fromTo(phone, { y: 260, opacity: 0, scale: 0.94 }, { y: 0, opacity: 1, scale: 1, duration: 1.0, ease: IN, immediateRender: false }, 16.5);
tl.fromTo($$("#scr-today .row"), { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.5, ease: IN, stagger: 0.12, immediateRender: false }, 17.15);
wordsIn("#dayA", 17.0, { y: 40 });
if (isV) { lineOut("#dayA", 18.45, 0.3); wordsIn("#dayB", 18.7); }
else wordsIn("#dayB", 18.4);
// касание записи Дилнозы
tap("#finger", rowD.cx, rowD.cy, 19.7, 20.4);
tl.to("#row-dilnoza", { backgroundColor: "#2347A8", duration: 0.12 }, 20.42);
tl.to($$("#row-dilnoza time, #row-dilnoza b, #row-dilnoza span"), { color: "#FFFFFF", duration: 0.12 }, 20.42);
tl.to("#finger", { opacity: 0, duration: 0.25 }, 20.6);
// наезд на строку
const PUSH = 1.3;
tl.set(phone, { transformOrigin: `${rowD.x + rowD.w / 2}px ${rowD.y + rowD.h / 2}px` }, 20.5);
tl.to(phone, { scale: PUSH, duration: 0.85, ease: CAM }, 20.55);
lineOut(["#dayA", "#dayB"], 21.0);
// строка становится листом закрытия
const ox = rowD.x + rowD.w / 2, oy = rowD.y + rowD.h / 2;
const rowL = pr.left + ox + (rowD.x - ox) * PUSH, rowT = pr.top + oy + (rowD.y - oy) * PUSH;
tl.set(ghost, { x: rowL - sr.left, y: rowT - sr.top, scaleX: (rowD.w * PUSH) / sr.width, scaleY: (rowD.h * PUSH) / sr.height, opacity: 1 }, 21.38);
tl.to(phone, { opacity: 0, duration: 0.3, ease: "power2.in" }, 21.4);
tl.to(ghost, { x: 0, y: 0, scaleX: 1, scaleY: 1, duration: 0.55, ease: "expo.inOut" }, 21.4);
tl.to(ghost, { backgroundColor: "#FFFFFF", duration: 0.25, ease: "none" }, 21.7);
tl.set(sheet, { opacity: 1 }, 21.92);
tl.set(ghost, { opacity: 0 }, 21.95);
tl.fromTo($$("#sheet > :not(#done)"), { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.5, ease: IN, stagger: 0.05, immediateRender: false }, 21.92);
tl.set("#done", { opacity: 0 }, 21.92);

/* =====================================================================
   5. Закрытие приёма (21.6–31.2)
   ===================================================================== */
wordsIn("#closeA", 22.2);
const shutter = (shot, t) => {
  tl.set(`${shot} .flash`, { opacity: 1 }, t);
  tl.set(`${shot} img`, { opacity: 1 }, t);
  tl.set(`${shot} .cam-ico`, { opacity: 0 }, t);
  tl.set(shot, { borderStyle: "solid", borderColor: "#E3E6EB", borderWidth: 1 }, t);
  tl.to(`${shot} .flash`, { opacity: 0, duration: 0.45, ease: "power2.out" }, t + 0.03);
  tl.fromTo(`${shot} img`, { scale: 1.08 }, { scale: 1, duration: 0.7, ease: IN, immediateRender: false }, t);
};
tap("#finger2", fBefore.x, fBefore.y, 22.45, 22.95);
shutter("#shot-before", 22.97);
tap("#finger2", fAfter.x, fAfter.y, 23.45, 23.95);
shutter("#shot-after", 23.97);
tl.to("#finger2", { opacity: 0, duration: 0.25 }, 24.25);
// препарат: строка подсвечивается, в партии 5 → 4
tl.fromTo("#sec-prep", { backgroundColor: "rgba(238,242,252,0)" }, { backgroundColor: "rgba(238,242,252,1)", duration: 0.3, immediateRender: false }, 24.6);
tl.to("#sec-prep .roll-n b", { yPercent: -100, duration: 0.45, ease: "expo.inOut" }, 24.85);
tl.to("#sec-prep", { backgroundColor: "rgba(238,242,252,0)", duration: 0.5 }, 25.5);
// оплата из аванса: 2 000 000 → 1 000 000
tap("#finger2", fChip.x, fChip.y, 25.4, 25.9);
tl.to("#pay-chip", { backgroundColor: "#2347A8", color: "#FFFFFF", duration: 0.15 }, 25.92);
counter(tl, $("#adv-num"), 2000000, 1000000, 26.0, 0.7, (v) => fmtSum(Math.round(v / 1000) * 1000));
// завершить приём
tl.to("#finger2", { x: fBtn.x, y: fBtn.y, duration: 0.6, ease: "power2.inOut" }, 26.75);
tl.to("#finger2", { scale: 0.82, duration: 0.08 }, 27.35);
tl.to("#finger2", { scale: 1, duration: 0.18 }, 27.45);
tl.to("#btn-close", { scale: 0.97, duration: 0.08 }, 27.38);
tl.to("#btn-close", { opacity: 0, scale: 1, duration: 0.2 }, 27.48);
tl.fromTo("#done", { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1, duration: 0.5, ease: IN, immediateRender: false }, 27.5);
tl.fromTo("#done .check", { scale: 0 }, { scale: 1, duration: 0.5, ease: "back.out(2)", immediateRender: false }, 27.52);
tl.to("#finger2", { opacity: 0, duration: 0.3 }, 27.7);
tl.to("#closeA", { opacity: 0.38, duration: 0.4 }, 27.8);
wordsIn("#closeB", 27.9);
// наезд в фото «после» — оно становится шторкой
const shA = sPos("#shot-after");
tl.set(sheet, { transformOrigin: `${shA.x - sr.left}px ${shA.y - sr.top}px` }, 30.5);
tl.to(sheet, { scale: 2.6, opacity: 0, duration: 0.6, ease: "power2.in" }, 30.65);
lineOut(["#closeA", "#closeB"], 30.6);

/* =====================================================================
   6. До и после (31.2–38.4)
   ===================================================================== */
const setCut = (p) => ({ clipPath: `inset(0 ${100 - p}% 0 0)` });
const baW = $("#ba").offsetWidth;
tl.set("#ba-before", setCut(0), 0);
tl.set("#ba-handle", { x: 0, opacity: 0 }, 0);
tl.fromTo("#ba", { opacity: 0 }, { opacity: 1, duration: 0.35, ease: "none", immediateRender: false }, 30.95);
tl.fromTo("#ba-zoom", { scale: 1.12 }, { scale: 1, duration: 0.7, ease: IN, immediateRender: false }, 30.95);
tl.to("#ba-zoom", { scale: 1.2, transformOrigin: "50% 74%", duration: 6.6, ease: "sine.inOut" }, 31.7);
const sweep = (from, to, t, dur) => {
  tl.fromTo("#ba-before", setCut(from), { ...setCut(to), duration: dur, ease: CAM, immediateRender: false }, t);
  tl.fromTo("#ba-handle", { x: (from / 100) * baW }, { x: (to / 100) * baW, duration: dur, ease: CAM, immediateRender: false }, t);
};
tl.to("#ba-handle", { opacity: 1, duration: 0.3 }, 31.5);
tl.fromTo(".ba-tag", { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5, ease: IN, stagger: 0.1, immediateRender: false }, 31.6);
sweep(0, 100, 31.8, 1.5);
sweep(100, 28, 34.2, 1.5);
sweep(28, 56, 36.1, 1.2);
wordsIn("#sliderA", 31.6);
if (isV) { lineOut("#sliderA", 34.6); wordsIn("#sliderB", 34.9); }
else { tl.to("#sliderA", { opacity: 0.38, duration: 0.4 }, 34.7); wordsIn("#sliderB", 34.9); }
lineOut(["#sliderA", "#sliderB"], 37.9);
// шторка уходит в телефон
tl.to("#ba", { scale: 0.42, opacity: 0, x: isV ? 0 : 300 + 260 - 405, y: isV ? 120 : 40, duration: 0.6, ease: "power2.in" }, 38.0);

/* =====================================================================
   7. Кому написать (38.4–43.2)
   ===================================================================== */
tl.set(phone, { transformOrigin: "50% 50%", scale: 1, x: REMIND_DX }, 38.1);
tl.set("#scr-today", { opacity: 0 }, 38.1);
tl.set("#scr-remind", { opacity: 1 }, 38.1);
tl.fromTo(phone, { y: 220, opacity: 0 }, { y: 0, opacity: 1, duration: 0.9, ease: IN, immediateRender: false }, 38.2);
tl.fromTo($$("#scr-remind .rem"), { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 0.5, ease: IN, stagger: 0.09, immediateRender: false }, 38.55);
wordsIn("#remind", 38.7);
tap("#finger", tick1.cx + REMIND_DX, tick1.cy, 39.85, 40.4);
tl.to("#rem-1 .tick", { backgroundColor: "#1D6A50", borderColor: "#1D6A50", duration: 0.12 }, 40.42);
tl.set("#rem-1 .tick", { "--tk": 1 }, 40.42);
tl.to("#finger", { opacity: 0, duration: 0.25 }, 40.6);
tl.to("#rem-1", { opacity: 0, x: 80, duration: 0.4, ease: "power2.in" }, 40.75);
tl.to($$("#scr-remind .rem:not(#rem-1)"), { y: -76, duration: 0.5, ease: CAM }, 40.95);
tl.to("#rem-count .roll-n b", { yPercent: -100, duration: 0.45, ease: "expo.inOut" }, 40.9);
// переход в «Финансы»
tl.to("#scr-remind", { opacity: 0, duration: 0.25 }, 42.25);
tl.to("#scr-fin", { opacity: 1, duration: 0.25 }, 42.3);
tl.to("#tab-today", { color: "#9AA3B0", duration: 0.2 }, 42.3);
tl.to("#tab-fin", { color: "#2347A8", duration: 0.2 }, 42.3);
lineOut("#remind", 42.5);
tl.set(phone, { transformOrigin: `${finTile.x + finTile.w / 2}px ${finTile.y + finTile.h / 2}px` }, 42.7);
tl.to(phone, { scale: 3.4, duration: 0.75, ease: "power3.in" }, 42.75);
tl.to(phone, { opacity: 0, duration: 0.3, ease: "none" }, 43.2);

/* =====================================================================
   8. Деньги (43.2–60)
   ===================================================================== */
const kpiIn = (sel, key, t, dur, num, sum, mln, from = 0.96) => {
  tl.fromTo(sel, { opacity: 0, y: 40, scale: from }, { opacity: 1, y: 0, scale: 1, duration: 0.8, ease: IN, immediateRender: false }, t);
  counter(tl, $(`${sel} .num`), 0, mln, t + 0.1, dur, (v) => fmtMln(v));
  counter(tl, $(`${sel} .sum`), 0, sum, t + 0.1, dur, (v) => fmtSum(Math.round(v / 10000) * 10000));
  const s = sparks[key];
  drawLine($(".ln", s.svg), s.len, t + 0.1, dur);
  tl.fromTo($(".area", s.svg), { opacity: 0 }, { opacity: 1, duration: dur * 0.8, ease: "power1.in", immediateRender: false }, t + 0.3);
  tl.fromTo($(".tip", s.svg), { opacity: 0, scale: 0, transformOrigin: "50% 50%" }, { opacity: 1, scale: 1, duration: 0.4, ease: "back.out(3)", immediateRender: false }, t + 0.1 + dur);
  tl.fromTo($(".k-up", $(sel)), { opacity: 0, x: -10 }, { opacity: 1, x: 0, duration: 0.5, ease: IN, immediateRender: false }, t + dur);
};
kpiIn("#k-rev", "rev", 43.2, 1.6, 33300000, 33300000, 33.3, 0.78);
kpiIn("#k-cash", "cash", 43.85, 1.3, 30550000, 30550000, 30.55);
kpiIn("#k-margin", "margin", 44.15, 1.3, 22420000, 22420000, 22.42);
wordsIn("#money1", 44.0);
lineOut("#money1", 47.65);
// 8.2 наезд в главную карточку → график ноября против октября
tl.to(["#k-cash", "#k-margin"], { opacity: 0, y: -40, duration: 0.35, ease: OUT, stagger: 0.06 }, 47.6);
tl.to("#k-rev", { scale: 1.05, opacity: 0, duration: 0.45, ease: "power2.in" }, 47.75);
tl.fromTo("#pg-chart", { opacity: 0, scale: 0.95 }, { opacity: 1, scale: 1, duration: 0.6, ease: IN, immediateRender: false }, 47.95);
drawLine("#bc-prev", bc.plen, 48.15, 1.0);
drawLine("#bc-line", bc.len, 48.3, 1.3);
tl.fromTo("#bc-area", { opacity: 0 }, { opacity: 1, duration: 1.0, immediateRender: false }, 48.6);
tl.fromTo("#bc-tip", { opacity: 0, scale: 0, transformOrigin: "50% 50%" }, { opacity: 1, scale: 1, duration: 0.4, ease: "back.out(3)", immediateRender: false }, 49.55);
tl.fromTo("#pg-chart .p-delta", { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.6, ease: "back.out(1.8)", immediateRender: false }, 49.6);
tl.set("#pg-chart .p-delta", { opacity: 0 }, 0);
wordsIn("#money2", 48.0);
lineOut("#money2", 50.3);
// 8.3 год: камера едет вниз по странице
tl.set(["#pg-year", "#pg-svc"], { opacity: 1 }, 50.0);
tl.set($$("#bars .b"), { scaleY: 0 }, 0);
tl.set($$("#bars .v"), { opacity: 0 }, 0);
tl.to("#money-cam", { y: -FH, duration: 0.75, ease: CAM }, 50.2);
tl.to($$("#bars .b"), { scaleY: 1, duration: 0.9, ease: "expo.out", stagger: 0.07 }, 50.8);
tl.to($$("#bars .v"), { opacity: 1, duration: 0.3, stagger: 0.07 }, 51.1);
counter(tl, $("#year-num"), 0, 363400000, 50.8, 1.6, (v) => fmtSum(Math.round(v / 100000) * 100000));
tl.fromTo("#pg-year .p-note", { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 0.6, ease: IN, immediateRender: false }, 52.6);
tl.fromTo("#bars .best .b", { filter: "brightness(1)" }, { filter: "brightness(1.18)", duration: 0.3, yoyo: true, repeat: 1, immediateRender: false }, 52.6);
wordsIn("#money3", 50.6);
lineOut("#money3", 54.9);
// 8.4 услуги
tl.set($$("#svc .f"), { scaleX: 0 }, 0);
tl.to("#money-cam", { y: -2 * FH, duration: 0.6, ease: CAM }, 55.0);
tl.fromTo($$("#svc .svc-row"), { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.5, ease: IN, stagger: 0.08, immediateRender: false }, 55.45);
tl.to($$("#svc .f"), { scaleX: 1, duration: 0.9, ease: "expo.out", stagger: 0.08 }, 55.6);
wordsIn("#money4", 55.3);
lineOut("#money4", 57.5);
// 8.5 долги
tl.to("#money-cam", { y: -3 * FH, duration: 0.6, ease: CAM }, 57.4);
tl.fromTo("#d-hero", { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.7, ease: IN, immediateRender: false }, 57.75);
tl.set($$(".debt-bar i"), { scaleX: 0 }, 0);
tl.to($$(".debt-bar i"), { scaleX: 1, duration: 0.6, ease: "expo.out", stagger: 0.08 }, 58.15);
counter(tl, $("#debt-num"), 0, 2350000, 58.0, 0.9, (v) => fmtSum(Math.round(v / 10000) * 10000));
tl.fromTo("#d-list", { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.7, ease: IN, immediateRender: false }, 57.95);
tl.fromTo($$("#d-list .dl"), { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 0.5, ease: IN, stagger: 0.1, immediateRender: false }, 58.2);
wordsIn("#money5", 57.7);
lineOut("#money5", 60.05, 0.3);

/* =====================================================================
   9. Вечер (60–62.4): графит, телефон — единственный свет
   ===================================================================== */
tl.to("#money-cam", { opacity: 0, scale: 0.97, duration: 0.4, ease: "power2.in" }, 59.75);
tl.to("#ground-dark", { opacity: 1, duration: 0.45, ease: "power2.inOut" }, 59.85);
tl.fromTo("#eve-glow", { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 1.2, ease: IN, immediateRender: false }, 60.15);
tl.fromTo("#eve-phone", { y: 240, opacity: 0 }, { y: 0, opacity: 1, duration: 1.0, ease: IN, immediateRender: false }, 60.1);
tl.fromTo($$("#eve-phone .rows .row"), { opacity: 0 }, { opacity: 1, duration: 0.3, stagger: 0.05, immediateRender: false }, 60.5);
wordsIn("#eve", 60.4, { y: 40 });
lineOut("#eve", 62.0);
tl.to("#eve-phone", { opacity: 0, y: 40, duration: 0.4, ease: "power2.in" }, 62.05);
tl.to("#eve-glow", { opacity: 0, duration: 0.5 }, 62.05);

/* =====================================================================
   10. Зеркало и финал (62.4–72)
   ===================================================================== */
tl.set("#mirror", { opacity: 1 }, 62.45);
tl.fromTo($$("#mirror .row1 .w"), { opacity: 0, y: 26, filter: "blur(10px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.55, ease: IN, stagger: 0.07, immediateRender: false }, 62.5);
tl.fromTo("#mirror .roll", { opacity: 0, y: 26, filter: "blur(10px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.55, ease: IN, immediateRender: false }, 62.64);
tl.set("#mirror .r-new", { yPercent: 100 }, 0);
tl.to("#mirror .r-old", { yPercent: -100, duration: 0.55, ease: "expo.inOut" }, 63.3);
tl.to("#mirror .r-new", { yPercent: 0, duration: 0.55, ease: "expo.inOut" }, 63.3);
lineOut("#mirror", 64.55);
// свет и знак
tl.set(["#glow", "#core"], { x: 0, y: isV ? -80 : -60 }, 64.0);
tl.fromTo("#glow", { opacity: 0, scale: 0.2 }, { opacity: 0.9, scale: 1, duration: 1.4, ease: IN, immediateRender: false }, 64.8);
tl.fromTo("#core", { opacity: 0, scale: 0.3 }, { opacity: 0.32, scale: 0.9, duration: 1.4, ease: IN, immediateRender: false }, 64.8);
const endL = $$("#end-mark span:not(.sp)");
tl.fromTo(endL, { opacity: 0, y: 50, filter: "blur(18px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.85, ease: IN, stagger: { each: 0.06, from: "center" }, immediateRender: false }, 65.0);
wordsIn("#end-line", 65.9, { stagger: 0.08 });
tl.set("#cta .q", { opacity: 1 }, 67.2);
tl.fromTo($$("#cta .q .w"), { opacity: 0, y: 20, filter: "blur(8px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.55, ease: IN, stagger: 0.07, immediateRender: false }, 67.2);
tl.fromTo("#cta .a", { opacity: 0, scale: 0.9, y: 16 }, { opacity: 1, scale: 1, y: 0, duration: 0.7, ease: "back.out(1.6)", immediateRender: false }, 67.8);
if ($("#cta-contact")) tl.fromTo("#cta-contact", { opacity: 0 }, { opacity: 1, duration: 0.6, immediateRender: false }, 68.2);
tl.to("#core", { opacity: 0.22, duration: 4, ease: "sine.inOut" }, 67.0);

tl.set({}, {}, window.TIMING.total);
window.__timelines = window.__timelines || {};
window.__timelines["main"] = tl;
