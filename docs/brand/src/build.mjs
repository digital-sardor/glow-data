// Сборка брендбука Glow Data в один автономный HTML.
// Запуск: node docs/brand/src/build.mjs 4   → docs/brand/brandbook-glow-data-v4.html
// Заодно пишет файлы передачи в код: glow-tokens.css и icons.svg.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { aggregate } from '../../demo-data/aggregate.mjs';
import * as lib from './lib.mjs';
import { icons, sprite } from './icons.mjs';
import { extra } from './extra.mjs';
import { v8data } from './v8data.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const version = Number(process.argv[2] ?? 4);
const read = (p) => readFileSync(join(here, p), 'utf8');
const list = (dir, ext) => readdirSync(join(here, dir)).filter((f) => f.endsWith(ext)).sort();

const cabinet = JSON.parse(readFileSync(join(here, '../../demo-data/demo-cabinet.json'), 'utf8'));
const d = aggregate(cabinet);
// День сценария (контрольный пример: приём Дилнозы) — экраны «Сегодня», обложка, карточки приёма.
// «Сегодня» кабинета (meta.today) — периоды, финансы, склад.
d.scene = aggregate({ ...cabinet, meta: { ...cabinet.meta, today: cabinet.meta.scenarioDay || cabinet.meta.today } }).today;
const x = extra(cabinet, d);
const v8 = v8data(cabinet);

// ---- токены: читаем значения обеих тем, чтобы считать контраст из тех же чисел ----
const tokensCss = read('css/01-tokens.css');
const themeVars = (name) => {
  const block = tokensCss.split(`/* theme:${name} */`)[1].split('/* end */')[0];
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
};
const tokens = { light: themeVars('light'), dark: themeVars('dark') };

const css = list('css', '.css').map((f) => read('css/' + f)).join('\n');
const js = list('js', '.js').map((f) => read('js/' + f)).join('\n;\n');
const font = read('assets/manrope.b64').trim();
const img = (f) => `data:image/webp;base64,${readFileSync(join(here, 'assets', f)).toString('base64')}`;
const assets = { before: img('face-before.webp'), after: img('face-after.webp') };
// Издание 8: у каждого клиента своё вымышленное лицо (docs/demo-data/photos → make-faces.py).
// Картинка встраивается один раз переменной CSS; в разметке — span с background-image: var(--f-…).
const faceFiles = readdirSync(join(here, 'assets/faces')).filter((f) => f.endsWith('.webp')).sort();
const faceVar = (f) => '--f-' + f.replace('.webp', '');
assets.face = (id, kind = 'ava') => `var(--f-${id}-${kind})`;
assets.hasFace = (id) => faceFiles.includes(`${id}-ava.webp`);

const sections = [];
for (const f of list('sections', '.mjs')) {
  const mod = (await import(pathToFileURL(join(here, 'sections', f)).href + `?v=${Date.now()}`)).default;
  sections.push(...(Array.isArray(mod) ? mod : [mod]));
}
const ctx = { d, x, v8, lib, icons, tokens, assets, version, sections, cabinet };
const groups = [...new Set(sections.map((s) => s.group))];
sections.forEach((s, i) => { s.n = String(i + 1).padStart(2, '0'); });

const { ico, esc } = lib;
const toc = groups.map((g) => {
  const items = sections.filter((s) => s.group === g);
  return `<div class="toc-group"><div class="toc-head"><span>${g}</span><span class="toc-count">${items.length}</span></div>${items
    .map((s) => `<a href="#${s.id}" data-toc="${s.id}"><span class="toc-n">${s.n}</span><span class="toc-t">${esc(s.title)}</span></a>`).join('')}</div>`;
}).join('');

let body = sections.map((s) => {
  const inner = s.html(ctx);
  if (s.bare) return `<section class="sec sec-bare" id="${s.id}" data-title="${esc(s.title)}">${inner}</section>`;
  return `<section class="sec" id="${s.id}" data-title="${esc(s.title)}">
<header class="sec-head"><div class="sec-n">${s.n}</div><h2>${esc(s.title)}</h2>${s.lead ? `<p class="lead">${s.lead}</p>` : ''}</header>
${inner}
</section>`;
}).join('\n');

// снимки встраиваются один раз — как переменные CSS; в разметке остаётся блок с подписью
body = body.replace(/<img([^>]*?)src="(data:image\/webp[^"]+)"([^>]*)>/g, (all, pre, src, post) => {
  const attrs = pre + post;
  const alt = (attrs.match(/alt="([^"]*)"/) || [, ''])[1];
  const cls = (attrs.match(/class="([^"]*)"/) || [, ''])[1];
  const name = src === assets.before ? 'before' : 'after';
  return `<span class="ph ${cls}" ${alt ? `role="img" aria-label="${alt}"` : 'aria-hidden="true"'} style="background-image:var(--img-${name})"></span>`;
});
// таблицы правил на узкой ширине становятся списком «термин — значение»: каждой клетке — подпись столбца
body = body.replace(/(.{0,40})<div class="spec"><div class="spec-scroll"><table([^>]*)>([\s\S]*?)<\/table>/g, (all, pre, attrs, inner) => {
  if (/class=/.test(attrs)) return all;
  if (pre.includes('cc-table')) return all;
  const heads = [...(inner.match(/<thead>([\s\S]*?)<\/thead>/) || [, ''])[1].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').replace(/"/g, ''));
  if (!heads.length) return all;
  const body2 = inner.replace(/<tr>([\s\S]*?)<\/tr>/g, (tr, cells) => { let k = 0; return '<tr>' + cells.replace(/<td(?=[\s>])/g, () => `<td data-l="${heads[k++] || ''}"`) + '</tr>'; });
  return `${pre}<div class="spec"><div class="spec-scroll"><table class="stk"${attrs}>${body2}</table>`;
});
body = body.replace(/<div class="spec-scroll"/g, '<div class="spec-scroll" tabindex="0" role="region" aria-label="Таблица. Прокручивается вбок"');
const imgCss = `:root{--img-before:url(${assets.before});--img-after:url(${assets.after});${faceFiles.map((f) => `${faceVar(f)}:url(data:image/webp;base64,${readFileSync(join(here, 'assets/faces', f)).toString('base64')})`).join(';')}}`;

// данные для графиков и таблиц в браузере: только то, что нужно скриптам
const clientData = {
  months: d.months, year: d.year, cur: d.cur, prev: d.prev, services: d.services, heat: d.heat, stock: d.stock,
  batches: d.batches, clients: d.clients, ops: d.ops, dilnoza: d.dilnoza, today: d.today, debtors: d.debtors, advances: d.advances,
  x, period: d.meta.period, servicesYear: d.services.year,
  v8: { people: v8.people.map(({ notes, ...p }) => ({ ...p, pin: (notes.find((n) => n.pinned) || {}).body || '' })), seg: v8.segCounts, pulse: v8.pulse, an: v8.analytics, st: v8.stock, today: v8.today },
};

const favicon = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#2347A8"/><path d="M21.5 12.2A6.6 6.6 0 1 0 22.6 17H16.4" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>')}`;

const out = `<!doctype html>
<html lang="ru" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Glow Data — брендбук и UI kit, издание ${String(version).padStart(2, '0')}</title>
<meta name="theme-color" content="${tokens.light.bg}" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="${tokens.dark.bg}" media="(prefers-color-scheme: dark)">
<link rel="icon" href="${favicon}">
<script>try{var t=localStorage.getItem('gd-theme');if(t)document.documentElement.dataset.theme=t}catch(e){}</script>
<style>
@font-face{font-family:Manrope;font-weight:200 800;font-display:swap;src:url(data:font/ttf;base64,${font}) format('truetype')}
${css}
${imgCss}
</style>
</head>
<body>
${sprite()}
<a class="skip" href="#main">К содержанию</a>
<div class="book">
<aside class="rail" id="rail" aria-label="Оглавление">
  <a class="wordmark" href="#cover" aria-label="Glow Data, к началу"><span>Glow Data</span></a>
  <div class="rail-sub">Брендбук и UI kit · издание ${String(version).padStart(2, '0')}</div>
  <label class="rail-search"><span class="sr">Найти главу</span>${ico('search')}<input id="toc-search" type="search" placeholder="Найти главу" autocomplete="off"><kbd>/</kbd></label>
  <nav class="toc" id="toc">${toc}<p class="toc-empty" hidden>Ничего не найдено</p></nav>
  <div class="rail-foot"><span>Ноябрь 2026</span><span>${sections.length} глав</span></div>
</aside>
<div class="main" id="main">
  <div class="topbar">
    <button class="icon-btn only-narrow" id="rail-open" aria-label="Открыть оглавление" aria-controls="rail" aria-expanded="false">${ico('menu')}</button>
    <div class="crumb"><span class="crumb-book">Glow Data</span><span class="crumb-sep">/</span><span id="crumb-cur">Обложка</span></div>
    <div class="progress" aria-hidden="true"><i id="progress-bar"></i></div>
    <div class="seg seg-sm" role="group" aria-label="Тема оформления" id="theme-seg">
      <button type="button" data-set-theme="light" aria-pressed="true" aria-label="Светлая тема">${ico('sun')}<span>Светлая</span></button>
      <button type="button" data-set-theme="dark" aria-pressed="false" aria-label="Тёмная тема">${ico('moon')}<span>Тёмная</span></button>
    </div>
  </div>
  <main>
${body}
  </main>
  <footer class="book-foot"><span>Glow Data · издание ${String(version).padStart(2, '0')} · все люди и суммы вымышлены</span><a href="#cover">Наверх ${ico('arrow-up')}</a></footer>
</div>
</div>
<div class="scrim" id="rail-scrim" hidden></div>
<div class="tip" id="tip" role="status" aria-live="polite" hidden></div>
<div class="toasts" id="toasts" aria-live="polite"></div>
<script>window.GD=${JSON.stringify(clientData)};</script>
<script>
${js}
</script>
</body>
</html>
`;

const target = join(here, `../brandbook-glow-data-v${version}.html`);
writeFileSync(target, out);
// файлы передачи в код
writeFileSync(join(here, '../glow-tokens.css'), `/* Glow Data — токены обеих тем. Создано сборкой книги (издание ${String(version).padStart(2, '0')}). Правки вносить в docs/brand/src/css/01-tokens.css. */\n${tokensCss}`);
writeFileSync(join(here, '../icons.svg'), sprite(true));
const ids = [...out.matchAll(/href="#i-([\w-]+)"/g)].map((m) => m[1]);
const missing = [...new Set(ids)].filter((n) => !icons[n]);
console.log(`v${version}: ${(out.length / 1024).toFixed(0)} КБ, глав ${sections.length}, пиктограмм ${Object.keys(icons).length}${missing.length ? ', НЕТ ПИКТОГРАММ: ' + missing.join(', ') : ''}`);
