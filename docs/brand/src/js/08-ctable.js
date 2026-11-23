/* Glow Data · издание 7 · таблица клиентов: закреплённая колонка, фильтры группами, поиск по цифрам телефона,
   действия строки, правка в строке (только текст договорённости), массовый выбор, «Показать ещё». */
(function () {
  'use strict';
  const root = document.querySelector('[data-ctable]');
  if (!root) return;
  const { $, $$, fmt, NB } = GDK;
  const I = (n) => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const rows = GD.clients.map((c) => ({ ...c, nextText: c.next ? c.next.text : '' }));
  const st = { q: '', bal: new Set(), src: new Set(), sort: 'lastVisit', dir: -1, shown: 8, sel: new Set(), edit: null };
  const ini = (n) => n.split(' ').map((w) => w[0]).slice(0, 2).join('');
  const dsh = (iso) => (iso ? `${iso.slice(8)}.${iso.slice(5, 7)}` : '—');
  const digits = (s) => s.replace(/\D/g, '');
  const mark = (text, q) => { if (!q || /\d{4,}/.test(q)) return esc(text); const i = text.toLowerCase().indexOf(q.toLowerCase()); return i < 0 ? esc(text) : `${esc(text.slice(0, i))}<mark>${esc(text.slice(i, i + q.length))}</mark>${esc(text.slice(i + q.length))}`; };
  const tone = (n) => ['', 't2', 't3', 't4'][[...n].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 4];

  function filtered() {
    const q = st.q.trim().toLowerCase(), qd = digits(q);
    return rows.filter((r) => {
      if (q && !(r.name.toLowerCase().includes(q) || (qd.length >= 4 && digits(r.phone).includes(qd)))) return false;
      if (st.bal.size && !((st.bal.has('debt') && r.balance < 0) || (st.bal.has('adv') && r.balance > 0))) return false;
      if (st.src.size && !st.src.has(r.source)) return false;
      return true;
    }).sort((a, b) => { const x = a[st.sort] ?? '', y = b[st.sort] ?? ''; return (typeof x === 'string' ? x.localeCompare(y, 'ru') : x - y) * st.dir; });
  }
  function draw() {
    const list = filtered(), view = list.slice(0, st.shown);
    $('tbody', root).innerHTML = view.map((r) => {
      const bal = r.balance < 0 ? `<span class="tag tag-bad">долг ${fmt(-r.balance)}</span>` : r.balance > 0 ? `<span class="tag tag-accent">аванс ${fmt(r.balance)}</span>` : '<span class="t2-ok">сошлись</span>';
      const editing = st.edit === r.id;
      return `<tr data-id="${r.id}" class="${st.sel.has(r.id) ? 'sel' : ''}">
<td class="t2-sel"><label class="check"><input type="checkbox" data-c-pick ${st.sel.has(r.id) ? 'checked' : ''} aria-label="Выбрать: ${esc(r.name)}"><span class="box">${I('check')}</span></label></td>
<td class="t2-name"><span class="avatar avatar-sm ${tone(r.name)}">${ini(r.name)}</span><span><b>${mark(r.name, st.q)}</b><small>${esc(r.phone)}</small></span></td>
<td class="t2-c">${r.visits}</td><td class="t2-c">${dsh(r.lastVisit)}</td>
<td class="t2-num">${fmt(r.revenue)}</td><td class="t2-num">${bal}</td>
<td class="t2-next">${editing ? `<span class="input t2-in"><input data-c-edit value="${esc(r.nextText)}" aria-label="Следующий шаг: ${esc(r.name)}" maxlength="80"></span><small class="t2-keys">Enter — сохранить · Esc — отменить</small>` : `<button type="button" class="t2-cell" data-c-start title="Изменить: двойное нажатие или Enter">${r.nextText ? esc(r.nextText) : '<span class="t2-ph">Добавить шаг</span>'}${I('edit')}</button>`}</td>
<td class="t2-act"><button type="button" class="icon-btn icon-btn-sm" data-c-menu aria-haspopup="menu" aria-label="Действия: ${esc(r.name)}">${I('more')}</button></td></tr>`;
    }).join('');
    $('.t2-empty', root).hidden = list.length > 0;
    $('.t2-scroll', root).hidden = list.length === 0;
    $('[data-c-range]', root).textContent = `${view.length} из ${list.length}${list.length !== rows.length ? ` · всего ${rows.length}` : ''}`;
    $('[data-c-more]', root).hidden = view.length >= list.length;
    // активные фильтры
    const act = [...(st.q ? [['q', `«${st.q}»`]] : []), ...[...st.bal].map((b) => ['bal:' + b, b === 'debt' ? 'Долг' : 'Аванс']), ...[...st.src].map((s) => ['src:' + s, s])];
    const box = $('[data-c-active]', root); box.hidden = !act.length;
    box.innerHTML = act.map(([k, t]) => `<button type="button" class="chip t2-x" data-c-drop="${esc(k)}" aria-label="Убрать фильтр ${esc(t)}">${esc(t)}${I('close')}</button>`).join('') + (act.length ? '<button type="button" class="btn btn-sm btn-ghost" data-c-reset>Сбросить все</button>' : '');
    $$('[data-c-bal]', root).forEach((b) => b.setAttribute('aria-pressed', String(st.bal.has(b.dataset.cBal))));
    $$('[data-c-src]', root).forEach((b) => b.setAttribute('aria-pressed', String(st.src.has(b.dataset.cSrc))));
    $$('[data-c-sort]', root).forEach((b) => { const on = b.dataset.cSort === st.sort; b.closest('th').setAttribute('aria-sort', on ? (st.dir > 0 ? 'ascending' : 'descending') : 'none'); $('use', b).setAttribute('href', `#i-${on ? (st.dir > 0 ? 'sort-up' : 'sort-down') : 'sort'}`); });
    const n = st.sel.size, bulk = $('[data-c-bulk]', root); bulk.hidden = !n; $('[data-c-n]', root).textContent = `Выбрано ${n}`;
    const all = $('[data-c-all]', root); all.checked = view.length && view.every((r) => st.sel.has(r.id)); all.indeterminate = !all.checked && view.some((r) => st.sel.has(r.id));
    if (st.edit) { const i = $('[data-c-edit]', root); if (i) { i.focus(); i.select(); } }
  }
  let menu = null;
  const closeMenu = () => { if (menu) { menu._for.setAttribute('aria-expanded', 'false'); menu.remove(); menu = null; } };
  root.addEventListener('click', (e) => {
    const t = e.target;
    if (t.closest('[data-c-bal]')) { const v = t.closest('[data-c-bal]').dataset.cBal; st.bal.has(v) ? st.bal.delete(v) : st.bal.add(v); st.shown = 8; return draw(); }
    if (t.closest('[data-c-src]')) { const v = t.closest('[data-c-src]').dataset.cSrc; st.src.has(v) ? st.src.delete(v) : st.src.add(v); st.shown = 8; return draw(); }
    if (t.closest('[data-c-drop]')) { const k = t.closest('[data-c-drop]').dataset.cDrop; if (k === 'q') { st.q = ''; $('[data-c-q]', root).value = ''; } else if (k.startsWith('bal:')) st.bal.delete(k.slice(4)); else st.src.delete(k.slice(4)); return draw(); }
    if (t.closest('[data-c-reset]')) { st.q = ''; $('[data-c-q]', root).value = ''; st.bal.clear(); st.src.clear(); return draw(); }
    if (t.closest('[data-c-sort]')) { const k = t.closest('[data-c-sort]').dataset.cSort; if (st.sort === k) st.dir *= -1; else { st.sort = k; st.dir = k === 'name' ? 1 : -1; } return draw(); }
    if (t.closest('[data-c-more]')) { st.shown += 8; return draw(); }
    if (t.closest('[data-c-clear]')) { st.sel.clear(); return draw(); }
    if (t.closest('[data-c-copy]')) { GDK.toast(`Скопировано телефонов: ${st.sel.size}`, { icon: 'copy' }); return; }
    if (t.closest('[data-c-start]')) { if (e.detail >= 2 || e.detail === 0) { st.edit = t.closest('tr').dataset.id; draw(); } return; }
    const mb = t.closest('[data-c-menu]');
    if (mb) {
      e.stopPropagation(); const had = menu && menu._for === mb; closeMenu(); if (had) return;
      const r = rows.find((x) => x.id === mb.closest('tr').dataset.id);
      menu = document.createElement('div'); menu.className = 'menu pop t2-menu'; menu.setAttribute('role', 'menu'); menu._for = mb; menu._t = performance.now();
      menu.innerHTML = `<button type="button" role="menuitem">${I('clients')}Открыть карту</button><button type="button" role="menuitem">${I('today')}Записать на приём</button><button type="button" role="menuitem" data-c-edit-start>${I('edit')}Изменить следующий шаг<kbd>Enter</kbd></button><hr><button type="button" role="menuitem">${I('copy')}Скопировать телефон</button>`;
      document.body.appendChild(menu); mb.setAttribute('aria-expanded', 'true');
      const rb = mb.getBoundingClientRect(), mh = menu.offsetHeight, up = rb.bottom + mh + 8 > innerHeight;
      Object.assign(menu.style, { position: 'fixed', right: `${Math.max(8, innerWidth - rb.right)}px`, top: `${up ? rb.top - mh - 4 : rb.bottom + 4}px` });
      menu.style.setProperty('--origin', up ? 'bottom right' : 'top right');
      $('button', menu).focus();
      menu.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.cEditStart !== undefined) { st.edit = r.id; closeMenu(); draw(); return; } GDK.toast(`${b.textContent.replace('Enter', '')}: ${r.name}`, { icon: 'check' }); closeMenu(); });
      return;
    }
  });
  root.addEventListener('dblclick', (e) => { const c = e.target.closest('[data-c-start]'); if (c) { st.edit = c.closest('tr').dataset.id; draw(); } });
  document.addEventListener('click', (e) => { if (menu && !e.target.closest('.t2-menu')) closeMenu(); });
  document.addEventListener('keydown', (e) => {
    if (!menu) return;
    if (e.key === 'Escape') { e.stopPropagation(); const b = menu._for; closeMenu(); b.focus(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const bs = $$('button', menu), i = bs.indexOf(document.activeElement); bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length].focus(); }
  }, true);
  const scrollClose = () => { if (menu && performance.now() - menu._t > 300) closeMenu(); };
  addEventListener('scroll', scrollClose, { passive: true });
  root.addEventListener('change', (e) => {
    if (e.target.matches('[data-c-pick]')) { const id = e.target.closest('tr').dataset.id; e.target.checked ? st.sel.add(id) : st.sel.delete(id); draw(); }
    if (e.target.matches('[data-c-all]')) { const view = filtered().slice(0, st.shown); view.forEach((r) => (e.target.checked ? st.sel.add(r.id) : st.sel.delete(r.id))); draw(); }
  });
  let qt = 0;
  root.addEventListener('input', (e) => { if (e.target.matches('[data-c-q]')) { clearTimeout(qt); qt = setTimeout(() => { st.q = e.target.value; st.shown = 8; draw(); }, 150); } });
  root.addEventListener('keydown', (e) => {
    if (e.target.matches('[data-c-edit]')) {
      if (e.key === 'Enter') { const r = rows.find((x) => x.id === st.edit); const v = e.target.value.trim(); const changed = v !== r.nextText; r.nextText = v; st.edit = null; draw(); if (changed) GDK.toast('Следующий шаг изменён', { icon: 'check', action: 'Отменить' }); }
      if (e.key === 'Escape') { st.edit = null; draw(); }
      return;
    }
    if (e.key === 'Enter' && e.target.matches('[data-c-start]')) { e.preventDefault(); st.edit = e.target.closest('tr').dataset.id; draw(); }
  });
  root.addEventListener('focusout', (e) => { if (e.target.matches('[data-c-edit]') && st.edit) setTimeout(() => { if (st.edit && !root.contains(document.activeElement)) { st.edit = null; draw(); } }, 0); });
  // тень у закреплённой колонки, когда таблица прокручена вбок
  const sc = $('.t2-scroll', root);
  sc.addEventListener('scroll', () => { scrollClose(); root.classList.toggle('t2-scrolled', sc.scrollLeft > 2); }, { passive: true });
  draw();
})();
