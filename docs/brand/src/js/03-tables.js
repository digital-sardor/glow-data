/* Glow Data · таблица операций: сортировка, фильтры, раскрытие, выбор, итоги, страницы, плотность, состояния. */
(function () {
  'use strict';
  const { $, $$, fmt, NB } = GDK;
  const ico = (n) => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const dshort = (iso) => `${iso.slice(8)}.${iso.slice(5, 7)}`;
  const KIND_TAG = { 'Оплата': 'tag-good', 'Аванс': 'tag-accent', 'Возврат': 'tag-bad', 'Начисление': '', 'Пересчёт': 'tag-warn' };
  const COLS = [
    { k: 'date', l: 'Дата', cls: 'c-date' },
    { k: 'client', l: 'Клиент', cls: 'c-client strong' },
    { k: 'kind', l: 'Операция', cls: 'c-op' },
    { k: 'method', l: 'Способ', cls: 'c-method' },
    { k: 'cash', l: 'Касса, сум', cls: 'c-cash num', num: true },
    { k: 'revenue', l: 'Выручка, сум', cls: 'c-rev num', num: true },
  ];
  const PER = 10;
  const NAME = { 'Начисление': 'Услуга' }; // слово для специалиста; в данных остаётся «начисление»
  const nm = (k) => NAME[k] || k;
  const MG = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const WD = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];

  $$('.tbl[data-table="ops"]').forEach((root) => {
    const all = window.GD.ops.map((o, i) => ({ ...o, i }));
    const st = { q: '', kind: 'Все', sort: 'date', dir: -1, page: 0, sel: new Set(), open: null };
    const tbody = $('tbody', root), thead = $('thead', root), tfoot = $('tfoot', root);
    const filters = $('.tbl-filters', root), bulk = $('.tbl-bulk', root), rangeEl = $('[data-range]', root), pager = $('.pager', root);
    const kinds = ['Все', ...new Set(all.map((o) => o.kind))];

    const view = () => {
      let rows = all.filter((o) => (st.kind === 'Все' || o.kind === st.kind) && (!st.q || (o.client + ' ' + o.title).toLowerCase().includes(st.q)));
      const k = st.sort;
      rows.sort((a, b) => (typeof a[k] === 'number' ? a[k] - b[k] : String(a[k]).localeCompare(String(b[k]), 'ru')) * st.dir || a.i - b.i);
      return rows;
    };
    const money = (v, cls) => `<td class="${cls}${v === 0 ? ' zero' : v < 0 ? ' neg' : ''}">${v === 0 ? '—' : fmt(v)}</td>`;

    function draw(animate = true) {
      const af = document.activeElement, keep = af && root.contains(af) ? ['sort', 'kind', 'page'].map((k) => af.dataset[k] != null && `[data-${k}="${af.dataset[k]}"]`).find(Boolean) : null;
      const rows = view(), pages = Math.max(1, Math.ceil(rows.length / PER));
      st.page = Math.min(st.page, pages - 1);
      const slice = rows.slice(st.page * PER, st.page * PER + PER);
      filters.innerHTML = kinds.map((k) => `<button type="button" class="chip" data-kind="${k}" aria-pressed="${k === st.kind}">${nm(k)}<span class="count${k === st.kind ? ' count-accent' : ''}">${k === 'Все' ? all.length : all.filter((o) => o.kind === k).length}</span></button>`).join('');
      const allSel = slice.length && slice.every((o) => st.sel.has(o.id)), someSel = slice.some((o) => st.sel.has(o.id));
      thead.innerHTML = `<tr><th class="c-check"><label class="check"><input type="checkbox" data-all ${allSel ? 'checked' : ''} aria-label="Выбрать все на странице"><span class="box">${ico('check')}</span></label></th>${COLS.map((c) => `<th class="${c.num ? 'num' : ''}" ${st.sort === c.k ? `aria-sort="${st.dir > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-sort="${c.k}">${c.num ? ico('sort-up') : ''}${c.l}${c.num ? '' : ico('sort-up')}</button></th>`).join('')}<th class="c-exp"><span class="sr">Подробности</span></th></tr>`;
      const allBox = $('[data-all]', thead); if (allBox) allBox.indeterminate = someSel && !allSel;
      tbody.classList.toggle('anim', animate);
      // По дате — с заголовком дня, как в «Финансах» приложения (правило вёрстки 9): дата 17 px, между днями воздух.
      const byDay = st.sort === 'date'; root.classList.toggle('by-day', byDay);
      const dayHead = (o, i) => { if (!byDay || (i && slice[i - 1].date === o.date)) return ''; const n = rows.filter((x) => x.date === o.date).length, dt = new Date(o.date + 'T00:00:00Z'); return `<tr class="tbl-day"><th colspan="${COLS.length + 2}" scope="colgroup">${dt.getUTCDate()} ${MG[dt.getUTCMonth()]}<small>${WD[dt.getUTCDay()]} · ${n} ${n % 10 === 1 && n % 100 !== 11 ? 'операция' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'операции' : 'операций'}</small></th></tr>`; };
      tbody.innerHTML = slice.map((o, i) => dayHead(o, i) + `<tr class="r${st.sel.has(o.id) ? ' is-sel' : ''}${st.open === o.id ? ' is-open' : ''}" data-id="${o.id}" style="--i:${animate ? i : 0}" tabindex="0" aria-expanded="${st.open === o.id}">
<td class="c-check"><label class="check"><input type="checkbox" data-row ${st.sel.has(o.id) ? 'checked' : ''} aria-label="Выбрать: ${o.client}, ${dshort(o.date)}"><span class="box">${ico('check')}</span></label></td>
<td class="c-date">${dshort(o.date)}</td><td class="c-client strong">${o.client}</td>
<td class="c-op"><span class="op-d">${dshort(o.date)} · </span><span class="tag ${KIND_TAG[o.kind]}">${nm(o.kind)}</span> <span class="op-t">${o.title.length > 34 ? o.title.slice(0, 33) + '…' : o.title}</span></td>
<td class="c-method${o.method ? '' : ' zero'}">${o.method || '—'}</td>${money(o.cash, 'c-cash num')}${money(o.revenue, 'c-rev num')}
<td class="c-exp">${ico('chevron-down')}</td></tr>
<tr class="x${st.open === o.id ? ' on' : ''}" data-x="${o.id}"><td colspan="8"><div class="x-in"><div><dl class="x-body">
<div><dt>Запись</dt><dd>${o.id} · ${dshort(o.date)}.2026</dd></div>
<div><dt>Что произошло</dt><dd>${o.title}</dd></div>
${o.batch ? `<div><dt>Препарат и партия</dt><dd>${o.batch}</dd></div><div><dt>Себестоимость</dt><dd>${fmt(o.cogs)}${NB}сум</dd></div><div><dt>После затрат</dt><dd>${fmt(o.revenue - o.cogs)}${NB}сум</dd></div>` : ''}
${o.method ? `<div><dt>Способ оплаты</dt><dd>${o.method}</dd></div>` : ''}
<div class="x-act"><button type="button" class="btn btn-sm" data-act="client">${ico('clients')}Карта клиента</button><button type="button" class="btn btn-sm btn-danger" data-act="reverse">${ico('reverse')}Обратная запись</button></div>
</dl></div></div></td></tr>`).join('');
      const tc = rows.reduce((n, o) => n + o.cash, 0), tr = rows.reduce((n, o) => n + o.revenue, 0);
      tfoot.innerHTML = `<tr><td class="c-check"></td><td colspan="4" class="c-hide">Итого<small>${st.kind !== 'Все' || st.q ? 'по фильтру: ' : 'по всем записям за ноябрь: '}${rows.length} ${plural(rows.length)}, не только на этой странице</small></td><td class="num${tc < 0 ? ' neg' : ''}" data-l="Касса">${fmt(tc)}</td><td class="num" data-l="Выручка">${fmt(tr)}</td><td class="c-exp"></td></tr>`;
      rangeEl.textContent = rows.length ? `${st.page * PER + 1}–${st.page * PER + slice.length} из ${rows.length}` : '';
      const nums = [];
      for (let p = 0; p < pages; p++) if (p === 0 || p === pages - 1 || Math.abs(p - st.page) <= 1) nums.push(p); else if (nums[nums.length - 1] !== '…') nums.push('…');
      pager.innerHTML = `<button type="button" data-page="${st.page - 1}" ${st.page === 0 ? 'disabled' : ''} aria-label="Назад">${ico('chevron-left')}</button>${nums.map((p) => (p === '…' ? '<span>…</span>' : `<button type="button" data-page="${p}" ${p === st.page ? 'aria-current="page"' : ''}>${p + 1}</button>`)).join('')}<button type="button" data-page="${st.page + 1}" ${st.page >= pages - 1 ? 'disabled' : ''} aria-label="Вперёд">${ico('chevron-right')}</button>`;
      const selRows = all.filter((o) => st.sel.has(o.id));
      bulk.classList.toggle('on', selRows.length > 0);
      bulk.innerHTML = selRows.length ? `<span>Выбрано <b>${selRows.length}</b></span><span>касса <b>${fmt(selRows.reduce((n, o) => n + o.cash, 0))}</b></span><span class="hide-narrow">выручка <b>${fmt(selRows.reduce((n, o) => n + o.revenue, 0))}</b></span><button type="button" class="btn btn-sm btn-ghost" data-clear>Снять выбор</button>` : '';
      if (root.dataset.forced !== '1') root.dataset.state = rows.length ? 'data' : 'empty';
      if (keep) { const n = root.querySelector(keep); n && n.focus({ preventScroll: true }); }
    }
    const plural = (n) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? 'запись' : a >= 2 && a <= 4 && (b < 10 || b >= 20) ? 'записи' : 'записей'; };

    root.addEventListener('click', (e) => {
      const t = e.target;
      const s = t.closest('[data-sort]');
      if (s) { if (st.sort === s.dataset.sort) st.dir = -st.dir; else { st.sort = s.dataset.sort; st.dir = ['cash', 'revenue', 'date'].includes(st.sort) ? -1 : 1; } st.page = 0; return draw(false); }
      const k = t.closest('[data-kind]');
      if (k) { st.kind = k.dataset.kind; st.page = 0; return draw(); }
      const p = t.closest('[data-page]');
      if (p && !p.disabled) { st.page = Number(p.dataset.page); draw(); $('.tbl-scroll', root).scrollTop = 0; return; }
      if (t.closest('[data-clear]')) { st.sel.clear(); return draw(false); }
      if (t.closest('[data-reset]')) { st.q = ''; st.kind = 'Все'; $('[data-q]', root).value = ''; root.dataset.forced = ''; return draw(); }
      if (t.closest('[data-act="reverse"]')) return GDK.toast('Обратная запись создана. Исходная осталась в журнале.', { icon: 'reverse', action: 'Отменить' });
      if (t.closest('[data-act]')) return;
      if (t.closest('.check')) return;
      const r = t.closest('tr.r');
      if (r) toggle(r.dataset.id);
    });
    // выбор меняется на месте: галочка успевает прорисоваться, фокус остаётся
    const syncSel = () => {
      const rows = $$('tr.r', tbody), on = rows.filter((r) => st.sel.has(r.dataset.id)).length, all = $('[data-all]', thead);
      if (all) { all.checked = rows.length > 0 && on === rows.length; all.indeterminate = on > 0 && on < rows.length; }
      const sel = window.GD.ops.filter((o) => st.sel.has(o.id));
      bulk.classList.toggle('on', sel.length > 0);
      bulk.innerHTML = sel.length ? `<span>Выбрано <b>${sel.length}</b></span><span>касса <b>${fmt(sel.reduce((n, o) => n + o.cash, 0))}</b></span><span class="hide-narrow">выручка <b>${fmt(sel.reduce((n, o) => n + o.revenue, 0))}</b></span><button type="button" class="btn btn-sm btn-ghost" data-clear>Снять выбор</button>` : '';
    };
    const toggle = (id) => {
      const was = st.open; st.open = was === id ? null : id;
      $$('tr.r', tbody).forEach((r) => { const on = r.dataset.id === st.open; r.classList.toggle('is-open', on); r.setAttribute('aria-expanded', String(on)); });
      $$('tr.x', tbody).forEach((x) => x.classList.toggle('on', x.dataset.x === st.open));
    };
    root.addEventListener('change', (e) => {
      const t = e.target;
      if (t.matches('[data-row]')) { const tr = t.closest('tr'), id = tr.dataset.id; t.checked ? st.sel.add(id) : st.sel.delete(id); tr.classList.toggle('is-sel', t.checked); syncSel(); }
      if (t.matches('[data-all]')) { const rows = view().slice(st.page * PER, st.page * PER + PER); rows.forEach((o) => (t.checked ? st.sel.add(o.id) : st.sel.delete(o.id))); $$('tr.r', tbody).forEach((r) => { r.classList.toggle('is-sel', t.checked); $('[data-row]', r).checked = t.checked; }); syncSel(); }
    });
    root.addEventListener('keydown', (e) => {
      const r = e.target.closest && e.target.closest('tr.r');
      if (!r || e.target !== r) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(r.dataset.id); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const rs = $$('tr.r', tbody); const n = rs[rs.indexOf(r) + (e.key === 'ArrowDown' ? 1 : -1)]; n && n.focus(); }
    });
    $('[data-q]', root).addEventListener('input', (e) => { st.q = e.target.value.trim().toLowerCase(); st.page = 0; root.dataset.forced = ''; draw(false); });
    // переключатели плотности и состояния стоят в панели сцены над таблицей
    const stage = root.closest('.sec') || document;
    stage.addEventListener('gd:seg', (e) => {
      const role = e.target.dataset.role;
      if (role === 'density') root.dataset.density = e.detail;
      if (role === 'tstate') {
        if (e.detail === 'data') { root.dataset.forced = ''; draw(); }
        else { root.dataset.forced = '1'; root.dataset.state = e.detail; if (e.detail === 'loading') draw(false); }
      }
    });
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tretry]'); if (!b || b.getAttribute('aria-busy') === 'true') return;
      b.setAttribute('aria-busy', 'true');
      setTimeout(() => { b.removeAttribute('aria-busy'); root.dataset.forced = ''; draw(); const seg = $('[data-role="tstate"]', stage); if (seg) { $$('button', seg).forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === 'data'))); GDK.placeSeg(seg); } }, 900);
    });
    draw();
  });
})();
