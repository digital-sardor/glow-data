/* Общие помощники ролика. */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const isV = window.FMT === "v";
const FW = isV ? 1080 : 1920, FH = isV ? 1920 : 1080;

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

const NB = " ";
const fmtSum = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, NB);
const fmtMln = (n, d = 2) => n.toFixed(d).replace(".", ",");

// Строки: каждое слово — в свой span (для появления по словам). Неразрывный пробел слово не делит.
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
    } else if (node.nodeType === 1 && node.tagName !== "BR" && !node.classList.contains("roll")) {
      splitWords(node);
    }
  }
}

// Число, которое считается: прокси-объект, значение пишется в текст на каждом кадре (детерминированно).
function counter(tl, el, from, to, t, dur, fmt) {
  const o = { v: from };
  tl.fromTo(o, { v: from }, { v: to, duration: dur, ease: "power2.out", onUpdate: () => { el.textContent = fmt(o.v); } }, t);
}

// Линия на SVG по реальному размеру: значения → путь, площадь под ним.
function sparkPaths(svg, vals, { top = 0.14, bottom = 0.96, max } = {}) {
  const r = svg.getBoundingClientRect();
  const w = r.width, h = r.height;
  svg.setAttribute("viewBox", `0 0 ${w.toFixed(1)} ${h.toFixed(1)}`);
  const mx = max || Math.max(...vals);
  const pts = vals.map((v, i) => [(i / (vals.length - 1)) * w, h * bottom - (v / mx) * h * (bottom - top)]);
  const line = smoothPath(pts);
  return { w, h, pts, line, area: `${line} L${w.toFixed(1)},${h.toFixed(1)} L0,${h.toFixed(1)} Z` };
}

if (!window.DATA.hasContact) { const c = $("#cta-contact"); if (c) c.remove(); }
