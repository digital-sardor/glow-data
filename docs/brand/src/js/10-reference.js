/* Glow Data · издание 7 · поиск и фильтр в справочнике компонентов. */
(function () {
  'use strict';
  const t = document.querySelector('.ref-table');
  if (!t) return;
  const q = document.querySelector('[data-ref-q]');
  let f = 'all';
  const run = () => {
    const v = q.value.trim().toLowerCase();
    let n = 0;
    t.querySelectorAll('tbody tr').forEach((r) => {
      const on = (f === 'all' || r.dataset.ok === f) && (!v || r.textContent.toLowerCase().includes(v));
      r.hidden = !on; if (on) n++;
    });
    document.querySelector('.ref-none').hidden = n > 0;
  };
  q.addEventListener('input', run);
  document.addEventListener('gd:seg', (e) => { if (e.target.dataset.role === 'ref') { f = e.detail; run(); } });
})();
