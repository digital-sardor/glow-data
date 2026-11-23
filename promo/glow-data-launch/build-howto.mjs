// Второй ролик «Как пользоваться» (36,0 с): собирается из сцен промо-ролика по кускам его времени.
// Куски берутся целыми тактами (2,4 с), поэтому звук режется в долю. Сверху — плашка шага.
// Запуск: node build.mjs && node build-howto.mjs  → build/howto-16x9, build/howto-9x16
// Звук: python3 audio/make_howto_audio.py (режет assets/audio/soundtrack.wav промо по тем же кускам).
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync } from "node:fs";
import { HOWTO } from "./src/howto.mjs";

const here = new URL(".", import.meta.url);
const read = (p) => readFileSync(new URL(p, here), "utf8");
const TOTAL = HOWTO.total;
const SEG = HOWTO.segments; // [начало в промо, конец в промо, начало в ролике]

// время ролика → время промо и обратно
const toHow = (t) => {
  for (const [a, b, h] of SEG) if (t >= a && t <= b) return h + (t - a);
  return null;
};

// окно клипа промо [s, e] → окно в ролике (только куски, где клип реально виден не меньше 0,2 с)
function mapClip(s, e) {
  const parts = [];
  for (const [a, b, h] of SEG) {
    const lo = Math.max(s, a), hi = Math.min(e, b);
    if (hi - lo >= 0.2) parts.push([h + (lo - a), h + (hi - a)]);
  }
  if (!parts.length) return null;
  // соседние куски в ролике идут подряд — склеиваем
  const merged = [parts[0]];
  for (const p of parts.slice(1)) {
    const last = merged[merged.length - 1];
    if (Math.abs(p[0] - last[1]) < 0.01) last[1] = p[1]; else merged.push(p);
  }
  if (merged.length > 1) throw new Error(`Клип ${s}–${e} рвётся на несколько кусков`);
  return merged[0];
}

const fmtN = (x) => String(Math.round(x * 1000) / 1000);
const chipCss = `
/* ===== «Как пользоваться»: плашка шага ===== */
.howto #clock2, .howto #ph-p06 { visibility: hidden; }
#how { position: absolute; inset: 0; z-index: 40; pointer-events: none; }
.hc { position: absolute; left: 96px; top: 48px; display: flex; align-items: center; gap: 16px; height: 72px; padding: 0 30px 0 12px;
  border-radius: 999px; background: rgba(255,255,255,0.88); border: 1px solid rgba(18,24,38,0.08); box-shadow: 0 10px 30px rgba(18,24,38,0.08);
  font-size: 34px; font-weight: 700; color: var(--ink); letter-spacing: -0.01em; white-space: nowrap; opacity: 0; }
.hc i { font-style: normal; display: flex; align-items: center; justify-content: center; width: 50px; height: 50px; border-radius: 50%;
  background: var(--navy); color: #fff; font-size: 28px; font-weight: 800; }
.hc em { font-style: normal; color: var(--ink2); font-weight: 600; margin-right: -6px; }
.hc.intro { padding-left: 28px; }
.fmt-h .hc { left: 72px; height: 64px; font-size: 30px; gap: 14px; padding: 0 28px 0 10px; } /* v6.2: шаг 3 не наезжает на лист приёма */
.fmt-h .hc i { width: 44px; height: 44px; font-size: 25px; }
.fmt-v .hc { left: 60px; top: 170px; height: 80px; font-size: 40px; gap: 16px; padding: 0 36px 0 14px; } /* v6.2: в 1,5 раза крупнее */
.fmt-v .hc i { width: 56px; height: 56px; font-size: 32px; }
/* 16:9: надписи сверху стоят правее плашки шага, а не под ней */
.howto.fmt-h .ph.top { left: 620px; right: 72px; }
/* 9:16: надписи сцен в одну строку под плашкой, карточки ниже — везде просвет ≥ 48 px */
.howto.fmt-v .ph.side, .howto.fmt-v .ph.top { top: 308px; font-size: 56px; }
.howto.fmt-v .sheet:not(.chat), .howto.fmt-v .remind, .howto.fmt-v #split { top: 426px; }
.howto.fmt-v .sheet:not(.chat) { height: 904px; }
.howto.fmt-v #split { height: 904px; }
.howto.fmt-v .half.debt { height: 532px; }
.howto.fmt-v #cashHero .kl { top: 426px; }
.howto.fmt-v #cashHero .hero-num { top: 466px; }
`;

const promoHtml = (dir) => read(`build/${dir}/index.html`);

function howPage(dir) {
  let html = promoHtml(dir);
  // клипы промо → окна ролика
  html = html.replace(/<(div|audio)([^>]*?)class="clip([^"]*)"([^>]*?)data-start="([\d.]+)" data-duration="([\d.]+)"/g, (m, tag, pre, cls, mid, s, d) => {
    if (/id="soundtrack"/.test(m) || tag === "audio") return m.replace(`data-start="${s}" data-duration="${d}"`, `data-start="0" data-duration="${TOTAL}"`);
    const w = mapClip(Number(s), Number(s) + Number(d));
    if (!w) return m.replace(`data-start="${s}" data-duration="${d}"`, `data-start="${TOTAL}" data-duration="0.001" data-howto-cut="1"`);
    return m.replace(`data-start="${s}" data-duration="${d}"`, `data-start="${fmtN(w[0])}" data-duration="${fmtN(w[1] - w[0])}"`);
  });
  html = html.replace(/(<div id="root" data-composition-id="main" data-start="0" data-duration=")[\d.]+"/, `$1${TOTAL}"`);
  html = html.replace(/<html lang="ru" class="fmt-(\w)">/, '<html lang="ru" class="fmt-$1 howto">');
  html = html.replace("<script>\nwindow.FMT", "<script>\nwindow.HOWTO = true;\nwindow.FMT");
  html = html.replace(/<title>[^<]*<\/title>/, `<title>Glow Data — как пользоваться ${dir}</title>`);
  html = html.replace("</style>", chipCss + "</style>");
  if (dir === "9x16") html = html.replace(/<div id="phrases">[\s\S]*?<\/div><\/div>/, (m) => m.replace(/<br>/g, " "));
  // плашки шагов
  const chips = HOWTO.chips.map((c, i) =>
    `<div class="hc${c.n ? "" : " intro"}" id="hc${i}">${c.n ? `<i>${c.n}</i>` : ""}${c.n ? `<em>Шаг ${c.n}&nbsp;·</em>` : ""}${c.text}</div>`).join("\n    ");
  html = html.replace('<div id="root" data-composition-id="main"', '<div id="root" data-composition-id="main"');
  const own = HOWTO.phrases.map((p) => `<div class="ph side" id="${p.id}">${p.text.replace(/\n/g, dir === "9x16" ? " " : "<br>")}</div>`).join("\n    ");
  html = html.replace(/(<audio id="soundtrack")/, `<div id="how" class="clip" data-start="0" data-duration="${TOTAL}" data-track-index="8" data-layout-allow-overlap>\n    ${chips}\n    ${own}\n  </div>\n  $1`);
  // обёртка шкалы: время ролика ведёт шкалу промо по кускам
  const wrap = `
<script>
(function () {
  const inner = window.__timelines["main"];
  const SEG = ${JSON.stringify(SEG)};
  const warp = (t) => {
    for (const [a, b, h] of SEG) if (t < h + (b - a) - 1e-6) return a + Math.max(0, t - h);
    const [a, b] = SEG[SEG.length - 1]; return b;
  };
  const tl = gsap.timeline({ paused: true });
  const o = { t: 0 };
  inner.time(warp(0));
  tl.to(o, { t: ${TOTAL}, duration: ${TOTAL}, ease: "none", onUpdate: () => inner.time(warp(o.t), false) }, 0);
  // плашки шагов: въезжают слева, уходят вверх
  const CH = ${JSON.stringify(HOWTO.chips)};
  CH.forEach((c, i) => {
    const el = document.getElementById("hc" + i);
    tl.fromTo(el, { opacity: 0, x: -24 }, { opacity: 1, x: 0, duration: 0.4, ease: "power3.out", immediateRender: false }, c.in);
    tl.to(el, { opacity: 0, y: -12, duration: 0.25, ease: "power2.in" }, c.out - 0.25);
  });
  ${JSON.stringify(HOWTO.phrases)}.forEach((p) => {
    const el = document.getElementById(p.id);
    tl.fromTo(el, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out", immediateRender: false }, p.in);
    tl.to(el, { opacity: 0, y: -16, duration: 0.3, ease: "power2.in" }, p.out - 0.3);
  });
  window.__timelines["main"] = tl;
})();
</script>
</body>`;
  html = html.replace(/<\/body>\s*<\/html>\s*$/, wrap + "\n</html>\n");
  return html;
}

for (const dir of ["16x9", "9x16"]) {
  const out = new URL(`build/howto-${dir}/`, here);
  mkdirSync(out, { recursive: true });
  writeFileSync(new URL("index.html", out), howPage(dir));
  const [w, h] = dir === "16x9" ? [1920, 1080] : [1080, 1920];
  writeFileSync(new URL("hyperframes.json", out), JSON.stringify({ width: w, height: h, fps: 30 }));
  for (const sub of ["fonts", "img", "js"]) cpSync(new URL(`assets/${sub}/`, here), new URL(`assets/${sub}/`, out), { recursive: true });
  const wav = new URL("assets/audio/howto.wav", here);
  if (existsSync(wav)) { mkdirSync(new URL("assets/audio/", out), { recursive: true }); cpSync(wav, new URL("assets/audio/soundtrack.wav", out)); }
}
writeFileSync(new URL("audio/howto-cues.json", here), JSON.stringify(HOWTO, null, 2));
console.log("Собрано: build/howto-16x9, build/howto-9x16", Math.abs(toHow(12.0) - 2.4) < 1e-6 ? "" : "(проверьте куски)");
