/* Общие помощники ролика. Всё детерминировано: значения зависят только от времени шкалы. */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const isV = window.FMT === "v";
const FW = isV ? 1080 : 1920, FH = isV ? 1920 : 1080;
const T = window.TIMING, D = window.DATA;
const PH = Object.fromEntries(T.phrases.map((p) => [p.id, p]));
const NB = " ";
const fmtSum = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, NB);

// Прямоугольник элемента в координатах кадра (до любых трансформаций — вызывать при сборке шкалы).
function rectOf(el) {
  // сцена вне своего времени может быть скрыта: на время замера показываем её
  const hidden = [];
  for (let e = el; e && e.id !== "stage"; e = e.parentElement) {
    const cs = getComputedStyle(e);
    if (cs.display === "none" || cs.visibility === "hidden") { hidden.push([e, e.style.display, e.style.visibility]); e.style.display = cs.display === "none" ? "block" : e.style.display; e.style.visibility = "visible"; }
  }
  const r = el.getBoundingClientRect(), root = $("#stage").getBoundingClientRect();
  for (const [e, d, v] of hidden) { e.style.display = d; e.style.visibility = v; }
  const k = FW / root.width; // на случай, если окно предпросмотра меньше кадра
  return { x: (r.left - root.left) * k, y: (r.top - root.top) * k, w: r.width * k, h: r.height * k, cx: (r.left - root.left + r.width / 2) * k, cy: (r.top - root.top + r.height / 2) * k };
}

// Сглаженная монотонная линия (Fritsch–Carlson): не выходит за данные.
function smoothPath(pts) {
  const n = pts.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  let p = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const dx = (pts[i + 1][0] - pts[i][0]) / 3;
    p += ` C${(pts[i][0] + dx).toFixed(1)},${(pts[i][1] + m[i] * dx).toFixed(1)} ${(pts[i + 1][0] - dx).toFixed(1)},${(pts[i + 1][1] - m[i + 1] * dx).toFixed(1)} ${pts[i + 1][0].toFixed(1)},${pts[i + 1][1].toFixed(1)}`;
  }
  return p;
}

// Точки линии в размере SVG. vals — значения, max — верх шкалы.
function linePts(svg, vals, { max, min = 0, top = 0.04, bottom = 1, n } = {}) {
  const rr = rectOf(svg), w = rr.w, h = rr.h;
  svg.setAttribute("viewBox", `0 0 ${w.toFixed(1)} ${h.toFixed(1)}`);
  const mx = max ?? Math.max(...vals), cnt = n ?? vals.length;
  const pts = vals.map((v, i) => [(i / (cnt - 1)) * w, h * bottom - ((v - min) / (mx - min)) * h * (bottom - top)]);
  return { w, h, pts };
}
const SVGNS = "http://www.w3.org/2000/svg";
function svgEl(parent, tag, attrs) {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  parent.appendChild(e);
  return e;
}
// Линия с заливкой-градиентом и светящимся кончиком. Возвращает элементы для анимации.
function areaChart(svg, vals, { color, max, width = 8, fillOpacity = 0.32, id, tipR = 9, n } = {}) {
  const { w, h, pts } = linePts(svg, vals, { max, n });
  const gid = `gr-${id}`;
  const defs = svgEl(svg, "defs", {});
  const lg = svgEl(defs, "linearGradient", { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 });
  svgEl(lg, "stop", { offset: "0", "stop-color": color, "stop-opacity": fillOpacity });
  svgEl(lg, "stop", { offset: "1", "stop-color": color, "stop-opacity": 0 });
  const clip = svgEl(defs, "clipPath", { id: `cl-${id}` });
  const clipRect = svgEl(clip, "rect", { x: -20, y: -40, width: 0, height: h + 80 });
  const line = smoothPath(pts);
  const lastX = pts[pts.length - 1][0];
  const area = svgEl(svg, "path", { d: `${line} L${lastX.toFixed(1)},${h} L0,${h} Z`, fill: `url(#${gid})`, "clip-path": `url(#cl-${id})` });
  const path = svgEl(svg, "path", { d: line, class: "ln", stroke: color, "stroke-width": width, "clip-path": `url(#cl-${id})` });
  const halo = svgEl(svg, "circle", { r: tipR * 2.6, fill: color, opacity: 0.18 });
  const tip = svgEl(svg, "circle", { r: tipR, class: "tip", stroke: color, "stroke-width": width * 0.6 });
  return { w, h, pts, path, area, clipRect, tip, halo, lastX };
}
// Рисует линию слева направо: открывает клип и ведёт кончик по кривой.
function drawChart(tl, c, t, dur, ease = "power2.inOut") {
  const o = { p: 0 };
  const len = c.path.getTotalLength();
  const set = () => {
    const x = c.lastX * o.p;
    c.clipRect.setAttribute("width", o.p > 0 ? x + 20 : 0); // при p=0 не показывать круглый конец линии точкой
    // точка на кривой с этим x: двоичный поиск по длине
    let lo = 0, hi = len;
    for (let k = 0; k < 18; k++) { const mid = (lo + hi) / 2; if (c.path.getPointAtLength(mid).x < x) lo = mid; else hi = mid; }
    const pt = c.path.getPointAtLength(hi);
    for (const e of [c.tip, c.halo]) { e.setAttribute("cx", pt.x); e.setAttribute("cy", pt.y); }
  };
  set();
  tl.fromTo([c.tip, c.halo], { opacity: 0 }, { opacity: (i) => (i === 0 ? 1 : 0.18), duration: 0.2 }, t);
  tl.fromTo(o, { p: 0 }, { p: 1, duration: dur, ease, onUpdate: set, immediateRender: false }, t);
}

// ---------- барабан цифр ----------
// mode "swap": каждая цифра крутится сама к новой (без промежуточных сумм). Пустая ячейка — индекс 10.
// mode "count": число растёт от 0, нижние разряды крутятся, верхние перекатываются (как одометр).
function odoBuild(host, text, mode = "swap") {
  host.innerHTML = "";
  if (mode === "count") {
    // счёт — целыми числами без барабана: ни в одном кадре нет половинок цифр
    const t = document.createElement("span");
    t.className = "odo-t";
    t.textContent = text;
    host.appendChild(t);
    host._txt = t;
    return host;
  }
  // в блочном контейнере (часы) барабан строится во вложенной строке, чтобы центроваться
  let el = host;
  if (getComputedStyle(host).display === "block" && !host.classList.contains("odo")) { el = document.createElement("span"); host.appendChild(el); }
  el.classList.add("odo");
  el._cols = [];
  host._cols = el._cols;
  el._mode = mode;
  for (const ch of text) {
    if (/[0-9 ]/.test(ch) && !(ch === " " && mode === "count")) {
      const col = document.createElement("span");
      col.className = "col";
      const strip = document.createElement("span");
      strip.className = "reel";
      const cells = mode === "count" ? "01234567890" : "0123456789 ";
      for (const c of cells) { const b = document.createElement("b"); b.textContent = c === " " ? " " : c; strip.appendChild(b); }
      col.appendChild(strip);
      el.appendChild(col);
      const idx = ch === " " ? 10 : Number(ch);
      gsap.set(strip, { yPercent: (-idx * 100) / 11 });
      if (ch === " ") gsap.set(col, { width: 0 });
      el._cols.push({ col, strip, idx });
    } else {
      const s = document.createElement("span");
      s.className = "sep" + (ch === ":" ? " colon" : /\s/.test(ch) ? " sp" : "");
      s.textContent = /\s/.test(ch) ? " " : ch;
      el.appendChild(s);
    }
  }
  return host;
}
function odoSwap(tl, el, text, t, dur = 0.7, stagger = 0.05) {
  const chars = [...text].filter((ch) => /[0-9 ]/.test(ch));
  const cols = el._cols;
  const n = cols.length;
  chars.forEach((ch, i) => {
    const c = cols[i];
    const to = ch === " " ? 10 : Number(ch);
    if (to === c.idx) return;
    const tt = t + (n - 1 - i) * stagger;
    tl.fromTo(c.strip, { yPercent: (-c.idx * 100) / 11 }, { yPercent: (-to * 100) / 11, duration: dur, ease: "power3.inOut", immediateRender: false }, tt);
    if (to === 10) tl.fromTo(c.col, { width: "0.62em" }, { width: 0, duration: dur, ease: "power3.inOut", immediateRender: false }, tt);
    if (c.idx === 10) tl.fromTo(c.col, { width: 0 }, { width: "0.62em", duration: dur, ease: "power3.inOut", immediateRender: false }, tt);
    c.idx = to;
  });
}
function odoCount(tl, el, to, t, dur, ease = "power2.out", from = 0) {
  // старт с той же разрядности, чтобы ширина числа и «сум» не прыгали
  const floor = Math.pow(10, String(Math.round(to)).length - 1);
  const start = Math.max(from, floor);
  const step = to >= 1e6 ? 1000 : 1;
  const o = { v: start };
  const txt = el._txt;
  const set = () => { txt.textContent = fmtSum(o.v >= to ? to : Math.round(o.v / step) * step); };
  set();
  tl.fromTo(o, { v: start }, { v: to, duration: dur, ease, onUpdate: set, immediateRender: false }, t);
}
// Сменяющийся текст: каждый вариант — свой span, видимость переключается по времени.
function swapText(tl, el, list) {
  el.innerHTML = "";
  list.forEach(([text, t], i) => {
    const s = document.createElement("span");
    s.textContent = text;
    s.style.position = "absolute";
    s.style.right = "26px";
    s.style.top = "30px";
    el.appendChild(s);
    gsap.set(s, { opacity: 0 });
    tl.set(s, { opacity: 1 }, t);
    if (i < list.length - 1) tl.set(s, { opacity: 0 }, list[i + 1][1]);
  });
}

// ---------- фразы ----------
function splitWords(el) {
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === 3) {
      const parts = node.textContent.split(/( +)/);
      const frag = document.createDocumentFragment();
      for (const p of parts) {
        if (!p) continue;
        if (/^ +$/.test(p)) frag.appendChild(document.createTextNode(" "));
        else { const s = document.createElement("span"); s.className = "w"; s.textContent = p; frag.appendChild(s); }
      }
      node.replaceWith(frag);
    } else if (node.nodeType === 1 && node.tagName !== "BR" && !node.classList.contains("odo")) splitWords(node);
  }
}
function wordsIn(tl, el, t, { y = 50, stagger = 0.05, dur = 0.6 } = {}) {
  const ws = $$(".w", el);
  tl.set(el, { opacity: 1 }, t);
  tl.from(ws.length ? ws : [el], { yPercent: y, opacity: 0, duration: dur, ease: "expo.out", stagger }, t);
}
function fadeOut(tl, el, tEnd, dur = 0.28, y = -14) {
  tl.to(el, { opacity: 0, y, duration: dur, ease: "power2.in" }, tEnd - dur);
}
// Фраза по номеру: время из TIMING.phrases.
function phrase(tl, id, opts = {}) {
  const p = PH[id], el = $("#ph-" + id);
  if (!el) return;
  splitWords(el);
  wordsIn(tl, el, p.in, opts);
  fadeOut(tl, el, p.out);
}
// появление предмета
function rise(tl, el, t, { y = 30, dur = 0.55, ease = "expo.out", scale } = {}) {
  gsap.set(el, { opacity: 0 });
  return tl.fromTo(el, { opacity: 0, y, ...(scale ? { scale } : {}) }, { opacity: 1, y: 0, ...(scale ? { scale: 1 } : {}), duration: dur, ease, immediateRender: false }, t);
}
