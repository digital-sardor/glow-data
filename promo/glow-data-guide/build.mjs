// Собирает проект HyperFrames одной сцены: build/<id>/index.html + assets.
// node build.mjs scenes/<id>.json [--cursor=0|1] [--out=<id-suffix>]
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, rmSync } from "node:fs";
import { resolve, dirname } from "node:path";

const ROOT = dirname(new URL(import.meta.url).pathname);
const args = Object.fromEntries(process.argv.slice(3).map((a) => a.replace(/^--/, "").split("=")));
const S = JSON.parse(readFileSync(resolve(ROOT, process.argv[2]), "utf8"));
const C = JSON.parse(readFileSync(resolve(ROOT, `clips/${S.id}.json`), "utf8"));
const cursor = args.cursor != null ? args.cursor === "1" : Boolean(S.cursor);
const outId = S.id + (args.out ? `-${args.out}` : "");
const out = resolve(ROOT, `build/${outId}`);
rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/assets/media`, { recursive: true });
for (const sub of ["fonts", "js", "img"]) cpSync(resolve(ROOT, `assets/${sub}`), `${out}/assets/${sub}`, { recursive: true });
cpSync(resolve(ROOT, `clips/${S.id}.mp4`), `${out}/assets/media/clip.mp4`);
const mix = resolve(ROOT, `audio/out/${outId}.wav`);
const hasAudio = existsSync(mix);
if (hasAudio) cpSync(mix, `${out}/assets/media/mix.wav`);

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const steps = C.steps.map((st, i) => ({ ...st, plate: S.steps.find((x) => x.id === st.id)?.plate || null, n: S.steps.find((x) => x.id === st.id)?.n || null }));
const events = C.events.map((e) => (e.label && S.labels && e.label in S.labels ? { ...e, label: S.labels[e.label] } : e));
const SCENE = { device: C.device, duration: C.duration, events, steps, cursor, enter: S.enter ?? true, camera: S.camera ?? true, chapter: S.chapter };
const phone = C.device === "phone";
const stingers = (S.stingers || []).map((x) => { const st = steps.find((q) => q.id === x.step); const tap = st ? C.events.find((e) => e.t >= st.start && (e.kind === "tap" || e.kind === "click")) : null; return { name: x.name, db: x.db, t: +((x.afterTap && tap ? tap.t : st.start) + (x.dt || 0)).toFixed(3) }; });
const deviceHtml = phone
  ? `<div id="device" class="phone"><i class="btn" style="left:-5px;top:180px;height:60px"></i><i class="btn" style="left:-5px;top:260px;height:96px"></i><i class="btn" style="right:-5px;top:230px;height:120px"></i><div id="screen" class="screen"><video id="clip" class="clip" data-start="0" data-duration="${C.duration}" src="assets/media/clip.mp4" muted playsinline></video></div></div>`
  : `<div id="device" class="browser"><div class="bar"><div class="dots"><i></i><i></i><i></i></div><div class="url"><svg viewBox="0 0 12 14"><rect x="1" y="6" width="10" height="7.5" rx="2" fill="#8A90A0"/><path d="M3.3 6V4.3a2.7 2.7 0 0 1 5.4 0V6" fill="none" stroke="#8A90A0" stroke-width="1.6"/></svg>Glow Data</div></div><div id="screen" class="screen"><video id="clip" class="clip" data-start="0" data-duration="${C.duration}" src="assets/media/clip.mp4" muted playsinline></video></div></div>`;
const cursorSvg = `<svg id="cursor" viewBox="0 0 26 38"><path d="M3 3 L3 29 L9.5 23 L14 34 L18.5 32 L14 21.5 L23 21.5 Z" fill="#121826" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/></svg>`;

const html = `<!doctype html>
<!-- Собрано build.mjs из src/ и clips/. Правьте исходники, а не этот файл. -->
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=1920,height=1080">
<title>Glow Data — гайд · ${esc(outId)}</title>
<script src="assets/js/gsap.min.js"></script>
<style>
${readFileSync(resolve(ROOT, "src/guide.css"), "utf8")}
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${C.duration}" data-width="1920" data-height="1080">
  <div id="bg" data-layout-allow-overflow><div class="glow g1"></div><div class="glow g2"></div><div class="glow g3"></div></div>
  <div id="view"><div id="cam">${deviceHtml}<svg id="marks" viewBox="0 0 1920 1080"></svg>${cursor && !phone ? cursorSvg : ""}</div></div>
  <div id="callouts"></div>
  <div id="band"><div id="chip">${esc(S.chip || "")}</div><div id="plate"></div></div>
  <div id="prog"></div>
  <div id="grain"></div>
  ${hasAudio ? `<audio id="mix" class="clip" data-start="0" data-duration="${C.duration}" src="assets/media/mix.wav" data-volume="1"></audio>` : ""}
</div>
<script>window.SCENE = ${JSON.stringify(SCENE)};</script>
<script>
${readFileSync(resolve(ROOT, "src/engine.js"), "utf8")}
</script>
</body>
</html>
`;
writeFileSync(`${out}/index.html`, html);
writeFileSync(`${out}/hyperframes.json`, JSON.stringify({ width: 1920, height: 1080, fps: 30 }));
// разметка звуков для сведения
writeFileSync(resolve(ROOT, `audio/cues-${outId}.json`), JSON.stringify({ id: outId, duration: C.duration, device: C.device, cursor, mood: S.mood || "flow", steps, events, stingers }, null, 1));
console.log(`build/${outId}: ${C.duration.toFixed(2)} с${hasAudio ? ", со звуком" : ", без звука"}`);
