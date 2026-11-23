/* Издание 8: живой образец всплывающего окна (как Floating в web/components/ui/pickers.tsx). */
(() => {
  const host = document.querySelector('[data-fl]'); if (!host) return;
  const GAP = 6, EDGE = 8, MG = 'ноября';
  let pop = null, btn = null;
  const cal = (sel) => { let h = ''; ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].forEach((w) => { h += `<i class="off">${w}</i>`; }); for (let i = 0; i < 6; i++) h += '<i class="off"></i>'; for (let d = 1; d <= 30; d++) h += `<button type="button" class="${d === sel ? 'on' : ''}" data-d="${d}">${d}</button>`; return h; };
  function place() {
    if (!pop) return;
    const r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, vw = innerWidth, vh = innerHeight;
    const up = r.bottom + GAP + h > vh - EDGE && r.top - GAP - h >= EDGE;
    pop.classList.toggle('is-up', up);
    pop.style.top = (up ? r.top - GAP - h : r.bottom + GAP) + 'px';
    pop.style.left = Math.min(Math.max(EDGE, r.right - w), vw - w - EDGE) + 'px';
  }
  function close(focus = true) { if (!pop) return; pop.remove(); pop = null; btn.setAttribute('aria-expanded', 'false'); if (focus) btn.focus({ preventScroll: true }); btn = null; }
  function open(b) {
    close(false); btn = b; b.setAttribute('aria-expanded', 'true');
    pop = document.createElement('div'); pop.className = 'fl-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Выбор даты');
    pop.innerHTML = `<b>Ноябрь 2026</b><div class="fl-cal">${cal(Number(b.dataset.day))}</div>`;
    document.body.appendChild(pop); place();
    (pop.querySelector('button.on') || pop.querySelector('button')).focus({ preventScroll: true });
  }
  host.addEventListener('click', (e) => { const b = e.target.closest('[data-fl-open]'); if (!b) return; if (btn === b) close(); else open(b); });
  document.addEventListener('click', (e) => {
    if (!pop) return;
    const d = e.target.closest('.fl-pop [data-d]');
    if (d) { btn.dataset.day = d.dataset.d; btn.lastChild.textContent = `${d.dataset.d} ${MG}`; window.GDK && GDK.toast && GDK.toast(`Дата: ${d.dataset.d} ${MG}`); close(); return; }
    if (!e.target.closest('.fl-pop') && !e.target.closest('[data-fl-open]')) close(false);
  });
  document.addEventListener('keydown', (e) => { if (pop && e.key === 'Escape') { e.stopPropagation(); close(); } }, true);
  addEventListener('scroll', place, { passive: true, capture: true }); addEventListener('resize', place);
})();
