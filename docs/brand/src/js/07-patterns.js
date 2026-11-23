/* Glow Data · издание 7 · мелкая логика глав-паттернов: возврат больше аванса, каркасы, повторная загрузка, кнопка в работе, тема «как в системе». */
(function () {
  'use strict';
  const { $, $$ } = GDK;
  document.addEventListener('change', (e) => {
    const ok = e.target.closest('[data-over-ok]');
    if (ok) { const b = $('[data-over-btn]', ok.closest('.dialog')); b.disabled = !ok.checked; }
  });
  document.addEventListener('gd:seg', (e) => {
    if (e.target.dataset.role !== 'skel') return;
    const c = $('.sk-cat', e.target.closest('.sec'));
    c.dataset.skel = e.detail;
    if (e.detail === 'data') $$('[data-spark]', c).forEach((h) => { GDK.spark(h, h.dataset.spark.split(',').map(Number)); h.classList.add('drawn'); });
  });
  document.addEventListener('click', (e) => {
    const rr = e.target.closest('[data-refetch-run]');
    if (rr) {
      const r = $('[data-refetch]', rr.closest('.stage'));
      if (!r.classList.contains('busy')) { r.classList.add('busy'); setTimeout(() => r.classList.toggle('busy', false), GDK.reduce.matches ? 400 : 1400); }
    }
    const bd = e.target.closest('[data-busy-demo]');
    if (bd && bd.getAttribute('aria-busy') !== 'true') {
      const l = $('.btn-label', bd);
      bd.style.width = bd.offsetWidth + 'px';
      bd.setAttribute('aria-busy', 'true');
      l.innerHTML = '<span class="spinner" aria-hidden="true"></span>Закрываем…';
      setTimeout(() => { l.textContent = 'Приём закрыт'; bd.setAttribute('aria-busy', 'false'); setTimeout(() => { l.textContent = 'Завершить приём'; bd.style.width = ''; }, 1600); }, 1200);
    }
    const sys = e.target.closest('[data-pm-system]');
    if (sys) {
      const t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      const b = document.querySelector(`[data-set-theme="${t}"]`);
      if (b) b.click();
      $$('[data-pm-system]').forEach((x) => x.setAttribute('aria-pressed', 'true'));
    } else if (e.target.closest('[data-set-theme]')) $$('[data-pm-system]').forEach((x) => x.setAttribute('aria-pressed', 'false'));
    if (e.target.closest('[data-retry-banner]')) GDK.toast('Связь есть, данные обновлены', { icon: 'success' });
  });
})();
