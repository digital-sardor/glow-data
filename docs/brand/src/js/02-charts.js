/* Glow Data · графики. SVG рисуется из window.GD, ширина берётся у контейнера.
   Правила: одна ось, сетка тише данных, линии сглажены монотонно (D-023), подпись и подсказка у каждого знака. */
(function () {
  'use strict';
  const { $, $$, fmt, tip, reduce, NB } = GDK;
  const GD = window.GD;
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  /* d = 2 — «по правилу D-037»: 0, 1 или 3 цифры после запятой, двух не бывает (как web/lib/money-format.ts). */
  const mln = (v, d = 1) => {
    if (d === 2) { const a = Math.round(Math.abs(v)), k = a % 1e6 === 0 ? 0 : a % 1e5 === 0 ? 1 : 3; return (v < 0 ? '−' : '') + (a / 1e6).toFixed(k).replace('.', ','); }
    const s = (v / 1e6).toFixed(d).replace('.', ','); return s.replace(/,0+$/, '').replace('-', '−');
  };
  const sum = (a, f) => a.reduce((n, x) => n + f(x), 0);

  // монотонное сглаживание Фритча — Карлсона: кривая не выходит за значения соседних точек
  function mono(pts) {
    const n = pts.length;
    if (n < 2) return '';
    if (n === 2) return `M${pts[0][0]} ${pts[0][1]}L${pts[1][0]} ${pts[1][1]}`;
    const h = [], s = [], m = new Array(n);
    for (let i = 0; i < n - 1; i++) { h[i] = pts[i + 1][0] - pts[i][0]; s[i] = (pts[i + 1][1] - pts[i][1]) / h[i]; }
    m[0] = s[0]; m[n - 1] = s[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = s[i - 1] * s[i] <= 0 ? 0 : (s[i - 1] + s[i]) / 2;
    for (let i = 0; i < n - 1; i++) {
      if (s[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
      const a = m[i] / s[i], b = m[i + 1] / s[i];
      if (a > 3) m[i] = 3 * s[i];
      if (b > 3) m[i + 1] = 3 * s[i];
    }
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
      d += `C${(pts[i][0] + h[i] / 3).toFixed(1)} ${(pts[i][1] + (m[i] * h[i]) / 3).toFixed(1)} ${(pts[i + 1][0] - h[i] / 3).toFixed(1)} ${(pts[i + 1][1] - (m[i + 1] * h[i]) / 3).toFixed(1)} ${pts[i + 1][0].toFixed(1)} ${pts[i + 1][1].toFixed(1)}`;
    }
    return d;
  }
  GDK.mono = mono;

  const niceStep = (range, ticks = 4) => {
    const raw = range / ticks, p = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  };
  function scaleY(min, max, top, bottom, ticks = 5) {
    const step = niceStep(max - min || 1, ticks);
    // небольшой минус (возвраты) не тянет ось на целое деление вниз: хватает запаса под знак
    const lo = min < 0 && -min < step * 0.45 ? min * 1.5 : Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
    const y = (v) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
    const marks = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + step / 2; v += step) marks.push(v);
    return { y, marks, lo, hi };
  }
  function frame(host, hDesk = 280, hMob = 220) {
    host.textContent = '';
    const w = Math.max(240, Math.round(host.clientWidth));
    const small = w < 520;
    const h = small ? hMob : hDesk;
    const svg = el('svg', { viewBox: `0 0 ${w} ${h}`, width: w, height: h, class: 'plot' }, host);
    return { svg, w, h, small, m: { l: small ? 34 : 44, r: small ? 8 : 14, t: 18, b: 28 } };
  }
  function grid(f, sc, label = mln) {
    const g = el('g', { class: 'ax' }, f.svg);
    for (const v of sc.marks) {
      const y = Math.round(sc.y(v)) + 0.5;
      el('line', { x1: f.m.l, x2: f.w - f.m.r, y1: y, y2: y, class: v === 0 ? 'ax-zero' : 'ax-grid' }, g);
      el('text', { x: f.m.l - 8, y: y + 3.5, 'text-anchor': 'end', class: 'ax-t' }, g).textContent = label(v);
    }
    return g;
  }
  const rows = (title, list, total) =>
    `<div class="tip-h">${title}</div>` + list.map((r) => `<div class="tip-r"><span>${r.c ? `<i style="background:${r.c}"></i>` : ''}${r.l}</span><b>${r.v}</b></div>`).join('') +
    (total ? `<div class="tip-r tip-sum"><span>${total.l}</span><b>${total.v}</b></div>` : '');
  const money = (v) => `${fmt(v)}${NB}сум`;

  // общий указатель: мышь, палец, клавиатура. Зона попадания шире знака.
  function pointer(host, svg, n, xOf, onIndex, onLeave) {
    let cur = -1, hideT = 0;
    const pick = (e) => {
      const r = svg.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * svg.viewBox.baseVal.width;
      let best = 0, bd = Infinity;
      for (let i = 0; i < n; i++) { const d = Math.abs(xOf(i) - x); if (d < bd) { bd = d; best = i; } }
      return best;
    };
    const set = (i, e) => { cur = i; onIndex(i, e); };
    const leave = () => { cur = -1; onLeave(); tip.hide(); };
    svg.addEventListener('pointermove', (e) => { clearTimeout(hideT); const i = pick(e); if (i !== cur || !document.getElementById('tip').classList.contains('on')) set(i, e); });
    svg.addEventListener('pointerdown', (e) => { clearTimeout(hideT); set(pick(e), e); });
    svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'touch') hideT = setTimeout(leave, 6000); else leave(); });
    host.tabIndex = 0;
    host.onkeydown = (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); set(Math.max(0, Math.min(n - 1, (cur < 0 ? (e.key === 'ArrowRight' ? -1 : n) : cur) + (e.key === 'ArrowRight' ? 1 : -1))), null); }
      if (e.key === 'Escape') leave();
    };
    host.onblur = leave;
  }
  const at = (svg, x, y) => { const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal; return [r.left + (x / vb.width) * r.width, r.top + (y / vb.height) * r.height]; };

  // точка на кривой при заданном x: указатель сидит на линии, а не рядом с ней
  function yOn(path, x, fallback) {
    try {
      const len = path.getTotalLength(); let lo = 0, hi = len;
      for (let k = 0; k < 18; k++) { const mid = (lo + hi) / 2; if (path.getPointAtLength(mid).x < x) lo = mid; else hi = mid; }
      return path.getPointAtLength((lo + hi) / 2).y;
    } catch (e) { return fallback; }
  }
  const R = (GDK.R = {});

  /* 1. Столбцы с накоплением: поступления по способам оплаты, возвраты — вниз от нуля */
  R.stack = (host) => {
    const f = frame(host), ms = GD.months;
    f.m.b = 40;
    const keys = ['Наличные', 'Карта', 'Перевод'], cols = ['var(--s1)', 'var(--s2)', 'var(--s3)'];
    const sc = scaleY(-Math.max(...ms.map((m) => m.refunds)), Math.max(...ms.map((m) => m.cashIn)), f.m.t, f.h - f.m.b);
    grid(f, sc);
    const band = (f.w - f.m.l - f.m.r) / ms.length, bw = Math.min(34, band * 0.62);
    const cx = (i) => f.m.l + band * (i + 0.5);
    const defs = el('defs', {}, f.svg);
    const pat = el('pattern', { id: 'hatch-' + host.id, width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    el('rect', { width: 6, height: 6, fill: 'var(--bad-soft)' }, pat); el('rect', { width: 3, height: 6, fill: 'var(--bad)' }, pat);
    const hi = el('rect', { class: 'col-hi', y: f.m.t - 6, height: f.h - f.m.t - f.m.b + 6, width: band, rx: 8, opacity: 0 }, f.svg);
    const groups = ms.map((m, i) => {
      const g = el('g', { class: 'col', style: `--i:${i}` }, f.svg);
      let acc = 0;
      keys.forEach((k, ki) => {
        const v = m.byMethod[k] || 0; if (!v) return;
        const y1 = sc.y(acc), y0 = sc.y(acc + v); acc += v;
        const top = ki === keys.length - 1 || !keys.slice(ki + 1).some((x) => m.byMethod[x]);
        const hh = Math.max(1, y1 - y0 - (ki ? 2 : 0));
        const x = cx(i) - bw / 2, r = top ? Math.min(4, hh) : 0;
        el('path', { class: 'a-bar', fill: cols[ki], d: `M${x} ${y0 + hh}V${y0 + r}a${r} ${r} 0 0 1 ${r}-${r}h${bw - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}V${y0 + hh}z` }, g);
      });
      if (m.refunds) {
        const y0 = sc.y(0) + 2, hh = Math.max(6, sc.y(-m.refunds) - sc.y(0) - 2);
        el('rect', { class: 'a-bar neg', x: cx(i) - bw / 2, y: y0, width: bw, height: hh, rx: Math.min(3, hh / 2), fill: `url(#hatch-${host.id})` }, g);
      }
      if (!f.small || i % 2 === 1) el('text', { x: cx(i), y: f.h - 22, 'text-anchor': 'middle', class: 'ax-t ax-x' }, g).textContent = m.label;
      if ((i === 0 && !f.small) || m.label === 'Янв') el('text', { x: cx(i) - bw / 2, y: f.h - 6, class: 'ax-t ax-y' }, g).textContent = m.year;
      return g;
    });
    // избирательные подписи: максимум и последний месяц
    const maxI = ms.reduce((b, m, i) => (m.cashIn > ms[b].cashIn ? i : b), 0);
    for (const i of new Set([maxI, ms.length - 1])) {
      el('text', { x: cx(i), y: sc.y(ms[i].cashIn) - 7, 'text-anchor': 'middle', class: 'lab a-fade', style: `--i:${i + 6}` }, f.svg).textContent = mln(ms[i].cash);
    }
    ms.forEach((m, i) => { if (m.refunds) el('text', { x: cx(i) + bw / 2 + 4, y: sc.y(0) + 10, 'text-anchor': 'start', class: 'lab lab-neg a-fade', style: `--i:${i + 6}` }, f.svg).textContent = '−' + mln(m.refunds); });
    pointer(host, f.svg, ms.length, cx, (i) => {
      const m = ms[i];
      groups.forEach((g, k) => g.classList.toggle('dim', k !== i));
      hi.setAttribute('x', cx(i) - band / 2); hi.setAttribute('opacity', 1);
      const list = keys.map((k, ki) => ({ c: cols[ki], l: k, v: money(m.byMethod[k] || 0) }));
      if (m.refunds) list.push({ c: 'var(--bad)', l: 'Возвраты', v: '−' + money(m.refunds) });
      const [px, py] = at(f.svg, cx(i), sc.y(m.cashIn));
      tip.show(rows(`${m.full} ${m.year}`, list, { l: 'Касса за месяц', v: money(m.cash) }), px, py - 4, { follow: true });
    }, () => { groups.forEach((g) => g.classList.remove('dim')); hi.setAttribute('opacity', 0); });
  };

  /* 2. Водопад: от кассы к остатку после затрат за месяц */
  R.waterfall = (host) => {
    const f = frame(host, 300, 250), m = GD.months[GD.months.length - 1];
    const steps = [
      { l: 'Касса', v: m.cash, total: true, note: 'Поступления минус возвраты' },
      { l: m.dAdvances < 0 ? 'Из авансов' : 'В авансы', v: -m.dAdvances, note: m.dAdvances < 0 ? 'Оказано услуг в счёт прошлых авансов' : 'Получено авансом, услуги ещё не оказаны' },
      { l: m.dDebts > 0 ? 'В долг' : 'Погашено', v: m.dDebts, note: m.dDebts > 0 ? 'Оказано услуг в долг' : 'Погашены прошлые долги' },
      { l: 'Выручка', v: m.revenue, total: true, note: 'Оказанные услуги за месяц' },
      { l: 'Препараты', v: -m.cogs, note: 'Себестоимость списанных препаратов' },
      { l: 'После затрат', v: m.margin, total: true, note: 'Выручка минус препараты' },
    ];
    let run = 0;
    for (const s of steps) { if (s.total) { s.a = 0; s.b = s.v; run = s.v; } else { s.a = run; s.b = run + s.v; run = s.b; } }
    const sc = scaleY(0, Math.max(...steps.map((s) => Math.max(s.a, s.b))) * 1.08, f.m.t + 8, f.h - f.m.b - (f.small ? 10 : 0));
    grid(f, sc);
    const band = (f.w - f.m.l - f.m.r) / steps.length, bw = Math.min(64, band * 0.6);
    const cx = (i) => f.m.l + band * (i + 0.5);
    const hi = el('rect', { class: 'col-hi', y: f.m.t - 6, height: f.h - f.m.t - f.m.b + 6, width: band, rx: 8, opacity: 0 }, f.svg);
    const gs = steps.map((s, i) => {
      const g = el('g', { class: 'col', style: `--i:${i * 2}` }, f.svg);
      const y0 = sc.y(Math.max(s.a, s.b)), y1 = sc.y(Math.min(s.a, s.b)), hh = Math.max(6, y1 - y0);
      const fill = s.total ? 'var(--s1)' : s.v >= 0 ? 'var(--s6)' : 'var(--s4)';
      el('rect', { class: 'a-bar' + (s.v < 0 && !s.total ? ' neg' : ''), x: cx(i) - bw / 2, y: y0, width: bw, height: hh, rx: Math.min(4, hh / 2), fill }, g);
      if (i < steps.length - 1) el('line', { class: 'wf-link a-fade', x1: cx(i) + bw / 2, x2: cx(i + 1) - bw / 2, y1: Math.round(sc.y(s.b)) + 0.5, y2: Math.round(sc.y(s.b)) + 0.5 }, g);
      el('text', { x: cx(i), y: y0 - 7, 'text-anchor': 'middle', class: 'lab a-fade' }, g).textContent = (s.total ? '' : s.v > 0 ? '+' : '') + mln(s.v, 2);
      const words = f.small && s.l.includes(' ') ? s.l.split(' ') : [s.l];
      const t = el('text', { x: cx(i), y: f.h - (words.length > 1 ? 20 : 9), 'text-anchor': 'middle', class: 'ax-t ax-x' + (s.total ? ' strong' : '') + (f.small ? ' tight' : '') }, g);
      words.forEach((wd, k) => { el('tspan', { x: cx(i), dy: k ? 12 : 0 }, t).textContent = wd; });
      return g;
    });
    pointer(host, f.svg, steps.length, cx, (i) => {
      const s = steps[i];
      gs.forEach((g, k) => g.classList.toggle('dim', k !== i));
      hi.setAttribute('x', cx(i) - band / 2); hi.setAttribute('opacity', 1);
      const [px, py] = at(f.svg, cx(i), sc.y(Math.max(s.a, s.b)));
      tip.show(`<div class="tip-h">${s.l} · ${m.full.toLowerCase()}</div><div class="tip-r"><span>${s.note}</span></div><div class="tip-r tip-sum"><span>${s.total ? 'Итог' : 'Изменение'}</span><b>${s.total ? '' : s.v > 0 ? '+' : ''}${money(s.v)}</b></div>`, px, py - 22, { follow: true });
    }, () => { gs.forEach((g) => g.classList.remove('dim')); hi.setAttribute('opacity', 0); });
  };

  /* 3. Плавная линия с областью и сравнением периодов */
  R.line = (host) => {
    const f = frame(host, 300, 230);
    const key = host.dataset.metric === 'cash' ? 'cumCash' : 'cumRevenue';
    const a = GD.cur.days.map((d) => d[key]), b = GD.prev.days.map((d) => d[key]);
    const n = Math.max(a.length, b.length);
    const sc = scaleY(Math.min(0, ...a, ...b), Math.max(...a, ...b), f.m.t, f.h - f.m.b);
    grid(f, sc);
    const x = (i) => f.m.l + 6 + ((f.w - f.m.l - f.m.r - (f.small ? 14 : 46)) * i) / (n - 1);
    const P = (arr) => arr.map((v, i) => [x(i), sc.y(v)]).filter((_, i) => i % 3 === 0 || i === arr.length - 1);
    const defs = el('defs', {}, f.svg), gid = 'ag-' + host.id;
    const lg = el('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: 0, 'stop-color': 'var(--s1)', 'stop-opacity': 0.2 }, lg); el('stop', { offset: 1, 'stop-color': 'var(--s1)', 'stop-opacity': 0 }, lg);
    for (const d of [1, 8, 15, 22, 29]) el('text', { x: x(d - 1), y: f.h - 9, 'text-anchor': 'middle', class: 'ax-t ax-x' }, f.svg).textContent = d;
    const prev = el('path', { class: 'ln-prev a-fade', d: mono(P(b)) }, f.svg);
    const pa = P(a);
    const area = el('path', { class: 'a-fade', style: '--i:8', fill: `url(#${gid})`, d: `${mono(pa)}L${pa[pa.length - 1][0]} ${sc.y(sc.lo)}L${pa[0][0]} ${sc.y(sc.lo)}Z` }, f.svg);
    const line = el('path', { class: 'ln a-line', pathLength: 1, d: mono(pa) }, f.svg);
    const last = pa[pa.length - 1];
    el('circle', { class: 'ln-end-halo a-fade', style: '--i:22', cx: last[0], cy: last[1], r: 8 }, f.svg);
    el('circle', { class: 'ln-end a-fade', style: '--i:22', cx: last[0], cy: last[1], r: 4 }, f.svg);
    if (!f.small) el('text', { x: last[0] + 10, y: last[1] + 4, class: 'lab a-fade', style: '--i:22' }, f.svg).textContent = mln(a[a.length - 1], 2);
    const cross = el('line', { class: 'cross', y1: f.m.t, y2: f.h - f.m.b, opacity: 0 }, f.svg);
    const d1 = el('circle', { class: 'ln-dot', r: 5, opacity: 0 }, f.svg), d2 = el('circle', { class: 'ln-dot prev', r: 4, opacity: 0 }, f.svg);
    host._cmp = (on) => { prev.style.opacity = on ? '' : 0; };
    if (host.dataset.compare === 'off') prev.style.opacity = 0;
    const curName = GD.months[GD.months.length - 1].full, prevName = GD.months[GD.months.length - 2].full;
    pointer(host, f.svg, n, x, (i) => {
      const va = a[Math.min(i, a.length - 1)], vb = b[Math.min(i, b.length - 1)];
      const cmp = host.dataset.compare !== 'off';
      cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('opacity', 1);
      if (i < a.length) { d1.setAttribute('cx', x(i)); d1.setAttribute('cy', yOn(line, x(i), sc.y(va))); d1.setAttribute('opacity', 1); } else d1.setAttribute('opacity', 0);
      if (cmp && i < b.length) { d2.setAttribute('cx', x(i)); d2.setAttribute('cy', yOn(prev, x(i), sc.y(vb))); d2.setAttribute('opacity', 1); } else d2.setAttribute('opacity', 0);
      const list = [];
      if (i < a.length) list.push({ c: 'var(--s1)', l: curName, v: money(va) });
      if (cmp && i < b.length) list.push({ c: 'var(--ink-4)', l: prevName, v: money(vb) });
      const diff = cmp && i < a.length && i < b.length ? { l: 'Разница', v: (va - vb > 0 ? '+' : '') + money(va - vb) } : null;
      const [px, py] = at(f.svg, x(i), Math.min(sc.y(va), sc.y(vb)));
      tip.show(rows(`${i + 1}-е число, накопленным итогом`, list, diff), px, py - 6, { follow: true });
    }, () => { cross.setAttribute('opacity', 0); d1.setAttribute('opacity', 0); d2.setAttribute('opacity', 0); });
  };

  /* 4. Кольцо по услугам: не больше пяти долей и «Остальное» */
  R.donut = (host) => {
    host.textContent = '';
    const src = GD.services.cur, top = src.rows.slice(0, 5), rest = src.rows.slice(5);
    const segs = top.map((r, i) => ({ l: r.name, v: r.revenue, share: r.share, visits: r.visits, c: `var(--s${i + 1})` }));
    if (rest.length) segs.push({ l: 'Остальное', v: sum(rest, (r) => r.revenue), share: sum(rest, (r) => r.share), visits: sum(rest, (r) => r.visits), c: 'var(--s-other)', sub: rest.map((r) => r.name).join(', ') });
    const size = 220, r = 84, sw = 26, C = 2 * Math.PI * r, gap = 3;
    const wrap = document.createElement('div'); wrap.className = 'donut'; host.appendChild(wrap);
    const svg = el('svg', { viewBox: `0 0 ${size} ${size}`, class: 'plot' }, wrap);
    let acc = 0;
    const arcs = segs.map((s, i) => {
      const len = (s.v / src.total) * C;
      const c = el('circle', { class: 'arc', cx: size / 2, cy: size / 2, r, fill: 'none', stroke: s.c, 'stroke-width': sw, 'stroke-dasharray': `${Math.max(0.5, len - gap)} ${C}`, transform: `rotate(${(acc / C) * 360 - 90} ${size / 2} ${size / 2})`, style: `--len:${Math.max(0.5, len - gap)};--i:${i}` }, svg);
      acc += len; return c;
    });
    const mid = document.createElement('div'); mid.className = 'donut-mid'; wrap.appendChild(mid);
    const month = GD.months[GD.months.length - 1].full.toLowerCase();
    const center = (s) => { mid.innerHTML = s ? `<small>${s.l}</small><b>${mln(s.v, 2)}</b><span>млн сум · ${s.share}${NB}%</span>` : `<small>Выручка, ${month}</small><b>${mln(src.total, 2)}</b><span>млн сум</span>`; };
    center();
    const leg = document.createElement('ul'); leg.className = 'donut-leg'; host.appendChild(leg);
    const items = segs.map((s, i) => {
      const li = document.createElement('li');
      li.innerHTML = `<button type="button"><i style="background:${s.c}"></i><span>${s.l}${s.sub ? `<small>${s.sub}</small>` : ''}</span><em>${s.share}${NB}%</em><b>${fmt(s.v)}</b></button>`;
      leg.appendChild(li); return li.firstChild;
    });
    const focus = (i) => {
      arcs.forEach((a, k) => a.classList.toggle('dim', i >= 0 && k !== i));
      items.forEach((a, k) => a.classList.toggle('on', k === i));
      center(i >= 0 ? segs[i] : null);
    };
    arcs.forEach((a, i) => { a.addEventListener('pointerenter', () => focus(i)); a.addEventListener('pointerdown', () => focus(i)); });
    svg.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') focus(-1); });
    items.forEach((b, i) => { b.addEventListener('pointerenter', () => focus(i)); b.addEventListener('focus', () => focus(i)); b.addEventListener('blur', () => focus(-1)); b.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') focus(-1); }); });
  };

  /* 5. Мини-график в плитке показателя */
  function spark(host, vals, o = {}) {
    host.textContent = '';
    const w = Math.max(60, Math.round(host.clientWidth) || 120), h = Math.max(24, Math.round(host.clientHeight) || 36), pad = 4;
    const svg = el('svg', { viewBox: `0 0 ${w} ${h}`, class: 'spark' }, host);
    const lo = Math.min(...vals), hi = Math.max(...vals), k = hi - lo || 1;
    const pts = vals.map((v, i) => [pad + ((w - pad * 2) * i) / (vals.length - 1), h - pad - ((v - lo) / k) * (h - pad * 2)]);
    const d = mono(pts);
    el('path', { class: 'spark-a a-fade', d: `${d}L${pts[pts.length - 1][0]} ${h}L${pts[0][0]} ${h}Z` }, svg);
    el('path', { class: 'spark-l a-line', pathLength: 1, d, 'vector-effect': 'non-scaling-stroke' }, svg);
    if (o.dot !== false) el('circle', { class: 'spark-d a-fade', style: '--i:14', cx: pts[pts.length - 1][0], cy: pts[pts.length - 1][1], r: 3 }, svg);
  }
  GDK.spark = spark;

  /* 6. Показатели с раскрытием: плитка вырастает в подробный вид и складывается обратно */
  const KPI = () => {
    const ms = GD.months, c = ms[ms.length - 1], p = ms[ms.length - 2];
    const byClient = (list) => list.slice(0, 6).map((x) => [x.name, Math.abs(x.balance)]);
    return [
      { id: 'cash', l: 'Касса', k: 'cash', note: 'Поступления минус возвраты.', br: ['Способ оплаты', Object.entries(c.byMethod).sort((a, b) => b[1] - a[1]).concat(c.refunds ? [['Возвраты', -c.refunds]] : [])] },
      { id: 'revenue', l: 'Выручка', k: 'revenue', note: 'Оказанные услуги и пересчёты, независимо от оплаты.', br: ['Услуга', GD.services.cur.rows.map((r) => [r.name, r.revenue])] },
      { id: 'margin', l: 'После затрат', k: 'margin', note: 'Выручка минус себестоимость списанных препаратов.', br: ['Услуга', GD.services.cur.rows.map((r) => [r.name, r.margin]).sort((a, b) => b[1] - a[1])] },
      { id: 'visits', l: 'Визиты', k: 'visits', unit: '', note: 'Закрытые приёмы за месяц.', br: ['Услуга', GD.services.cur.rows.map((r) => [r.name, r.visits]).sort((a, b) => b[1] - a[1])] },
      { id: 'advances', l: 'Авансы клиентов', k: 'advancesEnd', neutral: true, note: 'Оплачено вперёд: обязательство перед клиентами на конец месяца.', br: ['Клиент', byClient(GD.advances)] },
      { id: 'debts', l: 'Долги клиентов', k: 'debtsEnd', lower: true, note: 'Услуги оказаны, оплата ещё не получена.', br: ['Клиент', byClient(GD.debtors)] },
    ].map((x) => ({ ...x, cur: c[x.k], prev: p[x.k], series: ms.map((m) => m[x.k]), unit: x.unit ?? 'сум' }));
  };
  const deltaHtml = (a, b, lower, neutral) => {
    if (!b) return `<span class="delta delta-flat">нет базы</span>`;
    const pc = Math.round(((a - b) / Math.abs(b)) * 100), up = pc > 0, flat = pc === 0;
    const tone = flat || neutral ? 'flat' : up !== !!lower ? 'good' : 'bad';
    return `<span class="delta delta-${tone}"><svg class="i" aria-hidden="true"><use href="#i-${flat ? 'arrow-right' : up ? 'arrow-up-right' : 'arrow-down-right'}"/></svg>${flat ? '0' : (up ? '+' : '−') + Math.abs(pc)}${NB}%</span>`;
  };
  R.kpi = (host) => {
    if (host._built) return; host._built = true;
    const list = KPI(), ms = GD.months, c = ms[ms.length - 1], p = ms[ms.length - 2];
    host.innerHTML = `<div class="kpi-grid">${list.map((k, i) => `<button type="button" class="kpi rv" style="--i:${i}" data-k="${k.id}" aria-label="${k.l}: ${fmt(k.cur)} ${k.unit}. Открыть подробности"><span class="kpi-l">${k.l}</span><span class="kpi-v"><b data-n>${fmt(k.cur)}</b>${k.unit ? `<i>${k.unit}</i>` : '<i>приёмов</i>'}</span><span class="kpi-d">${deltaHtml(k.cur, k.prev, k.lower, k.neutral)}<small>к ${p.full.toLowerCase().replace(/ь$/, 'ю').replace(/т$/, 'ту').replace(/й$/, 'ю')}</small></span><span class="kpi-s" data-s data-tip="Ход за 12 месяцев: от ${fmt(Math.min(...k.series))} до ${fmt(Math.max(...k.series))}"></span></button>`).join('')}</div><div class="kpi-detail" hidden></div>`;
    const tiles = $$('.kpi', host), detail = $('.kpi-detail', host);
    tiles.forEach((t, i) => { spark($('[data-s]', t), list[i].series); GDK.observe(t); });
    let open = null, anim = null;
    const grid = $('.kpi-grid', host);
    const close = () => {
      if (!open) return;
      const t = open; open = null;
      host.style.minHeight = ''; host.classList.remove('is-open'); // сетка возвращается сразу, без пустого места
      grid.inert = false;
      const done = () => { if (open) return; detail.hidden = true; t.focus({ preventScroll: true }); };
      if (reduce.matches || document.documentElement.classList.contains('shot')) return done();
      const hr = host.getBoundingClientRect(), tr = t.getBoundingClientRect();
      const an = anim = detail.animate([{ clipPath: 'inset(0 0 0 0 round 16px)', opacity: 1 }, { clipPath: `inset(${tr.top - hr.top}px ${hr.right - tr.right}px ${Math.max(0, hr.bottom - tr.bottom)}px ${tr.left - hr.left}px round 16px)`, opacity: 0.4 }], { duration: 240, easing: 'cubic-bezier(0.22,1,0.36,1)' });
      an.onfinish = done;
    };
    const show = (t) => {
      if (anim) { anim.onfinish = null; anim.cancel(); anim = null; }
      const k = list.find((x) => x.id === t.dataset.k); open = t; grid.inert = true;
      const total = sum(k.br[1], (r) => Math.abs(r[1])) || 1;
      detail.innerHTML = `<div class="kd-head"><div><span class="kpi-l">${k.l} · ${c.full.toLowerCase()} ${c.year}</span><div class="kpi-v kd-v"><b>${fmt(k.cur)}</b>${k.unit ? `<i>${k.unit}</i>` : ''}</div><div class="kpi-d">${deltaHtml(k.cur, k.prev, k.lower, k.neutral)}<small>${p.full}: ${fmt(k.prev)}${k.unit ? NB + k.unit : ''}</small></div></div><button type="button" class="icon-btn icon-btn-line" aria-label="Свернуть"><svg class="i" aria-hidden="true"><use href="#i-close"/></svg></button></div><p class="kd-note">${k.note} График — 12 месяцев${k.unit ? ', млн сум' : ', приёмов'}.</p><div class="kd-plot" id="kd-plot-${host.id}"></div><div class="kd-br"><div class="kd-br-h"><span>${k.br[0]}</span><span>Доля</span><span>${k.unit ? 'Сум' : 'Визитов'}</span></div>${k.br[1].map((r, i) => `<div class="kd-br-r" style="--i:${i}"><span>${r[0]}</span><span class="kd-bar"><i style="--v:${Math.round((Math.abs(r[1]) / total) * 100)}"></i><em>${Math.round((Math.abs(r[1]) / total) * 100)}${NB}%</em></span><b class="${r[1] < 0 ? 'neg' : ''}">${fmt(r[1])}</b></div>`).join('') || '<div class="kd-br-r"><span>Нет записей</span></div>'}</div>`;
      detail.hidden = false; host.classList.add('is-open');
      // подробный график: 12 месяцев, плавная линия, текущий месяц выделен
      const ph = $('.kd-plot', detail), f = frame(ph, 200, 170);
      const sc = scaleY(Math.min(0, ...k.series), Math.max(...k.series), f.m.t, f.h - f.m.b, 3);
      grid(f, sc, k.unit ? mln : (v) => v);
      const x = (i) => f.m.l + 8 + ((f.w - f.m.l - f.m.r - 16) * i) / (ms.length - 1);
      const pts = k.series.map((v, i) => [x(i), sc.y(v)]);
      const defs = el('defs', {}, f.svg), lg = el('linearGradient', { id: 'kg-' + host.id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      el('stop', { offset: 0, 'stop-color': 'var(--s1)', 'stop-opacity': 0.18 }, lg); el('stop', { offset: 1, 'stop-color': 'var(--s1)', 'stop-opacity': 0 }, lg);
      el('path', { fill: `url(#kg-${host.id})`, class: 'a-fade', d: `${mono(pts)}L${pts[pts.length - 1][0]} ${sc.y(sc.lo)}L${pts[0][0]} ${sc.y(sc.lo)}Z` }, f.svg);
      el('path', { class: 'ln a-line', pathLength: 1, d: mono(pts) }, f.svg);
      ms.forEach((m, i) => { if (!f.small || i % 2 === 1) el('text', { x: x(i), y: f.h - 9, 'text-anchor': 'middle', class: 'ax-t ax-x' }, f.svg).textContent = m.label; });
      const cross = el('line', { class: 'cross', y1: f.m.t, y2: f.h - f.m.b, opacity: 0 }, f.svg), dot = el('circle', { class: 'ln-dot', r: 5, opacity: 0 }, f.svg);
      el('circle', { class: 'ln-end', cx: pts[pts.length - 1][0], cy: pts[pts.length - 1][1], r: 4 }, f.svg);
      pointer(ph, f.svg, ms.length, x, (i) => {
        cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('opacity', 1);
        dot.setAttribute('cx', x(i)); dot.setAttribute('cy', pts[i][1]); dot.setAttribute('opacity', 1);
        const [px, py] = at(f.svg, x(i), pts[i][1]);
        tip.show(rows(`${ms[i].full} ${ms[i].year}`, [{ c: 'var(--s1)', l: k.l, v: fmt(k.series[i]) + (k.unit ? NB + k.unit : '') }]), px, py - 6, { follow: true });
      }, () => { cross.setAttribute('opacity', 0); dot.setAttribute('opacity', 0); });
      ph.classList.add('chart'); GDK.soon(() => GDK.soon(() => { ph.classList.add('drawn'); detail.classList.add('drawn'); }));
      // блок растёт под подробный вид, а не прячет его в прокрутку
      host.style.minHeight = Math.max(host.offsetHeight, detail.scrollHeight + 2) + 'px';
      $('.icon-btn', detail).addEventListener('click', close);
      detail.classList.remove('drawn');
      if (!reduce.matches && !document.documentElement.classList.contains('shot')) {
        const hr = host.getBoundingClientRect(), tr = t.getBoundingClientRect();
        detail.animate([{ clipPath: `inset(${tr.top - hr.top}px ${hr.right - tr.right}px ${Math.max(0, hr.bottom - tr.bottom)}px ${tr.left - hr.left}px round 16px)`, opacity: 0.5 }, { clipPath: 'inset(0 0 0 0 round 16px)', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(0.22,1,0.36,1)' });
      }
      $('.icon-btn', detail).focus({ preventScroll: true });
    };
    tiles.forEach((t) => t.addEventListener('click', () => show(t)));
    host.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); close(); } });
  };

  /* ---------- запуск, перерисовка при смене ширины, состояния ---------- */
  function render(host) {
    const type = host.dataset.chart;
    if (!R[type]) return;
    if (!host.id) host.id = 'c' + Math.random().toString(36).slice(2, 8);
    R[type](host);
  }
  const play = (host) => { host.classList.remove('drawn'); void host.offsetWidth; GDK.soon(() => host.classList.add('drawn')); };
  GDK.chart = { render, play };
  GDK.ch = { el, mln, sum, mono, niceStep, scaleY, frame, grid, rows, money, pointer, at, yOn };
  GDK.chartInit = () => {
  const ro = new ResizeObserver((entries) => GDK.soon(() => {
    for (const en of entries) {
      const host = en.target, w = Math.round(en.contentRect.width);
      if (!w || host._w === w) continue;
      const first = host._w == null; host._w = w;
      if (host.dataset.chart === 'kpi') { if (first) render(host); continue; }
      render(host);
      if (!first) host.classList.add('drawn');
    }
  }));
  $$('[data-chart]').forEach((host) => {
    host.classList.add('chart');
    const w0 = Math.round(host.clientWidth);
    if (w0) { host._w = w0; render(host); } // первая отрисовка сразу, не дожидаясь наблюдателя
    ro.observe(host);
    host.addEventListener('gd:in', () => GDK.soon(() => host.classList.add('drawn')), { once: true });
    GDK.observe(host);
  });
  $$('[data-spark]').forEach((host) => {
    host.classList.add('chart'); spark(host, host.dataset.spark.split(',').map(Number));
    host.addEventListener('gd:in', () => host.classList.add('drawn'), { once: true }); GDK.observe(host);
  });
  };
  // переключатели состояния и вида у карточки графика
  document.addEventListener('gd:seg', (e) => {
    const seg = e.target;
    if (seg.dataset.role === 'state-all') {
      $$('.cc', seg.closest('.sec')).forEach((c) => {
        if (!$('.cc-state', c)) return;
        c.dataset.state = e.detail;
        const host = $('[data-chart]', c);
        if (e.detail === 'data' && host) play(host);
      });
      return;
    }
    const card = seg.closest('.cc');
    if (!card) return;
    if (seg.dataset.role === 'view') card.dataset.view = e.detail;
    if (seg.dataset.role === 'metric') { const host = $('[data-chart]', card); host.dataset.metric = e.detail; render(host); play(host); }
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-compare]');
    if (b) { const host = $('[data-chart]', b.closest('.cc')); const on = b.getAttribute('aria-pressed') === 'true'; host.dataset.compare = on ? 'on' : 'off'; host._cmp && host._cmp(on); }
    const r = e.target.closest('[data-retry]');
    if (r) {
      if (r.getAttribute('aria-busy') === 'true') return;
      const card = r.closest('.cc'); r.setAttribute('aria-busy', 'true');
      setTimeout(() => { r.removeAttribute('aria-busy'); const sec = card.closest('.sec'); $$('.cc', sec).forEach((c) => { c.dataset.state = 'data'; }); const seg = $('[data-role="state-all"]', sec); if (seg) { $$('button', seg).forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === 'data'))); GDK.placeSeg(seg); } const host = $('[data-chart]', card); host && play(host); GDK.toast('Данные обновлены'); }, 900);
    }
    const rp = e.target.closest('[data-replay]');
    if (rp) $$('[data-chart]', rp.closest('.cc, .sec')).forEach(play);
  });
})();
