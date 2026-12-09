// Строит comparison.html: «до» и «после» по каждому экрану и устройству.
// node ops/night-design-2026-12-10/compare.mjs [before] [after]
import { existsSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const here = new URL(".", import.meta.url).pathname;
const A = process.argv[2] || "before", B = process.argv[3] || "after";
const dirs = (d) => existsSync(join(here, d)) ? readdirSync(join(here, d)).filter((x) => statSync(join(here, d, x)).isDirectory()) : [];
const order = ["today", "clients", "client", "client-plan", "client-finances", "appointment-open", "appointment-upcoming", "appointment-done", "photo", "finances", "analytics", "growth", "retention", "stock", "settings", "settings-services", "pro", "medical-passport", "medical-show",
  "admin", "admin-cabinets", "admin-cabinet", "admin-billing", "admin-invoice", "admin-sales", "admin-lead", "admin-inbox", "admin-log", "admin-product", "admin-search", "admin-system", "admin-login", "admin-setup",
  "home", "login", "register", "booking", "review", "missing", "cabinet-missing", "ui-kit", "ui-kit-screens", "ui-kit-admin", "state-empty", "state-long", "state-loading", "state-error", "state-overlay"];
const keys = [...new Set([...dirs(A), ...dirs(B)])].sort((a, b) => (order.indexOf(a) + 1 || 999) - (order.indexOf(b) + 1 || 999));
const pick = (k) => {
  const files = new Set([...(existsSync(join(here, A, k)) ? readdirSync(join(here, A, k)) : []), ...(existsSync(join(here, B, k)) ? readdirSync(join(here, B, k)) : [])]);
  return [...files].filter((f) => f.endsWith(".jpg")).sort((x, y) => {
    const w = (f) => (f.includes("fold") ? 0 : 1) + (f.startsWith("390") ? 0 : f.startsWith("mbp16") ? 2 : 4) + (f.includes("dark") ? 0.5 : 0) + (f.includes("webkit") ? 8 : 0);
    return w(x) - w(y) || x.localeCompare(y);
  });
};
const cell = (d, k, f) => existsSync(join(here, d, k, f)) ? `<a href="${d}/${k}/${f}" target="_blank"><img loading="lazy" src="${d}/${k}/${f}"></a>` : `<div class="none">нет снимка</div>`;
const body = keys.map((k) => `<section id="${k}"><h2>${k}</h2>${pick(k).map((f) => `<div class="pair" data-name="${f}"><div class="lbl">${f.replace(".jpg", "")}</div><div class="two"><figure><figcaption>до</figcaption>${cell(A, k, f)}</figure><figure><figcaption>после</figcaption>${cell(B, k, f)}</figure></div></div>`).join("")}</section>`).join("\n");
writeFileSync(join(here, "comparison.html"), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Glow Data · до и после (ночь 10.12)</title>
<style>body{font:14px/1.4 -apple-system,system-ui;margin:0;background:#f3f3f1;color:#121826}header{position:sticky;top:0;background:#fff;border-bottom:1px solid #ddd;padding:10px 16px;z-index:2;display:flex;flex-wrap:wrap;gap:10px;align-items:center}
nav{display:flex;flex-wrap:wrap;gap:6px}nav a{font-size:12px;color:#2347A8}section{padding:8px 16px 24px}h2{font-size:18px;margin:20px 0 8px}
.pair{margin:10px 0 18px}.lbl{font-size:12px;color:#5b6677;margin-bottom:4px}.two{display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:start}
figure{margin:0;background:#fff;border:1px solid #e3e6eb;border-radius:10px;padding:8px}figcaption{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#5b6677;margin-bottom:6px}
img{width:100%;display:block;border-radius:6px;max-height:1400px;object-fit:cover;object-position:top}.none{padding:40px;text-align:center;color:#999}
input{padding:6px 8px;min-width:240px}</style>
<header><b>Glow Data · до и после</b><input id="f" placeholder="фильтр: fold 390 dark…" value="fold"><nav>${keys.map((k) => `<a href="#${k}">${k}</a>`).join("")}</nav></header>${body}
<script>const run=()=>{const t=f.value.trim().split(/\\s+/).filter(Boolean);document.querySelectorAll('.pair').forEach(x=>{x.style.display=t.every(w=>x.dataset.name.includes(w))?'':'none'})};f.oninput=run;run()</script>`);
console.log("comparison.html: " + keys.length + " экранов");
