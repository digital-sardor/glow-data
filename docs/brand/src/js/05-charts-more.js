/* Glow Data · издание 7 · новые виды графиков. Все числа — из window.GD (демо-кабинет).
   Правила те же: одна ось, сетка тише данных, линии и области сглажены монотонно (D-023),
   у каждого знака подсказка; легенда — кнопки, нажатие оставляет один ряд. */
(function () {
  'use strict';
  const { $, $$, fmt, tip, NB } = GDK;
  const { el, mln, sum, mono, scaleY, frame, grid, rows, money, pointer, at } = GDK.ch;
  const R = GDK.R, GD = window.GD, X = GD.x;
  const S = (i) => `var(--s${i + 1})`;
  const pctf = (v) => `${Math.round(v)}${NB}%`;
  const cnt = (v) => String(v);
  // столбец со скруглённым верхом (или правым краем для горизонтальных)
  const bar = (x, y, w, h, r = 4) => { r = Math.min(r, h, w / 2); return `M${x} ${y + h}V${y + r}a${r} ${r} 0 0 1 ${r}-${r}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}V${y + h}z`; };
  const hbar = (x, y, w, h, r = 4) => { r = Math.min(r, w, h / 2); return `M${x} ${y}H${x + w - r}a${r} ${r} 0 0 1 ${r} ${r}V${y + h - r}a${r} ${r} 0 0 1 -${r} ${r}H${x}z`; };
  const off = (host) => (host._off || (host._off = new Set()));
  const monthLabel = (i) => GD.months[i].label;
  const monthFull = (i) => `${GD.months[i].full} ${GD.months[i].year}`;
  function xLabels(f, n, cx, lab, small) {
    for (let i = 0; i < n; i++) if (!small || n <= 6 || i % 2 === 1 || i === n - 1) el('text', { x: cx(i), y: f.h - 10, 'text-anchor': 'middle', class: 'ax-t ax-x' + (i === n - 1 ? ' strong' : '') }, f.svg).textContent = lab(i);
  }
  function colHi(f, band) { return el('rect', { class: 'col-hi', y: f.m.t - 6, height: f.h - f.m.t - f.m.b + 6, width: band, rx: 8, opacity: 0 }, f.svg); }

  /* 1. Сгруппированные столбики: выручка и касса по месяцам */
  R.grouped = (host) => {
    const f = frame(host, 280, 220), ms = GD.months.slice(-6), n = ms.length, o = off(host);
    const keys = [['revenue', 'Выручка'], ['cash', 'Касса']].filter((_, k) => !o.has(k));
    const sc = scaleY(0, Math.max(...ms.flatMap((m) => keys.map(([k]) => m[k]))), f.m.t, f.h - f.m.b);
    grid(f, sc);
    const band = (f.w - f.m.l - f.m.r) / n, gap = 3, bw = Math.min(26, (band * 0.7 - gap) / Math.max(1, keys.length));
    const cx = (i) => f.m.l + band * (i + 0.5);
    const hi = colHi(f, band);
    const gs = ms.map((m, i) => {
      const g = el('g', { class: 'col' }, f.svg), total = keys.length * bw + (keys.length - 1) * gap;
      keys.forEach(([k], j) => {
        const ki = k === 'revenue' ? 0 : 1, y = sc.y(m[k]);
        el('path', { class: 'a-bar', style: `--i:${i * 2 + j}`, fill: S(ki), d: bar(cx(i) - total / 2 + j * (bw + gap), y, bw, sc.y(0) - y) }, g);
      });
      return g;
    });
    xLabels(f, n, cx, (i) => ms[i].label, f.small);
    pointer(host, f.svg, n, cx, (i) => {
      hi.setAttribute('x', cx(i) - band / 2); hi.setAttribute('opacity', 1); gs.forEach((g, k) => g.classList.toggle('dim', k !== i));
      const m = ms[i], list = [['revenue', 'Выручка', 0], ['cash', 'Касса', 1]].map(([k, l, c]) => ({ c: S(c), l, v: money(m[k]) }));
      const [px, py] = at(f.svg, cx(i), sc.y(Math.max(m.revenue, m.cash)));
      tip.show(rows(`${m.full} ${m.year}`, list, { l: m.cash >= m.revenue ? 'Касса больше на' : 'Выручка больше на', v: money(Math.abs(m.cash - m.revenue)) }), px, py - 8);
    }, () => { hi.setAttribute('opacity', 0); gs.forEach((g) => g.classList.remove('dim')); });
  };

  /* 2. Горизонтальные сгруппированные: услуги, этот месяц против прошлого */
  R.hgrouped = (host) => {
    host.textContent = '';
    const list = X.svcCompare, max = Math.max(...list.flatMap((r) => [r.cur, r.prev]));
    const cm = GD.months.at(-1).full, pm = GD.months.at(-2).full;
    const wrap = document.createElement('div'); wrap.className = 'hbars'; host.appendChild(wrap);
    wrap.innerHTML = list.map((r, i) => {
      const dlt = r.prev ? Math.round(((r.cur - r.prev) / r.prev) * 100) : 0;
      return `<button type="button" class="hb-row" style="--i:${i}" data-tip="<div class='tip-h'>${r.name}</div><div class='tip-r'><span><i style='background:var(--s1)'></i>${cm}</span><b>${fmt(r.cur)}${NB}сум</b></div><div class='tip-r'><span><i style='background:var(--seq-3)'></i>${pm}</span><b>${fmt(r.prev)}${NB}сум</b></div><div class='tip-r tip-sum'><span>Разница</span><b>${dlt > 0 ? '+' : dlt < 0 ? '−' : ''}${Math.abs(dlt)}${NB}%</b></div>">
<span class="hb-name">${r.name}</span>
<span class="hb-bars"><i class="hb-cur" style="--v:${((r.cur / max) * 100).toFixed(1)}"></i><i class="hb-prev" style="--v:${((r.prev / max) * 100).toFixed(1)}"></i></span>
<span class="hb-val"><b>${mln(r.cur, 1)}</b><small class="${dlt >= 0 ? 'up' : 'down'}">${dlt > 0 ? '+' : dlt < 0 ? '−' : ''}${Math.abs(dlt)}${NB}%</small></span></button>`;
    }).join('');
  };

  /* 3. Состав выручки по услугам: столбики с накоплением, области с накоплением, 100 % */
  R.composition = (host) => {
    const mode = host.dataset.mode || 'bars', pct = mode === 'pct';
    const f = frame(host, 290, 230), ms = X.svcMonths, n = ms.length, o = off(host);
    const vis = X.svcNames.map((_, k) => !o.has(k));
    const val = (m, k) => (vis[k] ? m.parts[k] : 0);
    const tot = (m) => m.parts.reduce((a, v, k) => a + (vis[k] ? v : 0), 0);
    const sc = pct ? scaleY(0, 100, f.m.t, f.h - f.m.b, 4) : scaleY(0, Math.max(...ms.map(tot)), f.m.t, f.h - f.m.b);
    grid(f, sc, pct ? (v) => `${v}${NB}%` : mln);
    const band = (f.w - f.m.l - f.m.r) / n, bw = Math.min(30, band * 0.6);
    const cx = (i) => f.m.l + band * (i + 0.5);
    const norm = (m, v) => (pct ? (tot(m) ? (v / tot(m)) * 100 : 0) : v);
    const hi = colHi(f, band);
    let gs = [];
    if (mode === 'area') {
      // границы слоёв: каждая сглажена монотонно; слой — область между соседними границами
      const bounds = [ms.map(() => 0)];
      X.svcNames.forEach((_, k) => bounds.push(ms.map((m, i) => bounds[k][i] + val(m, k))));
      for (let k = X.svcNames.length - 1; k >= 0; k--) {
        if (!vis[k]) continue;
        const up = bounds[k + 1].map((v, i) => [cx(i), sc.y(v)]), dn = bounds[k].map((v, i) => [cx(i), sc.y(v)]).reverse();
        const back = mono(dn).replace(/^M/, 'L');
        el('path', { class: 'a-fade st-area', style: `--i:${k * 3}`, fill: S(k), d: `${mono(up)}${back}Z` }, f.svg);
        el('path', { class: 'a-line st-edge', pathLength: 1, stroke: S(k), d: mono(up) }, f.svg);
      }
      const cross = el('line', { class: 'cross', y1: f.m.t, y2: f.h - f.m.b, opacity: 0 }, f.svg);
      gs = { cross };
    } else {
      gs = ms.map((m, i) => {
        const g = el('g', { class: 'col' }, f.svg); let acc = 0;
        const last = vis.lastIndexOf(true);
        X.svcNames.forEach((_, k) => {
          const v = norm(m, val(m, k)); if (!v) return;
          const y1 = sc.y(acc), y0 = sc.y(acc + v); acc += v;
          const hh = Math.max(1, y1 - y0 - (acc > v ? 2 : 0));
          el('path', { class: 'a-bar', style: `--i:${i}`, fill: S(k), d: bar(cx(i) - bw / 2, y0, bw, hh, k === last ? 4 : 0) }, g);
        });
        return g;
      });
    }
    xLabels(f, n, cx, (i) => ms[i].key === GD.months[i].key ? monthLabel(i) : '', f.small);
    pointer(host, f.svg, n, cx, (i) => {
      const m = ms[i];
      if (Array.isArray(gs)) { hi.setAttribute('x', cx(i) - band / 2); hi.setAttribute('opacity', 1); gs.forEach((g, k) => g.classList.toggle('dim', k !== i)); }
      else { gs.cross.setAttribute('x1', cx(i)); gs.cross.setAttribute('x2', cx(i)); gs.cross.setAttribute('opacity', 1); }
      const list = X.svcNames.map((l, k) => ({ c: S(k), l, v: pct ? pctf(norm(m, m.parts[k])) : money(m.parts[k]), k })).filter((r) => vis[r.k]).reverse();
      const [px, py] = at(f.svg, cx(i), sc.y(pct ? 100 : tot(m)));
      tip.show(rows(monthFull(i), list, { l: 'Итого', v: money(tot(m)) }), px, py - 8);
    }, () => { if (Array.isArray(gs)) { hi.setAttribute('opacity', 0); gs.forEach((g) => g.classList.remove('dim')); } else gs.cross.setAttribute('opacity', 0); });
  };

  /* 4. Линия со столбиками: визиты (столбики), клиенты (линия), новые клиенты (точки) — одна ось, одна единица */
  R.combo = (host) => {
    const f = frame(host, 280, 220), cs = X.counts, n = cs.length, o = off(host);
    const sc = scaleY(0, Math.max(...cs.map((c) => c.visits)), f.m.t, f.h - f.m.b);
    grid(f, sc, cnt);
    const band = (f.w - f.m.l - f.m.r) / n, bw = Math.min(26, band * 0.56);
    const cx = (i) => f.m.l + band * (i + 0.5);
    const hi = colHi(f, band);
    const gs = cs.map((c, i) => { const g = el('g', { class: 'col' }, f.svg); if (!o.has(0)) el('path', { class: 'a-bar', style: `--i:${i}`, fill: 'var(--seq-2)', d: bar(cx(i) - bw / 2, sc.y(c.visits), bw, sc.y(0) - sc.y(c.visits)) }, g); return g; });
    if (!o.has(1)) {
      const pts = cs.map((c, i) => [cx(i), sc.y(c.clients)]);
      el('path', { class: 'ln a-line', pathLength: 1, d: mono(pts) }, f.svg);
      pts.forEach((p, i) => el('circle', { class: 'ln-end a-fade', style: `--i:${i + 6}`, cx: p[0], cy: p[1], r: 3 }, f.svg));
    }
    if (!o.has(2)) cs.forEach((c, i) => el('rect', { class: 'combo-new a-fade', style: `--i:${i + 10}`, x: cx(i) - 4, y: sc.y(c.newClients) - 4, width: 8, height: 8, rx: 2, transform: `rotate(45 ${cx(i)} ${sc.y(c.newClients)})` }, f.svg));
    xLabels(f, n, cx, (i) => cs[i].label, f.small);
    pointer(host, f.svg, n, cx, (i) => {
      hi.setAttribute('x', cx(i) - band / 2); hi.setAttribute('opacity', 1); gs.forEach((g, k) => g.classList.toggle('dim', k !== i));
      const c = cs[i];
      const [px, py] = at(f.svg, cx(i), sc.y(c.visits));
      tip.show(rows(monthFull(i), [{ c: 'var(--seq-2)', l: 'Визиты', v: c.visits }, { c: 'var(--s1)', l: 'Клиенты', v: c.clients }, { c: 'var(--s2)', l: 'Новые', v: c.newClients }], { l: 'Визитов на клиента', v: (c.visits / c.clients).toFixed(1).replace('.', ',') }), px, py - 8);
    }, () => { hi.setAttribute('opacity', 0); gs.forEach((g) => g.classList.remove('dim')); });
  };

  /* 5. Круг и кольца: варианты */
  function arcPath(cx, cy, r0, r1, a0, a1) {
    const p = (r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const [x0, y0] = p(r1, a0), [x1, y1] = p(r1, a1);
    if (r0 <= 0) return `M${cx} ${cy}L${x0} ${y0}A${r1} ${r1} 0 ${large} 1 ${x1} ${y1}Z`;
    const [x2, y2] = p(r0, a1), [x3, y3] = p(r0, a0);
    return `M${x0} ${y0}A${r1} ${r1} 0 ${large} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${large} 0 ${x3} ${y3}Z`;
  }
  R.pie = (host) => {
    host.textContent = '';
    const kind = host.dataset.kind || 'pie';
    const by = GD.year.byMethod, total = sum(Object.values(by), (v) => v);
    const order = ['Наличные', 'Карта', 'Перевод'];
    const segs = order.map((l, i) => ({ l, v: by[l] || 0, c: S(i) }));
    const size = 160, c = size / 2;
    const svg = el('svg', { viewBox: `0 0 ${size} ${kind === 'half' ? size / 2 + 8 : size}`, class: 'plot pie-svg' }, host);
    const r1 = 74, r0 = kind === 'pie' ? 0 : kind === 'thin' ? 62 : 50;
    const span = kind === 'half' ? Math.PI : Math.PI * 2, start = kind === 'half' ? Math.PI : -Math.PI / 2;
    let a = start; const gapA = kind === 'pie' ? 0.012 : 0.02;
    const arcs = segs.map((s, i) => {
      const a1 = a + (s.v / total) * span;
      const p = el('path', { class: 'pie-s a-fade', style: `--i:${i * 4}`, fill: s.c, d: arcPath(c, c, r0, r1, a + gapA / 2, a1 - gapA / 2), tabindex: 0, 'aria-label': `${s.l}: ${Math.round((s.v / total) * 100)} %` }, svg);
      if (kind === 'pie') p.setAttribute('stroke', 'var(--surface)');
      a = a1; return p;
    });
    const mid = document.createElement('div'); mid.className = 'pie-mid ' + kind; host.appendChild(mid);
    const show = (i) => {
      arcs.forEach((p, k) => p.classList.toggle('dim', i >= 0 && k !== i));
      if (kind === 'pie') return;
      const s = i >= 0 ? segs[i] : segs[0];
      mid.innerHTML = `<b>${Math.round((s.v / total) * 100)}${NB}%</b><small>${s.l.toLowerCase()}</small>`;
    };
    show(-1);
    arcs.forEach((p, i) => {
      const tipHtml = rows(segs[i].l, [{ l: 'За 12 месяцев', v: money(segs[i].v) }, { l: 'Доля', v: pctf((segs[i].v / total) * 100) }]);
      p.addEventListener('pointerenter', (e) => { show(i); tip.show(tipHtml, e.clientX, e.clientY - 12); });
      p.addEventListener('pointerdown', (e) => { show(i); tip.show(tipHtml, e.clientX, e.clientY - 12); });
      p.addEventListener('focus', () => { show(i); const r = p.getBoundingClientRect(); tip.show(tipHtml, r.left + r.width / 2, r.top - 6); });
      p.addEventListener('blur', () => { show(-1); tip.hide(); });
    });
    svg.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') { show(-1); tip.hide(); } });
  };

  /* 6. Кольцо цели: курс клиента, шаги плана */
  R.goal = (host) => {
    host.textContent = '';
    const st = X.steps, done = st.filter((s) => s.status === 'сделано').length, n = st.length || 1;
    const size = 132, c = size / 2, r = 54, sw = 12, C = 2 * Math.PI * r, g = 6;
    const svg = el('svg', { viewBox: `0 0 ${size} ${size}`, class: 'plot goal-svg', role: 'img', 'aria-label': `Курс: сделано ${done} из ${n} процедур` }, host);
    st.forEach((s, i) => {
      const len = C / n - g;
      el('circle', { cx: c, cy: c, r, fill: 'none', 'stroke-width': sw, 'stroke-linecap': 'round', class: 'goal-seg ' + (s.status === 'сделано' ? 'done' : 'todo') + (s.status === 'сделано' ? ' arc' : ''), 'stroke-dasharray': `${len} ${C}`, style: `--len:${len};--i:${i}`, transform: `rotate(${(i / n) * 360 - 90 + (g / C) * 180} ${c} ${c})` }, svg);
    });
    const mid = document.createElement('div'); mid.className = 'goal-mid';
    mid.innerHTML = `<b>${done}<span>/${n}</span></b><small>процедур</small>`; host.appendChild(mid);
  };

  /* 7. Водопад кассы за год: способы оплаты, возвраты, итог */
  R.yearfall = (host) => {
    const f = frame(host, 260, 220), by = GD.year.byMethod;
    const steps = [['Наличные', by['Наличные'] || 0, 2], ['Карта', by['Карта'] || 0, 2], ['Перевод', by['Перевод'] || 0, 2], ['Возвраты', -GD.year.refunds, 3], ['Касса за год', GD.year.cash, 1]];
    const sc = scaleY(0, GD.year.cashIn, f.m.t, f.h - f.m.b);
    grid(f, sc);
    const n = steps.length, band = (f.w - f.m.l - f.m.r) / n, bw = Math.min(56, band * 0.62), cx = (i) => f.m.l + band * (i + 0.5);
    let acc = 0;
    steps.forEach(([l, v, kind], i) => {
      const from = kind === 1 ? 0 : acc, to = kind === 1 ? v : acc + v;
      const y0 = sc.y(Math.max(from, to)), hh = Math.max(2, Math.abs(sc.y(from) - sc.y(to)));
      const fill = kind === 1 ? 'var(--s1)' : kind === 3 ? 'var(--bad)' : 'var(--seq-3)';
      el('path', { class: 'a-bar' + (v < 0 ? ' neg' : ''), style: `--i:${i * 3}`, fill, d: bar(cx(i) - bw / 2, y0, bw, hh, kind === 3 ? 2 : 4), 'data-tip': `<div class='tip-h'>${l}</div><b>${v < 0 ? '−' : ''}${fmt(Math.abs(v))}${NB}сум</b>` }, f.svg);
      if (i < n - 1) el('line', { class: 'wf-link', x1: cx(i) + bw / 2, x2: cx(i + 1) - bw / 2, y1: sc.y(to), y2: sc.y(to) }, f.svg);
      el('text', { x: cx(i), y: y0 - 6, 'text-anchor': 'middle', class: 'lab a-fade', style: `--i:${i * 3 + 4}` }, f.svg).textContent = (v < 0 ? '−' : kind === 2 ? '+' : '') + mln(Math.abs(v), 1);
      el('text', { x: cx(i), y: f.h - 10, 'text-anchor': 'middle', class: 'ax-t ax-x' + (kind === 1 ? ' strong' : '') }, f.svg).textContent = f.small && l.length > 8 ? l.split(' ')[0] : l;
      if (kind !== 1) acc = to;
    });
  };

  /* 8. Календарь загрузки: каждый день периода, неделя — столбец */
  R.calendar = (host) => {
    host.textContent = '';
    const days = X.days, max = Math.max(...days.map((d) => d.visits)) || 1;
    const narrow = host.clientWidth < 620;
    const from = narrow ? days.length - 7 * 18 : 0; // на телефоне — последние 18 недель
    const list = days.slice(Math.max(0, from));
    const lead = (new Date(list[0].date + 'T00:00:00Z').getUTCDay() + 6) % 7;
    const cells = Array(lead).fill(null).concat(list);
    const weeks = Math.ceil(cells.length / 7);
    const wrap = document.createElement('div'); wrap.className = 'cal'; wrap.style.setProperty('--w', weeks); host.appendChild(wrap);
    const lvl = (v) => (v === 0 ? 0 : Math.min(5, Math.ceil((v / max) * 5)));
    const MG = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
    let heads = '';
    for (let w = 0; w < weeks; w++) { const d = cells[w * 7] || cells[w * 7 + 6]; const day = d && Number(d.date.slice(8)); heads += `<span>${d && day <= 7 ? GD.months.find((m) => m.key === d.date.slice(0, 7))?.label ?? '' : ''}</span>`; }
    const today = GD.today.date;
    wrap.innerHTML = `<div class="cal-m">${heads}</div><div class="cal-d"><span>Пн</span><span></span><span>Ср</span><span></span><span>Пт</span><span></span><span>Вс</span></div><div class="cal-g" data-in>${cells.map((d, i) => d ? `<i class="cal-c l${lvl(d.visits)}${d.date === today ? ' now' : ''}${d.date > today ? ' fut' : ''}" style="--i:${Math.floor(i / 7)}" data-tip="<div class='tip-h'>${Number(d.date.slice(8))} ${MG[Number(d.date.slice(5, 7)) - 1]}${d.date === today ? ', сегодня' : ''}</div>${d.visits ? `<b>${d.visits}</b> ${d.visits === 1 ? 'визит' : d.visits < 5 ? 'визита' : 'визитов'} · выручка <b>${fmt(d.revenue)}${NB}сум</b>` : (d.date > today ? 'Ещё не наступил' : 'Визитов нет')}"></i>` : '<i class="cal-c pad"></i>').join('')}</div>`;
  };

  /* 9. Воронка повторных визитов */
  R.funnel = (host) => {
    host.textContent = '';
    const fs = X.funnel, top = fs[0].clients;
    const lab = (n) => (n === 1 ? 'Пришли хотя бы раз' : `${n} и больше визитов`);
    host.innerHTML = `<div class="fun" data-in>${fs.map((s, i) => `<div class="fun-r" style="--v:${((s.clients / top) * 100).toFixed(1)};--i:${i}"><span class="fun-l">${lab(s.n)}</span><span class="fun-bar"><i data-tip="<div class='tip-h'>${lab(s.n)}</div><b>${s.clients}</b> из ${top} клиентов · ${Math.round((s.clients / top) * 100)}${NB}%"></i></span><b class="fun-v">${s.clients}</b>${i ? `<small class="fun-c">${Math.round((s.clients / fs[i - 1].clients) * 100)}${NB}% от шага выше</small>` : '<small class="fun-c">все клиенты кабинета</small>'}</div>`).join('')}</div>`;
  };

  /* 10. «Пуля»: факт месяца против ориентира и диапазона за год */
  R.bullet = (host) => {
    host.textContent = '';
    const ms = GD.months, c = ms.at(-1), prev3 = ms.slice(-4, -1);
    const items = [['revenue', 'Выручка', true], ['cash', 'Касса', true], ['margin', 'После затрат', true], ['visits', 'Визиты', false]];
    host.innerHTML = `<div class="bul" data-in>${items.map(([k, l, isMoney], i) => {
      const vals = ms.map((m) => m[k]), lo = Math.min(...vals), hi = Math.max(...vals), mid = [...vals].sort((a, b) => a - b)[Math.floor(vals.length / 2)];
      const ref = Math.round(sum(prev3, (m) => m[k]) / 3), top = hi * 1.08, P = (v) => ((v / top) * 100).toFixed(1);
      const f = isMoney ? (v) => mln(v, 1) : String, unit = isMoney ? 'млн' : '';
      return `<div class="bul-r" style="--i:${i}"><div class="bul-h"><span>${l}</span><b>${f(c[k])}${unit ? NB + unit : ''}</b><small class="${c[k] >= ref ? 'up' : 'down'}">${c[k] >= ref ? 'выше' : 'ниже'} ориентира ${f(ref)}</small></div>
<div class="bul-t" data-tip="<div class='tip-h'>${l} · ${c.full}</div><div class='tip-r'><span>Факт</span><b>${f(c[k])} ${unit}</b></div><div class='tip-r'><span>Ориентир: среднее за 3 месяца</span><b>${f(ref)} ${unit}</b></div><div class='tip-r'><span>Год: от — до</span><b>${f(lo)} — ${f(hi)}</b></div>"><i class="bul-b1" style="--v:${P(lo)}"></i><i class="bul-b2" style="--a:${P(lo)};--v:${P(mid)}"></i><i class="bul-b3" style="--a:${P(mid)};--v:${P(hi)}"></i><i class="bul-f" style="--v:${P(c[k])}"></i><i class="bul-ref" style="--v:${P(ref)}"></i></div></div>`;
    }).join('')}</div>`;
  };

  /* 11. Разброс: клиенты, визиты за год против выручки; должники отмечены */
  R.scatter = (host) => {
    const f = frame(host, 300, 240), cl = GD.clients;
    f.m.l = f.small ? 34 : 44; f.m.b = 36;
    const xmax = Math.max(...cl.map((c) => c.visits)) + 1;
    const sc = scaleY(0, Math.max(...cl.map((c) => c.revenue)), f.m.t, f.h - f.m.b);
    grid(f, sc);
    const xs = (v) => f.m.l + 8 + ((f.w - f.m.l - f.m.r - 16) * v) / xmax;
    for (let v = 0; v <= xmax; v += xmax > 12 ? 4 : 2) el('text', { x: xs(v), y: f.h - 16, 'text-anchor': 'middle', class: 'ax-t' }, f.svg).textContent = v;
    el('text', { x: f.w - f.m.r, y: f.h - 2, 'text-anchor': 'end', class: 'ax-t' }, f.svg).textContent = 'визитов за год →';
    const dots = cl.map((c, i) => {
      const debt = c.balance < 0, adv = c.balance > 0;
      return el('circle', { class: 'sc-dot a-fade' + (debt ? ' debt' : adv ? ' adv' : ''), style: `--i:${i % 12}`, cx: xs(c.visits), cy: sc.y(c.revenue), r: f.small ? 4.5 : 5.5 }, f.svg);
    });
    const order = cl.map((c, i) => i).sort((a, b) => cl[a].visits - cl[b].visits || cl[a].revenue - cl[b].revenue);
    pointer(host, f.svg, order.length, (k) => xs(cl[order[k]].visits), (k, e) => {
      // ближайшая точка по двум осям, а не только по горизонтали
      let best = order[k];
      if (e) { const r = f.svg.getBoundingClientRect(), vb = f.svg.viewBox.baseVal; const px = ((e.clientX - r.left) / r.width) * vb.width, py = ((e.clientY - r.top) / r.height) * vb.height; let bd = Infinity; cl.forEach((c, i) => { const dd = (xs(c.visits) - px) ** 2 + (sc.y(c.revenue) - py) ** 2; if (dd < bd) { bd = dd; best = i; } }); }
      dots.forEach((d, i) => d.classList.toggle('on', i === best));
      const c = cl[best];
      const [x, y] = at(f.svg, xs(c.visits), sc.y(c.revenue));
      tip.show(rows(c.name, [{ l: 'Визитов', v: c.visits }, { l: 'Выручка', v: money(c.revenue) }, { l: c.balance < 0 ? 'Долг' : c.balance > 0 ? 'Аванс' : 'Расчёты', v: c.balance ? money(Math.abs(c.balance)) : 'сошлись' }]), x, y - 10);
    }, () => dots.forEach((d) => d.classList.remove('on')));
  };

  /* 12. Мини-графики разных видов */
  R.sparkset = (host) => {
    host.textContent = '';
    const ms = GD.months, rev = ms.map((m) => m.revenue), vis = X.counts.map((c) => c.visits), cash = ms.map((m) => m.cash);
    const dif = cash.slice(1).map((v, i) => v - cash[i]);
    const cards = [
      ['Линия', 'Выручка, 12 месяцев', mln(rev.at(-1), 1) + ' млн', (h) => GDK.spark(h, rev)],
      ['Столбики', 'Визиты по месяцам', `${vis.at(-1)} визитов`, (h) => mini(h, vis, 'bars')],
      ['Плюс и минус', 'Касса к прошлому месяцу', (dif.at(-1) > 0 ? '+' : '−') + mln(Math.abs(dif.at(-1)), 1) + ' млн', (h) => mini(h, dif, 'wl')],
      ['Минимум и максимум', 'Выручка, точки крайних месяцев', `от ${mln(Math.min(...rev), 1)} до ${mln(Math.max(...rev), 1)}`, (h) => mini(h, rev, 'minmax')],
    ];
    host.innerHTML = `<div class="sparks">${cards.map(([t, s, v], i) => `<div class="spk"><div class="spk-h"><span>${t}</span><small>${s}</small></div><div class="spk-p" data-k="${i}"></div><b>${v}</b></div>`).join('')}</div>`;
    cards.forEach((c, i) => c[3]($(`[data-k="${i}"]`, host)));
  };
  function mini(host, vals, kind) {
    host.textContent = '';
    const w = Math.max(80, Math.round(host.clientWidth) || 140), h = 40, pad = 4;
    const svg = el('svg', { viewBox: `0 0 ${w} ${h}`, class: 'spark' }, host);
    if (kind === 'bars' || kind === 'wl') {
      const n = vals.length, bw = (w - pad * 2) / n, max = Math.max(...vals.map(Math.abs)) || 1;
      vals.forEach((v, i) => {
        const x = pad + i * bw + 1, last = i === n - 1;
        if (kind === 'bars') { const hh = Math.max(2, (v / max) * (h - pad * 2)); el('rect', { class: 'a-bar', style: `--i:${i}`, x, y: h - pad - hh, width: bw - 2, height: hh, rx: 1.5, fill: last ? 'var(--s1)' : 'var(--seq-3)' }, svg); }
        else { const hh = Math.max(2, (Math.abs(v) / max) * (h / 2 - pad)); el('rect', { class: 'a-bar' + (v < 0 ? ' neg' : ''), style: `--i:${i}`, x, y: v >= 0 ? h / 2 - hh : h / 2 + 1, width: bw - 2, height: hh, rx: 1.5, fill: v >= 0 ? 'var(--good)' : 'var(--bad)', opacity: last ? 1 : 0.55 }, svg); }
      });
      if (kind === 'wl') el('line', { x1: 0, x2: w, y1: h / 2 + 0.5, y2: h / 2 + 0.5, class: 'ax-zero' }, svg);
      return;
    }
    const lo = Math.min(...vals), hi = Math.max(...vals), k = hi - lo || 1;
    const pts = vals.map((v, i) => [pad + ((w - pad * 2) * i) / (vals.length - 1), h - pad - ((v - lo) / k) * (h - pad * 2)]);
    el('path', { class: 'spark-l a-line', pathLength: 1, d: mono(pts) }, svg);
    const iMin = vals.indexOf(lo), iMax = vals.indexOf(hi);
    el('circle', { class: 'spk-min a-fade', cx: pts[iMin][0], cy: pts[iMin][1], r: 3 }, svg);
    el('circle', { class: 'spk-max a-fade', cx: pts[iMax][0], cy: pts[iMax][1], r: 3 }, svg);
  }

  /* легенда-кнопки: нажатие прячет ряд, двойное — оставляет только его */
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-series]');
    if (!b) return;
    const card = b.closest('.cc'), host = $('[data-chart]', card), k = Number(b.dataset.series), o = off(host);
    const all = $$('[data-series]', card).length;
    if (o.has(k)) o.delete(k); else if (o.size < all - 1) o.add(k); // хотя бы один ряд остаётся
    $$('[data-series]', card).forEach((x) => x.setAttribute('aria-pressed', String(!o.has(Number(x.dataset.series)))));
    GDK.chart.render(host); host.classList.add('drawn');
  });
  document.addEventListener('dblclick', (e) => {
    const b = e.target.closest('[data-series]');
    if (!b) return;
    const card = b.closest('.cc'), host = $('[data-chart]', card), k = Number(b.dataset.series), o = off(host);
    o.clear(); $$('[data-series]', card).forEach((x) => { const j = Number(x.dataset.series); if (j !== k) o.add(j); x.setAttribute('aria-pressed', String(j === k)); });
    GDK.chart.render(host); host.classList.add('drawn');
  });
  document.addEventListener('gd:seg', (e) => {
    const seg = e.target;
    if (seg.dataset.role !== 'mode') return;
    const host = $('[data-chart]', seg.closest('.cc'));
    host.dataset.mode = e.detail; GDK.chart.render(host); GDK.chart.play(host);
  });
})();
