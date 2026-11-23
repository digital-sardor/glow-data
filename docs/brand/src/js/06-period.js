/* Glow Data · издание 7 · выбор периода и сравнения (D-028).
   Живой образец: суммы считаются по дням демо-кабинета (GD.x.days). Будущее и время до первой записи закрыты. */
(function () {
  'use strict';
  const root = document.querySelector('[data-period]');
  if (!root) return;
  const { $, $$, fmt, NB, tip } = GDK;
  const { el, mono, scaleY, frame, grid, mln, pointer, at, rows, money } = GDK.ch;
  const days = GD.x.days, byDate = Object.fromEntries(days.map((d) => [d.date, d]));
  const TODAY = GD.today.date, FIRST = GD.period.from;
  const MG = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const MS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const MN = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const D = (iso) => new Date(iso + 'T00:00:00Z');
  const iso = (dt) => dt.toISOString().slice(0, 10);
  const add = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const len = (a, b) => Math.round((D(b) - D(a)) / 864e5) + 1;
  const addMonths = (s, n) => { const d = D(s), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); return iso(d); };
  const mStart = (s) => s.slice(0, 8) + '01';
  const mEnd = (s) => iso(new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7), 0)));
  const nice = (a, b, short) => {
    const M = short ? MS : MG, da = +a.slice(8), db = +b.slice(8), ma = +a.slice(5, 7) - 1, mb = +b.slice(5, 7) - 1, ya = a.slice(0, 4), yb = b.slice(0, 4);
    if (a === b) return `${da}${NB}${M[ma]}${ya !== TODAY.slice(0, 4) ? ' ' + ya : ''}`;
    if (ma === mb && ya === yb) return `${da}–${db}${NB}${M[mb]}${yb !== TODAY.slice(0, 4) ? ' ' + yb : ''}`;
    return `${da}${NB}${M[ma]}${ya !== yb ? ' ' + ya : ''} – ${db}${NB}${M[mb]}${yb !== TODAY.slice(0, 4) || ya !== yb ? ' ' + yb : ''}`;
  };
  const plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c);
  const qStart = (s) => `${s.slice(0, 4)}-${String(Math.floor((+s.slice(5, 7) - 1) / 3) * 3 + 1).padStart(2, '0')}-01`;

  const PRESETS = [
    ['today', 'Сегодня', () => [TODAY, TODAY]],
    ['yesterday', 'Вчера', () => [add(TODAY, -1), add(TODAY, -1)]],
    ['7d', '7 дней', () => [add(TODAY, -6), TODAY]],
    ['30d', '30 дней', () => [add(TODAY, -29), TODAY]],
    ['this-month', 'Этот месяц', () => [mStart(TODAY), TODAY]],
    ['last-month', 'Прошлый месяц', () => { const s = addMonths(mStart(TODAY), -1); return [s, mEnd(s)]; }],
    ['quarter', 'Этот квартал', () => [qStart(TODAY), TODAY]],
    ['ytd', 'С начала года', () => [`${TODAY.slice(0, 4)}-01-01`, TODAY]],
    ['12m', '12 месяцев', () => [add(addMonths(TODAY, -12), 1), TODAY]],
    ['all', 'Всё время', () => [FIRST, TODAY]],
  ];
  const CMP = [['prev', 'Предыдущий период'], ['month', 'Месяц назад'], ['year', 'Год назад'], ['custom', 'Свой отрезок']];

  // состояние: применённое и черновик в окне
  const init = { p: 'this-month', a: mStart(TODAY), b: TODAY, cmp: true, mode: 'prev', ca: null, cb: null };
  let applied = { ...init }, draft = { ...init }, pick = null, hover = null, target = 'main', view = mStart(TODAY);

  const cmpRange = (s) => {
    if (!s.cmp) return null;
    if (s.mode === 'prev') {
      // как web/lib/periods.ts: для месяца — те же дни прошлого месяца, квартал — на 3 месяца, год — на 12
      const k = { 'this-month': 1, 'last-month': 1, quarter: 3, ytd: 12, '12m': 12 }[s.p];
      if (k) return [addMonths(s.a, -k), addMonths(s.b, -k)];
      const n = len(s.a, s.b); return [add(s.a, -n), add(s.a, -1)];
    }
    if (s.mode === 'month') return [addMonths(s.a, -1), addMonths(s.b, -1)];
    if (s.mode === 'year') return [addMonths(s.a, -12), addMonths(s.b, -12)];
    return s.ca && s.cb ? [s.ca, s.cb] : null;
  };
  const stats = (a, b) => {
    let revenue = 0, cash = 0, visits = 0, covered = 0;
    for (let d = a; d <= b; d = add(d, 1)) { const x = byDate[d]; if (x) { revenue += x.revenue; cash += x.cash; visits += x.visits; covered++; } }
    return { revenue, cash, visits, n: len(a, b), covered };
  };

  /* ---------- календарь на два месяца ---------- */
  const cal = $('[data-pp-cal]', root);
  function month(first) {
    const lead = (D(first).getUTCDay() + 6) % 7, n = +mEnd(first).slice(8);
    const cr = cmpRange(draft);
    let a = draft.a, b = draft.b;
    if (pick && target === 'main') { a = pick; b = hover && hover >= pick ? hover : pick; if (hover && hover < pick) { a = hover; b = pick; } }
    let ca = cr && cr[0], cb = cr && cr[1];
    if (pick && target === 'cmp') { ca = pick; cb = hover && hover >= pick ? hover : pick; if (hover && hover < pick) { ca = hover; cb = pick; } }
    let h = `<div class="pp-m"><div class="pp-mh">${MN[+first.slice(5, 7) - 1]} ${first.slice(0, 4)}</div><div class="pp-wd">${['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((w) => `<span>${w}</span>`).join('')}</div><div class="pp-g" role="grid">`;
    h += '<span></span>'.repeat(lead);
    for (let i = 1; i <= n; i++) {
      const d = first.slice(0, 8) + String(i).padStart(2, '0');
      const off = d > TODAY || d < FIRST;
      const inM = d >= a && d <= b, inC = ca && d >= ca && d <= cb;
      const cls = ['pp-d', inM && 'in', d === a && 'a', d === b && 'b', inC && 'cin', d === ca && 'ca', d === cb && 'cb', d === TODAY && 'now', off && 'off'].filter(Boolean).join(' ');
      h += `<button type="button" class="${cls}" data-d="${d}" ${off ? 'disabled aria-disabled="true"' : ''} aria-pressed="${inM}" aria-label="${i} ${MG[+d.slice(5, 7) - 1]}${off ? (d > TODAY ? ', будущее' : ', данных нет') : ''}" tabindex="${d === (pick || draft.b) ? 0 : -1}"><span>${i}</span></button>`;
    }
    return h + '</div></div>';
  }
  function drawCal() {
    const left = addMonths(view, -1);
    const one = root.offsetWidth < 640;
    cal.innerHTML = `<button type="button" class="icon-btn icon-btn-sm pp-prev" data-pp-nav="-1" aria-label="Прошлый месяц" ${left <= mStart(FIRST) && one ? '' : left < mStart(FIRST) ? 'disabled' : ''}><svg class="i" aria-hidden="true"><use href="#i-chevron-left"/></svg></button>${one ? '' : month(left)}${month(view)}<button type="button" class="icon-btn icon-btn-sm pp-next" data-pp-nav="1" aria-label="Следующий месяц" ${view >= mStart(TODAY) ? 'disabled' : ''}><svg class="i" aria-hidden="true"><use href="#i-chevron-right"/></svg></button>`;
  }

  /* ---------- остальное окно ---------- */
  const fmtIn = (s) => (s ? `${s.slice(8)}.${s.slice(5, 7)}.${s.slice(0, 4)}` : '');
  const parseIn = (v) => { const m = v.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/); if (!m) return null; const s = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; return isNaN(D(s)) || iso(D(s)) !== s ? null : s; };
  function drawWin() {
    $$('[data-pp-preset]', root).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ppPreset === draft.p)));
    $('[data-pp-in="a"]', root).value = fmtIn(draft.a); $('[data-pp-in="b"]', root).value = fmtIn(draft.b);
    const sw = $('[data-pp-cmp]', root); sw.setAttribute('aria-checked', String(draft.cmp));
    $$('[data-pp-mode]', root).forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.ppMode === draft.mode)); b.disabled = !draft.cmp; });
    const cr = cmpRange(draft);
    root.querySelector('.pp-cmpline').hidden = !(draft.cmp && draft.mode === 'custom');
    $('[data-pp-in="ca"]', root).value = fmtIn(draft.ca); $('[data-pp-in="cb"]', root).value = fmtIn(draft.cb);
    $$('[data-pp-target]', root).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ppTarget === target)));
    const n = len(draft.a, draft.b);
    let sum = `<b>${nice(draft.a, draft.b)}</b> · ${n} ${plural(n, 'день', 'дня', 'дней')}`;
    if (cr) { const m = len(cr[0], cr[1]); sum += ` <span class="pp-vs">к</span> <b>${nice(cr[0], cr[1])}</b> · ${m} ${plural(m, 'день', 'дня', 'дней')}${m !== n ? ' <span class="tag tag-warn pp-neq">≠ длина</span>' : ''}`; }
    else if (draft.cmp) sum += ' <span class="pp-vs">— выберите отрезок для сравнения</span>';
    $('[data-pp-sum]', root).innerHTML = sum;
    const err = $('[data-pp-err]', root); err.hidden = true; $('[data-pp-apply]', root).removeAttribute('aria-disabled');
    drawCal();
    const url = `?p=${draft.p}${draft.p === 'custom' ? `&from=${draft.a}&to=${draft.b}` : ''}${draft.cmp ? `&cmp=${draft.mode}${draft.mode === 'custom' && draft.ca ? `&cfrom=${draft.ca}&cto=${draft.cb}` : ''}` : ''}`;
    $('[data-pp-url]', root).textContent = url;
    root.dataset.ppState = pick ? 'first' : 'range';
    $('[data-pp-statelabel]', root).textContent = pick ? 'Выбран первый край — нажмите второй' : 'Отрезок выбран';
  }
  function error(text) { const e = $('[data-pp-err]', root); e.hidden = false; $('[data-pp-apply]', root).setAttribute('aria-disabled', 'true'); $('span', e).textContent = text; root.dataset.ppState = 'error'; $('[data-pp-statelabel]', root).textContent = 'Ошибка ввода'; }

  /* ---------- результат: кнопка, плитки, линия ---------- */
  function drawResult() {
    const s = applied, cr = cmpRange(s);
    const n = len(s.a, s.b);
    // как в приложении (D-038): «Этот месяц · 1–23 ноя» в кнопке, сравнение — подписью рядом
    const pre = PRESETS.find((x) => x[0] === s.p);
    $('[data-pp-trigger] b', root).textContent = pre && s.p !== 'custom' ? pre[1] : nice(s.a, s.b, true);
    const sm = $('[data-pp-trigger] small', root); sm.textContent = pre && s.p !== 'custom' ? nice(s.a, s.b, true) : ''; sm.hidden = !sm.textContent;
    const cap = $('[data-pp-caption]', root);
    if (cap) { const m = cr ? len(cr[0], cr[1]) : 0; cap.textContent = cr ? `Сравнение с ${nice(cr[0], cr[1])}${m !== n ? ` · отрезки разной длины: ${n} ${plural(n, 'день', 'дня', 'дней')} и ${m} ${plural(m, 'день', 'дня', 'дней')}, главное — в среднем за день` : ''}` : 'Сравнение выключено'; }
    $$('[data-pp-tlabel]', root).forEach((x) => { x.textContent = nice(s.a, s.b, true); });
    const A = stats(s.a, s.b), B = cr ? stats(cr[0], cr[1]) : null;
    const diffLen = B && B.n !== A.n;
    const tiles = [['revenue', 'Выручка', true], ['cash', 'Касса', true], ['visits', 'Визиты', false]].map(([k, l, isM]) => {
      const v = A[k], f = (x) => (isM ? `${mln(x, 2)}${NB}млн` : String(x));
      let cmpHtml = '<div class="pp-k-cmp muted">Сравнение выключено</div>';
      if (B) {
        if (!B.covered) cmpHtml = `<div class="pp-k-cmp muted">${GDK.icon ? '' : ''}Нет базы: данных за ${nice(cr[0], cr[1], true)} нет</div>`;
        else {
          const p = B[k] ? Math.round(((v - B[k]) / Math.abs(B[k])) * 100) : 0;
          const ad = v / A.n, bd = B[k] / B.n, pd = bd ? Math.round(((ad - bd) / Math.abs(bd)) * 100) : 0;
          const dl = (x) => `<span class="delta delta-${x > 0 ? 'good' : x < 0 ? 'bad' : 'flat'}">${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x)}${NB}%</span>`;
          const per = (x) => (isM ? `${mln(x, 2)}${NB}млн` : x.toFixed(2).replace('.', ','));
          cmpHtml = `<div class="pp-k-cmp"><span>${diffLen ? '<i class="pp-neq-i" data-tip="Отрезки разной длины. Сравнивайте среднее за день">≠</i>' : ''}Сумма ${dl(p)} <small>было ${f(B[k])}</small></span><span>В день ${per(ad)} ${dl(pd)} <small>было ${per(bd)}</small></span></div>`;
        }
      }
      return `<div class="pp-k${diffLen ? ' neq' : ''}"><div class="kpi-l">${l}</div><div class="pp-k-v">${isM ? `${fmt(v)}<i class="pp-unit">${NB}сум</i>` : f(v)}</div>${cmpHtml}</div>`;
    }).join('');
    $('[data-pp-tiles]', root).innerHTML = tiles;
    drawLine(s.a, s.b, cr);
  }
  function drawLine(a, b, cr) {
    const host = $('[data-pp-line]', root);
    host.textContent = '';
    const f = frame(host, 240, 200);
    const cum = (x, y) => { const out = []; let acc = 0; for (let d = x; d <= y; d = add(d, 1)) { acc += byDate[d] ? byDate[d].revenue : 0; out.push({ d, v: acc, has: !!byDate[d] }); } return out; };
    const A = cum(a, b), B = cr ? cum(cr[0], cr[1]) : [];
    const n = Math.max(A.length, B.length);
    if (n < 3) { host.innerHTML = `<div class="pp-few">${A.length === 1 ? 'Один день' : 'Два дня'} — линия не рисуется, достаточно чисел в плитках.</div>`; return; }
    const sc = scaleY(0, Math.max(1, ...A.map((p) => p.v), ...B.filter((p) => p.has).map((p) => p.v)), f.m.t, f.h - f.m.b);
    grid(f, sc);
    const x = (i) => f.m.l + 6 + ((f.w - f.m.l - f.m.r - 12) * i) / (n - 1);
    const step = Math.max(1, Math.ceil(n / (f.small ? 5 : 8)));
    for (let i = 0; i < n; i += step) el('text', { x: x(i), y: f.h - 9, 'text-anchor': 'middle', class: 'ax-t' }, f.svg).textContent = `день ${i + 1}`;
    const thin = (arr) => arr.map((p, i) => [x(i), sc.y(p.v)]).filter((_, i, all) => n <= 40 || i % Math.ceil(n / 40) === 0 || i === all.length - 1);
    const Bh = B.filter((p) => p.has);
    if (Bh.length > 1) el('path', { class: 'ln-prev', d: mono(thin(B.slice(B.findIndex((p) => p.has)))).replace(/^M[\d.]+/, (m) => m) }, f.svg);
    el('path', { class: 'ln a-line', pathLength: 1, d: mono(thin(A)) }, f.svg);
    host.classList.add('drawn');
    const cross = el('line', { class: 'cross', y1: f.m.t, y2: f.h - f.m.b, opacity: 0 }, f.svg);
    pointer(host, f.svg, n, x, (i) => {
      cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('opacity', 1);
      const list = [];
      if (A[i]) list.push({ c: 'var(--s1)', l: nice(A[i].d, A[i].d, true), v: money(A[i].v) });
      if (B[i]) list.push({ c: 'var(--ink-4)', l: nice(B[i].d, B[i].d, true), v: B[i].has ? money(B[i].v) : 'нет данных' });
      const [px, py] = at(f.svg, x(i), sc.y(A[i] ? A[i].v : 0));
      tip.show(rows(`День ${i + 1} отрезка, накопленным итогом`, list), px, py - 8, { follow: true });
    }, () => cross.setAttribute('opacity', 0));
  }

  /* ---------- события ---------- */
  root.addEventListener('click', (e) => {
    const t = e.target;
    const pr = t.closest('[data-pp-preset]');
    if (pr) { const P = PRESETS.find((p) => p[0] === pr.dataset.ppPreset); if (P) { [draft.a, draft.b] = P[2](); draft.p = P[0]; view = mStart(draft.b); pick = null; target = 'main'; drawWin(); } return; }
    const d = t.closest('[data-d]');
    if (d && !d.disabled) {
      const v = d.dataset.d;
      if (!pick) { pick = v; hover = null; drawWin(); $(`[data-d="${v}"]`, root)?.focus(); return; }
      const [x, y] = v < pick ? [v, pick] : [pick, v];
      if (target === 'main') { draft.a = x; draft.b = y; draft.p = 'custom'; } else { draft.ca = x; draft.cb = y; }
      pick = null; hover = null; drawWin(); $(`[data-d="${v}"]`, root)?.focus(); return;
    }
    const nv = t.closest('[data-pp-nav]');
    if (nv && !nv.disabled) { view = addMonths(view, +nv.dataset.ppNav); drawCal(); return; }
    if (t.closest('[data-pp-cmp]')) { draft.cmp = !draft.cmp; drawWin(); return; }
    const md = t.closest('[data-pp-mode]');
    if (md && !md.disabled) { draft.mode = md.dataset.ppMode; if (draft.mode === 'custom') { target = 'cmp'; if (!draft.ca) { const n = len(draft.a, draft.b); draft.ca = add(draft.a, -n - 7); draft.cb = add(draft.a, -8); } } else target = 'main'; drawWin(); return; }
    const tg = t.closest('[data-pp-target]');
    if (tg) { target = tg.dataset.ppTarget; pick = null; drawWin(); return; }
    if (t.closest('[data-pp-apply]')) {
      if (t.closest('[data-pp-apply]').getAttribute('aria-disabled') === 'true') return;
      if (draft.cmp && draft.mode === 'custom' && !(draft.ca && draft.cb)) { error('Выберите отрезок для сравнения или другой вид сравнения'); return; }
      applied = { ...draft }; pick = null;
      const res = $('.pp-result', root); res.dataset.busy = 'true';
      setTimeout(() => { delete res.dataset.busy; drawResult(); }, GDK.reduce.matches ? 0 : 420);
      GDK.toast && GDK.toast(`Период: ${nice(applied.a, applied.b)}`, { icon: 'today' });
      return;
    }
    if (t.closest('[data-pp-cancel]')) { draft = { ...applied }; pick = null; target = 'main'; view = mStart(draft.b); drawWin(); return; }
    if (t.closest('[data-pp-shift]')) {
      const k = +t.closest('[data-pp-shift]').dataset.ppShift, n = len(applied.a, applied.b);
      let a = add(applied.a, k * n), b = add(applied.b, k * n);
      if (b > TODAY || a < FIRST) { GDK.toast && GDK.toast(b > TODAY ? 'Дальше — будущее, данных ещё нет' : 'Раньше данных нет', { icon: 'info' }); return; }
      applied = { ...applied, a, b, p: 'custom' }; draft = { ...applied }; view = mStart(b); drawWin(); drawResult();
    }
  });
  root.addEventListener('pointerover', (e) => { const d = e.target.closest('[data-d]'); if (pick && d && !d.disabled && hover !== d.dataset.d) { hover = d.dataset.d; drawCal(); } });
  root.addEventListener('keydown', (e) => {
    const d = e.target.closest('[data-d]');
    if (!d) { if (e.key === 'Escape' && pick) { pick = null; drawWin(); } return; }
    const k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (k || e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      let v = k ? add(d.dataset.d, k) : addMonths(d.dataset.d, e.key === 'PageUp' ? -1 : 1);
      if (v > TODAY) v = TODAY; if (v < FIRST) v = FIRST;
      if (v.slice(0, 7) > view.slice(0, 7)) view = mStart(v);
      if (v.slice(0, 7) < addMonths(view, root.offsetWidth < 640 ? 0 : -1).slice(0, 7)) view = root.offsetWidth < 640 ? mStart(v) : addMonths(mStart(v), 1);
      if (pick) hover = v;
      drawCal(); $(`[data-d="${v}"]`, root)?.focus();
    }
    if (e.key === 'Escape') { pick = null; hover = null; drawWin(); }
  });
  root.addEventListener('change', (e) => {
    const inp = e.target.closest('[data-pp-in]'); if (!inp) return;
    const v = parseIn(inp.value), k = inp.dataset.ppIn;
    if (!v) return error('Дата в виде ДД.ММ.ГГГГ, например 01.11.2026');
    if (v > TODAY) return error('Будущее недоступно: данных ещё нет');
    if (v < FIRST) return error(`Данных раньше ${nice(FIRST, FIRST)} нет`);
    const nx = { ...draft, [k]: v };
    if (k === 'a' || k === 'b') { if (nx.b < nx.a) return error('Дата «по» раньше даты «с»'); nx.p = 'custom'; }
    if ((k === 'ca' || k === 'cb') && nx.ca && nx.cb && nx.cb < nx.ca) return error('Дата «по» раньше даты «с»');
    draft = nx; view = mStart(k === 'a' || k === 'b' ? draft.b : draft.cb || draft.b); drawWin();
  });
  // плитки на ширине окна пересобираются — две колонки календаря или одна
  let lastOne = null;
  new ResizeObserver(() => { const one = root.offsetWidth < 640; if (one !== lastOne) { lastOne = one; drawCal(); } const h = $('[data-pp-line]', root); if (h && h._w !== h.clientWidth) { h._w = h.clientWidth; drawResult(); } }).observe(root);
  drawWin(); drawResult();
})();
