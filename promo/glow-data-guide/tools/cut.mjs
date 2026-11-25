// Собирает клип сцены из записи: шаги, ускорение, удержание последнего кадра под длину фразы.
// node tools/cut.mjs scenes/<id>.json  →  clips/<id>.mp4 и clips/<id>.json (журнал во времени клипа)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve, dirname } from "node:path";

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), "..");
const REPO = resolve(ROOT, "../..");
const sceneFile = resolve(ROOT, process.argv[2]);
const S = JSON.parse(readFileSync(sceneFile, "utf8"));
const recDir = resolve(REPO, S.rec);
const R = JSON.parse(readFileSync(`${recDir}/events.json`, "utf8"));
const dur = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString());

const marks = R.events.filter((e) => e.kind === "step");
const segs = [];
let out = 0;
for (let i = 0; i < marks.length; i++) {
  const m = marks[i], st = S.steps.find((s) => s.id === m.id) || { id: m.id };
  const a = i === 0 ? Math.max(0, m.t - (S.headIn ?? 1.0)) : m.t;
  const b = i + 1 < marks.length ? marks[i + 1].t : R.duration;
  const rate = st.rate ?? 1;
  const play = (b - a) / rate;
  const vo = st.vo && existsSync(resolve(ROOT, st.vo)) ? dur(resolve(ROOT, st.vo)) : 0;
  const voAt = st.voAt ?? 0.25;
  const need = vo ? voAt + vo + (st.tail ?? 0.5) : 0;
  const D = Math.max(play, need, st.min ?? 0);
  // пауза перед главным действием: элемент подсвечен, пока звучит фраза, нажатие — примерно на её середине
  const inStep = R.events.filter((e) => e.t >= a && e.t < b);
  const act = inStep.find((e) => e.kind === "tap" || e.kind === "click");
  const pt = inStep.find((e) => e.kind === "point");
  let f = act ? act.t - 0.04 : pt ? pt.t + 0.7 : b;
  f = Math.min(Math.max(f, a), b);
  const extra = D - play;
  const want = vo ? voAt + vo * (st.actAt ?? 0.6) - (f - a) / rate : 0;
  const pre = Math.max(0, Math.min(extra, want));
  segs.push({ id: m.id, a, b, f, rate, play, D, pre, post: extra - pre, start: out, vo: st.vo || null, voAt, voDur: vo });
  out += D;
}
const segOf = (t) => segs.find((x) => t >= x.a - 1e-6 && t < x.b + 1e-6);
const map = (t) => { const s = segOf(t); if (!s) return null; return s.start + Math.min((t - s.a) / s.rate, s.play) + (t >= s.f ? s.pre : 0); };
const events = R.events.filter((e) => e.kind !== "step").map((e) => {
  const t = map(e.t); if (t == null) return null;
  const s = segOf(e.t);
  const o = { ...e, t: +t.toFixed(3) };
  if (e.dur) o.dur = +(e.dur / s.rate + (e.t < s.f && e.t + e.dur > s.f ? s.pre : 0)).toFixed(3);
  return o;
}).filter(Boolean);

// ffmpeg: каждый шаг — до действия (+ пауза) и после (+ удержание)
const parts = [];
segs.forEach((s, i) => {
  const piece = (x0, x1, hold, tag) => { if (x1 - x0 < 0.034 && hold < 0.01) return; const d = Math.max(0.034, x1 - x0) / s.rate + hold;
    parts.push(`[0:v]trim=start=${x0.toFixed(3)}:end=${Math.max(x1, x0 + 0.034).toFixed(3)},setpts=(PTS-STARTPTS)/${s.rate},fps=30,tpad=stop_mode=clone:stop_duration=${(hold + 0.1).toFixed(3)},trim=duration=${d.toFixed(3)},setpts=PTS-STARTPTS[v${i}${tag}]`); return `[v${i}${tag}]`; };
  s.labels = [piece(s.a, s.f, s.pre, "a"), piece(s.f, s.b, s.post, "b")].filter(Boolean);
});
const labels = segs.flatMap((s) => s.labels);
const fc = parts.join(";") + ";" + labels.join("") + `concat=n=${labels.length}:v=1:a=0,format=yuv420p[v]`;
const outMp4 = resolve(ROOT, `clips/${S.id}.mp4`);
execFileSync("ffmpeg", ["-y", "-v", "error", "-i", `${recDir}/rec.mp4`, "-filter_complex", fc, "-map", "[v]", "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "15", "-g", "30", "-movflags", "+faststart", outMp4]);
const realDur = dur(outMp4);
if (Math.abs(realDur - out) > 0.1) console.warn(`внимание: длина клипа ${realDur.toFixed(2)} против расчёта ${out.toFixed(2)}`);
const clip = { id: S.id, device: R.device, viewport: R.viewport, dsf: R.dsf, duration: +out.toFixed(3), steps: segs.map(({ a, b, f, labels, ...s }) => s), events };
writeFileSync(resolve(ROOT, `clips/${S.id}.json`), JSON.stringify(clip, null, 1));
console.log(`${S.id}: ${clip.duration.toFixed(2)} с, шагов ${segs.length}, действий ${events.length}`);
