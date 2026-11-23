/* Glow Data · издание 8 · живые образцы разделов «Клиенты», «Аналитика», «Препараты».
   Данные — window.GD.v8 (демо-кабинет на 23.11.2026). Суммы: в плитках и карточках целиком,
   коротко («950 тыс», «36,450 млн») — только в строках списков и подписях графиков (D-037, D-040, D-042). */
(function () {
  'use strict';
  const { $, $$, fmt, NB, tip } = GDK;
  const V = window.GD.v8;
  const MG = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const dm = (iso) => `${Number(iso.slice(8))}${NB}${MG[Number(iso.slice(5, 7)) - 1]}`;
  const ico = (n, c = '') => `<svg class="i ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c; };
  // короткая сумма — то же правило, что web/lib/money-format.ts
  const UNIT = { 'млн': 1e6, 'тыс': 1e3, 'сум': 1 };
  const UNITS = { 'шприц': ['шприц', 'шприца', 'шприцев'], 'флакон': ['флакон', 'флакона', 'флаконов'], 'ампула': ['ампула', 'ампулы', 'ампул'] };
  const un = (n, u) => { const f = UNITS[u]; if (!f) return u; const a = Math.abs(n), m10 = a % 10, m100 = a % 100; return m10 === 1 && m100 !== 11 ? f[0] : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? f[1] : f[2]; };
  const unitFor = (v) => (Math.abs(v) >= 1e6 ? 'млн' : Math.abs(v) >= 1e3 ? 'тыс' : 'сум');
  const short = (v, u = unitFor(v)) => {
    const div = UNIT[u], r = Math.round(Math.abs(v));
    const s = div === 1 ? fmt(r) : (() => { const dg = r % div === 0 ? 0 : r % (div / 10) === 0 ? 1 : 3; return (r / div).toFixed(dg).replace('.', ','); })();
    return `${v < 0 ? '−' : ''}${s}${NB}${u}`;
  };
  GDK.short = short;
  const face = (id, cls = '') => `<span class="face ${cls}" style="background-image:var(--f-${id}-ava)" aria-hidden="true"></span>`;
  const pill = (p) => `<span class="st-pill st-${p.status}"><i></i>${p.statusLabel}</span>`;
  const bal = (p) => (p.balance < 0 ? `<span class="tag tag-bad">Долг ${short(-p.balance)}</span>` : p.balance > 0 ? `<span class="tag tag-accent">Аванс ${short(p.balance)}</span>` : '');
  // быстрый просмотр — как в приложении: от 1100 px окна (и места в образце хватает)
  const mqWide = matchMedia('(min-width: 1100px)');
  const wide = (host) => mqWide.matches && host.clientWidth >= 760;
  const debounce = (fn, ms = 120) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  /* ======================== Клиенты ======================== */
  const C = $('[data-clients]');
  if (C) {
    const st = { view: 'list', seg: 'all', q: '', open: null, limit: 8 };
    const SEG = {
      all: () => true, due: (c) => c.status === 'due', debt: (c) => c.balance < 0, booked: (c) => !!c.next, new: (c) => c.status === 'new', course: (c) => c.status === 'course',
      regular: (c) => c.status === 'regular', lost: (c) => c.status === 'lost', advance: (c) => c.balance > 0, birthday: (c) => c.bIn !== null && c.bIn <= 14,
    };
    const HINT = { due: 'Прошло больше обычного интервала и ещё неделя, записи нет. Можно написать.', debt: `Всего долгов: ${fmt(-V.people.filter((c) => c.balance < 0).reduce((n, c) => n + c.balance, 0))}${NB}сум.`, booked: 'Есть запись впереди — по дате записи.', birthday: 'День рождения в ближайшие 14 дней.', advance: 'Оплатили вперёд: деньги клиента у вас.', new: 'Один визит за последние 60 дней или ещё ни одного.', course: 'Идёт план процедур, в нём остались шаги.' };
    const list = $('[data-c-list]', C), peek = $('[data-c-peek]', C), hint = $('[data-c-hint]', C);
    const digits = (s) => s.replace(/\D/g, '');
    const match = (c) => {
      const q = st.q.trim().toLowerCase(); if (!q) return true;
      const d = digits(q);
      return c.name.toLowerCase().includes(q) || (d.length >= 3 && digits(c.phone).includes(d)) || c.tags.some((t) => t.toLowerCase().includes(q)) || (q === 'dilnoza' && c.first === 'Дилноза');
    };
    const second = (c) => {
      if (st.seg === 'debt') return `Долг ${fmt(-c.balance)}${NB}сум · ${dm(c.last)}`;
      if (st.seg === 'birthday' && c.birthday) return `День рождения ${dm('2000' + c.birthday.slice(4))} · через ${c.bIn} ${plural(c.bIn, 'день', 'дня', 'дней')}`;
      if (c.next) return `Запись ${dm(c.next.date)} · ${c.visits} ${plural(c.visits, 'визит', 'визита', 'визитов')}`;
      return `${c.last ? dm(c.last) : 'Визитов нет'} · ${c.visits} ${plural(c.visits, 'визит', 'визита', 'визитов')}${c.lastService ? ' · ' + c.lastService : ''}`;
    };
    const flags = (c) => (c.contra ? `<span class="cl-flag" title="Есть противопоказания">${ico('shield', 'i-16')}</span>` : '') + (c.agreementsOpen ? `<span class="cl-flag" title="Есть договорённость">${ico('agreement', 'i-16')}</span>` : '') + (c.bIn !== null && c.bIn <= 14 ? `<span class="cl-flag cl-flag-a" title="День рождения скоро">${ico('sparkle', 'i-16')}</span>` : '');
    const tags = (c) => c.tags.slice(0, 3).map((t) => `<span class="tag tag-line tag-plain">${esc(t)}</span>`).join('') + (c.tags.length > 3 ? `<span class="tag tag-line tag-plain">+${c.tags.length - 3}</span>` : '');
    const rows = () => V.people.filter(SEG[st.seg]).filter(match).sort((a, b) => (st.seg === 'debt' ? a.balance - b.balance : a.name.localeCompare(b.name, 'ru')));
    function render() {
      const all = rows(), more = (st.view === 'list' || st.view === 'table') && all.length > st.limit, rs = more ? all.slice(0, st.limit) : all;
      hint.hidden = !HINT[st.seg]; hint.innerHTML = HINT[st.seg] ? `${ico('info', 'i-16')}${HINT[st.seg]}` : '';
      if (!rs.length) { list.innerHTML = `<div class="state"><div class="state-ico">${ico('search', 'i-24')}</div><h5>Никого не нашли.</h5><p>Проверьте написание или ослабьте фильтры.</p><button type="button" class="btn btn-sm" data-c-reset>Сбросить отбор</button></div>`; return; }
      const sel = (c) => (st.open === c.id ? ' is-open' : '');
      if (st.view === 'list') list.innerHTML = `<div class="cl-rows">${rs.map((c) => `<button type="button" class="cl-row${sel(c)}" data-c-id="${c.id}"><span class="cl-ava">${face(c.id)}<i class="dot st-${c.status}"></i></span><span class="cl-main"><b>${esc(c.name)}${flags(c)}</b><small>${second(c)}</small>${c.tags.length ? `<span class="cl-tags">${tags(c)}</span>` : ''}</span><span class="cl-end">${pill(c)}${bal(c)}</span>${ico('chevron-right', 'cl-chev')}</button>`).join('')}</div>`;
      if (st.view === 'table') list.innerHTML = `<div class="cl-tbl fade-row" tabindex="0" role="region" aria-label="Клиенты. Прокручивается вбок, имя закреплено"><table><thead><tr><th class="cl-stick">Клиент</th><th>Статус</th><th>Последний визит</th><th>Запись</th><th class="num">Визитов</th><th class="num">Выручка</th><th class="num">Расчёты</th><th>Метки</th></tr></thead><tbody>${rs.map((c) => `<tr data-c-id="${c.id}" class="${sel(c)}" tabindex="0"><td class="cl-stick"><span class="cl-tn">${face(c.id)}<b>${esc(c.name)}</b></span></td><td>${pill(c)}</td><td>${c.last ? dm(c.last) : '—'}</td><td>${c.next ? dm(c.next.date) : '—'}</td><td class="num">${c.visits}</td><td class="num">${fmt(c.revenue)}</td><td class="num">${c.balance ? `<span class="${c.balance < 0 ? 'm-neg' : ''}">${c.balance < 0 ? 'Долг ' : 'Аванс '}${short(Math.abs(c.balance))}</span>` : '—'}</td><td>${c.tags.slice(0, 2).map(esc).join(', ') || '—'}</td></tr>`).join('')}</tbody></table></div>`;
      if (more) list.insertAdjacentHTML('beforeend', `<div class="cl-pager"><span>${rs.length} из ${all.length}</span><button type="button" class="btn btn-sm" data-c-more>${ico('chevron-down')}Показать ещё</button></div>`);
      if (st.view === 'board') {
        const lanes = [['new', 'Новый', 'Один визит за 60 дней или ещё ни одного'], ['course', 'На курсе', 'Идёт план, остались шаги'], ['regular', 'Постоянный', 'Ходит в ритме или записан'], ['due', 'Пора написать', 'Прошёл интервал и неделя'], ['lost', 'Давно без визита', 'Больше 120 дней']];
        list.innerHTML = `<div class="cl-board">${lanes.map(([k, l, h]) => { const xs = rs.filter((c) => c.status === k); return `<section class="cl-lane"><header><span class="st-pill st-${k}"><i></i>${l}</span><span class="count">${xs.length}</span><small>${h}</small></header>${xs.length ? xs.slice(0, 6).map((c) => `<button type="button" class="cl-bcard${sel(c)}" data-c-id="${c.id}">${face(c.id)}<span><b>${esc(c.name)}</b><small>${c.plan ? `План: ${c.plan.done} из ${c.plan.total}` : second(c)}</small>${c.plan ? `<span class="cl-prog"><i style="width:${(c.plan.done / c.plan.total) * 100}%"></i></span>` : ''}</span></button>`).join('') + (xs.length > 6 ? `<p class="cl-more">Ещё ${xs.length - 6}</p>` : '') : '<p class="cl-none">Пока никого</p>'}</section>`; }).join('')}</div>`;
      }
      if (st.view === 'gallery') {
        const g = rs.filter((c) => c.pairs.length), noPair = rs.length - g.length;
        list.innerHTML = `<div class="cl-gal">${g.slice(0, 8).map((c) => { const p = c.pairs[c.pairs.length - 1]; return `<button type="button" class="cl-gcard${sel(c)}" data-c-id="${c.id}"><span class="cl-pair"><span style="background-image:var(--f-${c.id}-before)"><em>До</em></span><span style="background-image:var(--f-${c.id}-after)"><em>После</em></span></span><b>${esc(c.name)}</b><small>${dm(p.date)}${p.angle ? ' · ' + p.angle : ''} · ${p.service}</small></button>`; }).join('')}</div><p class="cl-more">${g.length > 8 ? `В образце 8 из ${g.length}. ` : ''}${noPair ? `Ещё у ${noPair} ${plural(noPair, 'клиента', 'клиентов', 'клиентов')} нет пары фото «до и после».` : ''}</p>`;
      }
    }
    function showPeek(id) {
      const c = V.people.find((x) => x.id === id);
      if (!wide(C)) { GDK.toast(`${c.name}: на телефоне строка сразу открывает карточку`); return; }
      st.open = id; render();
      const ch = c.channel === 'telegram' ? 'Telegram' : c.channel === 'whatsapp' ? 'WhatsApp' : 'Позвонить';
      peek.hidden = false;
      peek.innerHTML = `<div class="pk-top">${face(c.id, 'face-xl')}<button type="button" class="icon-btn icon-btn-sm" data-c-close aria-label="Закрыть просмотр">${ico('close')}</button></div>
        <h4>${esc(c.name)}</h4><div class="pk-meta">${pill(c)}<span>${c.phone}</span></div>
        ${c.contra ? `<div class="banner banner-warn">${ico('shield')}<div><b>Противопоказания.</b> ${esc(c.contra)}</div></div>` : ''}
        <div class="pk-act"><span class="btn btn-sm">Открыть карточку</span><span class="btn btn-sm btn-primary">${ico('plus')}Записать</span></div>
        <div class="pk-links"><span class="chip is-on">${ch}<small>· клиенту так удобнее</small></span>${['Позвонить', 'Telegram', 'WhatsApp'].filter((x) => x !== ch).map((x) => `<span class="chip">${x}</span>`).join('')}</div>
        <dl class="pk-facts"><div><dt>Выручка всего</dt><dd>${fmt(c.revenue)}${NB}сум</dd></div><div><dt>Визитов</dt><dd>${c.visits}</dd></div><div><dt>Средний чек</dt><dd>${fmt(c.avg)}${NB}сум</dd></div><div><dt>Ритм</dt><dd>${c.interval ? `раз в ${c.interval} ${plural(c.interval, 'день', 'дня', 'дней')}` : 'нужно два визита'}</dd></div></dl>
        <ul class="pk-list">${c.next ? `<li>${ico('today')}Запись ${dm(c.next.date)}, ${c.next.time} · ${c.next.service}</li>` : ''}${c.plan ? `<li>${ico('course')}${c.plan.name}: ${c.plan.done} из ${c.plan.total}</li>` : ''}${c.balance ? `<li>${ico(c.balance < 0 ? 'debt' : 'advance')}${c.balance < 0 ? 'Долг' : 'Аванс'} ${fmt(Math.abs(c.balance))}${NB}сум</li>` : ''}${c.bIn !== null && c.bIn <= 14 ? `<li>${ico('sparkle')}День рождения через ${c.bIn} ${plural(c.bIn, 'день', 'дня', 'дней')}</li>` : ''}</ul>
        ${c.pairs.length ? `<div class="cl-pair pk-pair"><span style="background-image:var(--f-${c.id}-before)"><em>До</em></span><span style="background-image:var(--f-${c.id}-after)"><em>После</em></span></div>` : ''}
        ${c.pin ? `<div class="v8-note is-pin">${ico('lock', 'i-16')}<div><b>${esc(c.pin)}</b></div></div>` : ''}
        ${c.tags.length ? `<div class="cl-tags">${c.tags.map((t) => `<span class="tag tag-line tag-plain">${esc(t)}</span>`).join('')}</div>` : ''}`;
      $('[data-c-close]', peek).focus({ preventScroll: true });
    }
    const closePeek = () => { if (peek.hidden) return; const id = st.open; peek.hidden = true; st.open = null; render(); const r = $(`[data-c-id="${id}"]`, list); r && r.focus({ preventScroll: true }); };
    C.addEventListener('click', (e) => {
      const s = e.target.closest('[data-c-seg]');
      if (s) { st.limit = 8; st.seg = s.dataset.cSeg; $$('[data-c-seg]', C).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cSeg === st.seg))); render(); return; }
      if (e.target.closest('[data-c-reset]')) { st.seg = 'all'; st.q = ''; $('[data-c-find]', C).value = ''; $$('[data-c-seg]', C).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cSeg === 'all'))); render(); return; }
      if (e.target.closest('[data-c-close]')) { closePeek(); return; }
      if (e.target.closest('[data-c-more]')) { st.limit += 8; render(); return; }
      const r = e.target.closest('[data-c-id]');
      if (r) { if (st.open === r.dataset.cId) GDK.toast('Второе нажатие открывает карточку клиента'); else showPeek(r.dataset.cId); }
    });
    C.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !peek.hidden) { e.stopPropagation(); closePeek(); }
      if (e.key === 'Enter' && e.target.matches('tr[data-c-id]')) showPeek(e.target.dataset.cId);
    });
    $('[data-c-find]', C).addEventListener('input', debounce((e) => { st.q = e.target.value; render(); }));
    C.addEventListener('gd:seg', (e) => { if (e.target.dataset.role === 'cview') { st.view = e.detail; render(); } });
    mqWide.addEventListener('change', () => { if (!mqWide.matches && !peek.hidden && !document.documentElement.classList.contains('shot')) { peek.hidden = true; st.open = null; render(); } });
    render();
  }

  /* ---------- карточка «360»: история и шторка ---------- */
  const K = $('[data-card360]');
  if (K) {
    K.addEventListener('click', (e) => {
      const h = e.target.closest('[data-h-k]');
      if (h) {
        const k = h.dataset.hK, box = h.closest('[data-panel]');
        $$('[data-h-k]', box).forEach((b) => b.setAttribute('aria-pressed', String(b === h)));
        $$('.hf-e', box).forEach((li) => { li.hidden = k !== 'all' && li.dataset.k !== k; });
        box.classList.toggle('hf-filtered', k !== 'all');
      }
      const t = e.target.closest('[data-ba-day]');
      if (t) { $$('[data-ba-day]', K).forEach((b) => b.setAttribute('aria-pressed', String(b === t))); $('[data-ba-date]', K).textContent = t.dataset.baDay; const r = $('[data-cba] input', K); r.value = 50; r.dispatchEvent(new Event('input')); }
    });
    // с фильтром дата пишется у каждого события
    $$('.hf-e', K).forEach((li, i, all) => { let j = i; while (j > 0 && !$('.hf-d b', all[j])) j--; li.dataset.date = $('.hf-d b', all[j])?.textContent || ''; });
    const ba = $('[data-cba]', K), r = $('input', ba);
    r.addEventListener('input', () => { ba.style.setProperty('--p', r.value + '%'); r.setAttribute('aria-valuetext', `До — ${r.value}%`); });
    K.addEventListener('gd:seg', (e) => { if (e.target.dataset.role === 'ba') ba.dataset.mode = e.detail; });
  }

  /* ======================== Аналитика: графики ======================== */
  const { el, scaleY, frame, grid, rows, pointer, at, mono } = GDK.ch;
  const R = GDK.R, A = V.an;
  const bar = (x, y, w, h, r = 4) => { r = Math.max(0, Math.min(r, h, w / 2)); return `M${x} ${y + h}V${y + r}a${r} ${r} 0 0 1 ${r}-${r}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}V${y + h}z`; };
  const cnt = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
  const mlnAx = (v) => (v === 0 ? '0' : String(Math.round(v / 1e6)));
  const full = (i) => `${A.months[i].full} ${A.months[i].year}${A.months[i].partial ? ', неполный' : ''}`;
  function cols(host, values, o = {}) {
    const f = frame(host, o.h || 240, o.hm || 200), n = values.length;
    const top = Math.max(...values.map((v) => (Array.isArray(v) ? v.reduce((a, b) => a + b, 0) : v))) * (o.pad || 1);
    const sc = scaleY(0, o.cap ? Math.min(top, o.cap) : top, f.m.t, f.h - f.m.b, 4);
    grid(f, sc, o.axis || cnt);
    const band = (f.w - f.m.l - f.m.r) / n, bw = Math.min(o.max || 26, band * 0.62), cx = (i) => f.m.l + band * (i + 0.5);
    const hi = el('rect', { class: 'col-hi', y: f.m.t - 6, height: f.h - f.m.t - f.m.b + 6, width: band, rx: 8, opacity: 0 }, f.svg);
    const gs = values.map((v, i) => {
      const g = el('g', { class: 'col' + (o.partial && o.partial(i) ? ' is-partial' : '') }, f.svg);
      let base = sc.y(0);
      (Array.isArray(v) ? v : [v]).forEach((x, j) => { const y = sc.y(0) - (sc.y(0) - sc.y(x)); const hgt = sc.y(0) - y; el('path', { class: 'a-bar', style: `--i:${i}`, fill: (o.fills || ['var(--s1)'])[j], d: bar(cx(i) - bw / 2, base - hgt, bw, hgt, j === (Array.isArray(v) ? v.length - 1 : 0) ? 4 : 0) }, g); base -= hgt; });
      return g;
    });
    for (let i = 0; i < n; i++) if (!f.small || n <= 12 && i % 2 === (n - 1) % 2 || n <= 6) el('text', { x: cx(i), y: f.h - 10, 'text-anchor': 'middle', class: 'ax-t ax-x' }, f.svg).textContent = o.lab(i);
    pointer(host, f.svg, n, cx, (i) => {
      hi.setAttribute('x', cx(i) - band / 2); hi.setAttribute('opacity', 1); gs.forEach((g, k) => g.classList.toggle('dim', k !== i));
      const [px, py] = at(f.svg, cx(i), sc.y(Array.isArray(values[i]) ? values[i].reduce((a, b) => a + b, 0) : values[i]));
      tip.show(o.tip(i), px, py - 8);
    }, () => { hi.setAttribute('opacity', 0); gs.forEach((g) => g.classList.remove('dim')); });
  }
  function line(host, values, o) {
    const f = frame(host, 240, 200), n = values.length;
    const sc = scaleY(0, Math.max(...values) * 1.08, f.m.t, f.h - f.m.b, 4);
    grid(f, sc, o.axis);
    const band = (f.w - f.m.l - f.m.r) / n, x = (i) => f.m.l + band * (i + 0.5);
    const pts = values.map((v, i) => [x(i), sc.y(v)]);
    const full = o.partialLast ? pts.slice(0, -1) : pts;
    const lg = el('linearGradient', { id: 'g-' + host.id, x1: 0, y1: 0, x2: 0, y2: 1 }, el('defs', {}, f.svg));
    el('stop', { offset: 0, 'stop-color': 'var(--s1)', 'stop-opacity': 0.16 }, lg); el('stop', { offset: 1, 'stop-color': 'var(--s1)', 'stop-opacity': 0 }, lg);
    el('path', { fill: `url(#g-${host.id})`, class: 'a-fade', d: `${mono(full)}L${full.at(-1)[0]} ${sc.y(0)}L${full[0][0]} ${sc.y(0)}Z` }, f.svg);
    el('path', { class: 'ln a-line', pathLength: 1, d: mono(full) }, f.svg);
    if (o.partialLast) el('path', { class: 'ln ln-part a-fade', d: `M${pts.at(-2)[0]} ${pts.at(-2)[1]}L${pts.at(-1)[0]} ${pts.at(-1)[1]}` }, f.svg);
    for (let i = 0; i < n; i++) if (!f.small || i % 2 === (n - 1) % 2) el('text', { x: x(i), y: f.h - 10, 'text-anchor': 'middle', class: 'ax-t ax-x' }, f.svg).textContent = o.lab(i);
    const cross = el('line', { class: 'cross', y1: f.m.t, y2: f.h - f.m.b, opacity: 0 }, f.svg), dot = el('circle', { class: 'ln-dot', r: 5, opacity: 0 }, f.svg);
    pointer(host, f.svg, n, x, (i) => {
      cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('opacity', 1); dot.setAttribute('cx', x(i)); dot.setAttribute('cy', pts[i][1]); dot.setAttribute('opacity', 1);
      const [px, py] = at(f.svg, x(i), pts[i][1]); tip.show(o.tip(i), px, py - 6, { follow: true });
    }, () => { cross.setAttribute('opacity', 0); dot.setAttribute('opacity', 0); });
  }
  if (A) {
    const ms = A.months, lab = (i) => ms[i].label, part = (i) => ms[i].partial;
    R['an-clients'] = (host) => cols(host, ms.map((m) => m.clients), { lab, partial: part, tip: (i) => rows(full(i), [{ c: 'var(--s1)', l: 'Клиенты', v: ms[i].clients }, { l: 'Визиты', v: ms[i].visits }]) });
    R['an-revenue'] = (host) => line(host, ms.map((m) => m.revenue), { lab, axis: mlnAx, partialLast: true, tip: (i) => rows(full(i), [{ c: 'var(--s1)', l: 'Выручка', v: `${fmt(ms[i].revenue)}${NB}сум` }, { l: 'Касса', v: `${fmt(ms[i].cash)}${NB}сум` }]) });
    R['an-tiers'] = (host) => cols(host, A.tiers.map((t) => [t.cheap, t.mid, t.high]), { lab, partial: part, fills: ['var(--s3)', 'var(--s2)', 'var(--s1)'], axis: (v) => v + NB + '%', max: 22, cap: 100, tip: (i) => rows(full(i), [{ c: 'var(--s1)', l: 'Дорогие', v: A.tiers[i].high + NB + '%' }, { c: 'var(--s2)', l: 'Средние', v: A.tiers[i].mid + NB + '%' }, { c: 'var(--s3)', l: 'Дешёвые', v: A.tiers[i].cheap + NB + '%' }]) });
    R['an-avg'] = (host) => line(host, A.tiers.map((t) => t.avg), { lab, axis: (v) => (v ? Math.round(v / 1e3) : '0'), partialLast: true, tip: (i) => rows(full(i), [{ c: 'var(--s1)', l: 'Средний чек', v: `${fmt(A.tiers[i].avg)}${NB}сум` }, { l: 'Визиты', v: ms[i].visits }]) });
    R['an-dom'] = (host) => cols(host, A.dom.map((d) => d.avg), { lab: (i) => (i % 2 === 0 ? String(i + 1) : ''), max: 16, tip: (i) => rows(`${i + 1}-е число`, [{ c: 'var(--s1)', l: 'Визитов в среднем', v: A.dom[i].avg.toFixed(1).replace('.', ',') }, { l: 'Всего визитов', v: A.dom[i].n }, { l: 'Встречалось в периоде', v: A.dom[i].occ + ' раз' }]) });
    R['an-newback'] = (host) => cols(host, ms.map((m) => [m.back, m.fresh]), { lab, partial: part, fills: ['var(--s1)', 'var(--s2)'], tip: (i) => rows(full(i), [{ c: 'var(--s1)', l: 'Вернувшиеся', v: ms[i].back }, { c: 'var(--s2)', l: 'Новые', v: ms[i].fresh }], { l: 'Всего клиентов', v: ms[i].clients }) });
  }
  // при открытии вкладки графики в ней рисуются заново
  document.addEventListener('gd:tab', (e) => {
    const host = e.target.closest('[data-tabs]'); if (!host) return;
    GDK.soon(() => $$('[data-panel]:not([hidden]) [data-chart]', host).forEach((c) => { GDK.chart.render(c); GDK.chart.play(c); }));
  });

  /* ======================== Препараты ======================== */
  const S = $('[data-stock]');
  if (S) {
    const D = V.st, st = { view: 'preps', seg: 'all', q: '', open: null };
    const list = $('[data-st-list]', S), peek = $('[data-st-peek]', S);
    const status = (p) => (p.leftQty <= 0 ? ['line', 'Нет в наличии'] : p.enoughDays != null && p.enoughDays < 30 ? ['warn', 'Заканчивается'] : ['good', 'В наличии']);
    const segOk = { all: () => true, in: (p) => p.leftQty > 0, low: (p) => p.enoughDays != null && p.enoughDays < 30 && p.leftQty > 0, soon: () => false, exp: () => false, used: () => false };
    const match = (p) => { const q = st.q.trim().toLowerCase(); return !q || p.name.toLowerCase().includes(q) || p.series.some((s) => s.series.toLowerCase().includes(q) || s.who.some((w) => w.client.toLowerCase().includes(q))); };
    const spark = (a) => { const m = Math.max(1, ...a); return `<span class="st-spark" aria-hidden="true">${a.map((v, i) => `<i style="height:${Math.max(4, (v / m) * 100)}%"${i === a.length - 1 ? ' class="now"' : ''}></i>`).join('')}</span>`; };
    function render() {
      const ps = D.preps.filter(segOk[st.seg]).filter(match);
      if (!ps.length && st.view !== 'moves') { list.innerHTML = `<div class="state"><div class="state-ico">${ico('search', 'i-24')}</div><h5>Ничего не нашли.</h5><p>Проверьте написание или выберите «Все».</p></div>`; return; }
      const sel = (p) => (st.open === p.id ? ' is-open' : '');
      if (st.view === 'preps') list.innerHTML = `<div class="st-cards">${ps.map((p) => { const [t, l] = status(p); return `<button type="button" class="st-card${sel(p)}" data-st-id="${p.id}"><span class="st-h"><span class="st-ico">${ico(p.unit === 'ампула' ? 'ampoule' : p.unit === 'флакон' ? 'vial' : 'syringe')}</span><span><b>${esc(p.name)}</b><span class="tag tag-${t}">${l}</span><small>${p.liveBatches} ${plural(p.liveBatches, 'партия', 'партии', 'партий')} в наличии</small></span></span><span class="st-q"><b>${p.leftQty}<i>${un(p.leftQty, p.unit)}</i></b><span>${fmt(p.leftAmount)}${NB}сум</span></span><span class="st-f">Хватит примерно на <b>${p.enoughDays} ${plural(p.enoughDays, 'день', 'дня', 'дней')}</b><br>Ближайший срок <b>${dm(p.nearest)} ${p.nearest.slice(0, 4)}</b></span><small class="st-sl">Расход за 12 месяцев: ${p.monthly.reduce((a, b) => a + b, 0)}${NB}${un(p.monthly.reduce((a, b) => a + b, 0), p.unit)}</small>${spark(p.monthly)}</button>`; }).join('')}</div>`;
      if (st.view === 'batches') { const bs = ps.flatMap((p) => p.series.map((s) => ({ ...s, p }))); list.innerHTML = `<div class="cl-tbl fade-row" tabindex="0" role="region" aria-label="Партии. Прокручивается вбок"><table><thead><tr><th class="cl-stick">Препарат и партия</th><th>Годен до</th><th>Остаток</th><th class="num">Стоимость</th><th class="num">Введено</th></tr></thead><tbody>${bs.map((b) => `<tr data-st-id="${b.p.id}" tabindex="0"><td class="cl-stick"><b>${esc(b.p.name)}</b><small class="nowrap">Партия ${b.label} · ${b.series}</small></td><td>${dm(b.expires)} ${b.expires.slice(0, 4)}</td><td><span class="st-meter"><i style="width:${(b.left / b.qty) * 100}%"></i></span>${b.left} из ${b.qty}</td><td class="num">${fmt(b.left * b.unitCost)}${NB}сум</td><td class="num">${b.who.length}</td></tr>`).join('')}</tbody></table></div>`; }
      if (st.view === 'terms') { const m = Math.max(1, ...D.bands.map((b) => b.amount)); list.innerHTML = `<div class="st-bands">${D.bands.map((b, i) => `<div class="st-band b${i}"><span><b>${b.label}</b><small>${b.n} ${plural(b.n, 'партия', 'партии', 'партий')}</small></span><span class="vb-bar"><i style="width:${(b.amount / m) * 100}%"></i></span><b>${b.amount ? fmt(b.amount) + NB + 'сум' : '—'}</b></div>`).join('')}</div><p class="cl-more">Все ${D.liveN} партий в работе годны дольше полугода — полосы «Истёк» и «До 30 дней» пусты, но стоят на месте.</p>`; }
      if (st.view === 'moves') {
        const WD = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
        list.innerHTML = `<p class="v8-hint" style="margin:0 0 18px">${ico('info', 'i-16')}Записи не удаляются: ошибка исправляется обратной записью.</p><div class="days">${D.moveDays.map((d) => `<section class="day"><h5 class="day-h"><b>${dm(d.date)}</b><span>${WD[new Date(d.date + 'T00:00:00Z').getUTCDay()]} · ${d.moves.length} ${plural(d.moves.length, 'операция', 'операции', 'операций')}</span></h5>${d.moves.map((m) => `<div class="day-op"><span><b><span class="tag ${m.type === 'in' ? 'tag-good' : 'tag-line'}">${m.type === 'in' ? 'Приход' : 'Списание'}</span> ${esc(m.prep)} · ${m.qty}${NB}${un(m.qty, m.unit)}</b><small>${m.client ? esc(m.client) + ' · ' : ''}<span class="nowrap">партия ${m.label} · ${m.series}</span></small></span><span class="m ${m.type === 'in' ? '' : 'm-neg'}"><b>${m.type === 'in' ? '+' : '−'}${fmt(m.amount)}</b>${NB}<i>сум</i></span></div>`).join('')}</section>`).join('')}</div><p class="cl-more">Первые ${D.moveDays.length} дня. В приложении — первые 30 операций, затем «Раньше: ещё N».</p>`;
      }
    }
    function showPeek(id) {
      const p = D.preps.find((x) => x.id === id);
      if (!wide(S)) { GDK.toast(`${p.name}: на телефоне просмотр открывается листом снизу`); return; }
      st.open = id; render(); peek.hidden = false;
      peek.innerHTML = `<div class="pk-top"><span class="st-ico">${ico('syringe')}</span><button type="button" class="icon-btn icon-btn-sm" data-st-close aria-label="Закрыть просмотр">${ico('close')}</button></div><h4>${esc(p.name)}</h4>
      <span class="btn btn-sm" style="align-self:start">${ico('plus')}Приход этого препарата</span>
      <dl class="pk-facts"><div><dt>В наличии</dt><dd>${p.leftQty}${NB}${un(p.leftQty, p.unit)}</dd></div><div><dt>Стоимость остатка</dt><dd>${fmt(p.leftAmount)}${NB}сум</dd></div><div><dt>Расход за 30 дней</dt><dd>${p.used30}${NB}${un(p.used30, p.unit)}</dd></div><div><dt>Хватит примерно</dt><dd>на ${p.enoughDays} ${plural(p.enoughDays, 'день', 'дня', 'дней')}</dd></div></dl>
      <small class="st-sl">Расход по месяцам</small>${spark(p.monthly)}
      <small class="st-sl">В каких услугах</small><div class="cl-tags">${p.svcs.map((s) => `<span class="tag tag-line tag-plain">${s}</span>`).join('')}</div>
      <small class="st-sl">Партии и кому введены</small>${p.series.map((s) => `<details class="v8-trace"><summary><span class="nowrap">${s.label} · ${s.series}</span> · осталось ${s.left} · кому введена: ${s.who.length}</summary><ul>${s.who.length ? s.who.map((w) => `<li>${face(w.cid)}<span><b>${esc(w.client)}</b><small>${dm(w.date)}</small></span><span>${w.qty}${NB}${un(w.qty, p.unit)}</span></li>`).join('') : '<li>Ещё никому не вводилась.</li>'}</ul></details>`).join('')}`;
      $('[data-st-close]', peek).focus({ preventScroll: true });
    }
    const closePeek = () => { if (peek.hidden) return; const id = st.open; peek.hidden = true; st.open = null; render(); const r = $(`[data-st-id="${id}"]`, list); r && r.focus({ preventScroll: true }); };
    S.addEventListener('click', (e) => {
      const s = e.target.closest('[data-st-seg]');
      if (s) { st.seg = s.dataset.stSeg; $$('[data-st-seg]', S).forEach((b) => b.setAttribute('aria-pressed', String(b === s))); render(); return; }
      if (e.target.closest('[data-st-close]')) { closePeek(); return; }
      if (e.target.closest('[data-st-receive]')) { GDK.toast('Приход открывается окном на ноутбуке и листом на телефоне'); return; }
      const r = e.target.closest('[data-st-id]'); if (r) showPeek(r.dataset.stId);
    });
    S.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !peek.hidden) { e.stopPropagation(); closePeek(); } if (e.key === 'Enter' && e.target.matches('tr[data-st-id]')) showPeek(e.target.dataset.stId); });
    $('[data-st-find]', S).addEventListener('input', debounce((e) => { st.q = e.target.value; render(); }));
    S.addEventListener('gd:seg', (e) => { if (e.target.dataset.role === 'stview') { st.view = e.detail; render(); } });
    mqWide.addEventListener('change', () => { if (!mqWide.matches && !peek.hidden && !document.documentElement.classList.contains('shot')) { peek.hidden = true; st.open = null; render(); } });
    render();
  }
})();
