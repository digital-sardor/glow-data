// Общие помощники для разделов книги. Все числа приходят из demo-summary (ctx.d).
const NBSP = ' ';
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const num = (n) => {
  const s = Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return (n < 0 ? '−' : '') + s;
};
// сумма с единицей: <span class="m"><b>1 000 000</b> <i>сум</i></span>
export const money = (n, o = {}) => {
  const sign = o.sign && n > 0 ? '+' : '';
  const cls = ['m', o.cls, o.tone === true ? (n < 0 ? 'm-neg' : n > 0 ? 'm-pos' : '') : ''].filter(Boolean).join(' ');
  return `<span class="${cls}"><b>${sign}${num(n)}</b>${o.unit === false ? '' : `${NBSP}<i>сум</i>`}</span>`;
};
export const mln = (n, d = 1) => (n / 1e6).toFixed(d).replace('.', ',').replace(/,0$/, '');
export const dm = (iso) => `${Number(iso.slice(8))}${NBSP}${MONTHS_GEN[Number(iso.slice(5, 7)) - 1]}`;
export const dshort = (iso) => `${iso.slice(8)}.${iso.slice(5, 7)}`;
export const wd = (iso) => WD[new Date(iso + 'T00:00:00Z').getUTCDay()];
export const range = (a, b) => (a.slice(5, 7) === b.slice(5, 7) ? `${Number(a.slice(8))}–${dm(b)}` : `${dm(a)} – ${dm(b)}`);
export const initials = (name) => name.split(' ').map((w) => w[0]).slice(0, 2).join('');
export const ico = (name, cls = '') => `<svg class="i ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
export const pct = (a, b) => (b ? Math.round(((a - b) / Math.abs(b)) * 100) : 0);
// дельта к прошлому периоду: стрелка + знак + текст, цвет не единственный носитель смысла
export const delta = (a, b, o = {}) => {
  const p = pct(a, b);
  const up = p > 0, flat = p === 0;
  const good = flat ? 'flat' : (up !== !!o.lowerIsBetter ? 'good' : 'bad');
  return `<span class="delta delta-${good}">${ico(flat ? 'arrow-right' : up ? 'arrow-up-right' : 'arrow-down-right')}${flat ? '0' : (up ? '+' : '−') + Math.abs(p)}${NBSP}%</span>`;
};
export const html = (strings, ...vals) => strings.reduce((out, s, i) => out + s + (i < vals.length ? (Array.isArray(vals[i]) ? vals[i].join('') : vals[i] ?? '') : ''), '');

// WCAG-контраст для таблицы «посчитано, а не на глаз»
const lum = (hx) => {
  const f = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const h = hx.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => f(parseInt(h.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
