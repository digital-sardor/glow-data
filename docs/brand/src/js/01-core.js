/* Glow Data · поведение книги. Без зависимостей. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  root.classList.add('js');
  const setHover = () => root.classList.toggle('can-hover', fine.matches);
  setHover(); fine.addEventListener('change', setHover);

  // служебные параметры адреса: ?theme=dark — тема, ?only=charts — одна глава, ?shot=1 — без движения (для снимков и печати)
  const q = new URLSearchParams(location.search);
  if (q.get('theme')) root.dataset.theme = q.get('theme');
  if (q.get('shot')) {
    root.classList.add('shot');
    const errs = [];
    addEventListener('error', (e) => { errs.push(e.message); root.dataset.errors = errs.join(' | '); });
    const st = document.createElement('style');
    st.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}.topbar{position:static}';
    document.head.appendChild(st);
  }
  if (q.get('only')) {
    const keep = q.get('only').split(',');
    document.querySelectorAll('main > section').forEach((s) => { if (!keep.includes(s.id)) s.remove(); });
  }

  const NB = ' ';
  const fmt = (n) => (n < 0 ? '−' : '') + Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, NB);
  // «скоро»: следующий кадр, а если вкладка в фоне и кадров нет — через 60 мс
  const soon = (fn) => { let done = false; const run = () => { if (!done) { done = true; fn(); } }; requestAnimationFrame(run); setTimeout(run, 60); };
  const GDK = (window.GDK = { $, $$, fmt, reduce, NB, soon });

  /* ---------- тема ---------- */
  const setTheme = (t) => {
    root.dataset.theme = t;
    try { localStorage.setItem('gd-theme', t); } catch (e) {}
    $$('[data-set-theme]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setTheme === t)));
    root.classList.add('no-tr'); // тема меняется разом, без разнобоя переходов
    setTimeout(() => root.classList.remove('no-tr'), 60);
    $$('.seg').forEach(placeSeg);
    document.dispatchEvent(new CustomEvent('gd:theme', { detail: t }));
  };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-set-theme]'); if (b) setTheme(b.dataset.setTheme); });

  /* ---------- сегменты и вкладки с бегунком ---------- */
  function placeSeg(seg) {
    const on = $('[aria-pressed="true"]', seg);
    if (!on) return;
    seg.style.setProperty('--x', on.offsetLeft + 'px');
    seg.style.setProperty('--w', on.offsetWidth + 'px');
    requestAnimationFrame(() => seg.classList.add('ready'));
  }
  function placeTabs(tabs) {
    const on = $('[aria-selected="true"]', tabs);
    if (!on) return;
    tabs.style.setProperty('--x', on.offsetLeft + 'px');
    tabs.style.setProperty('--w', on.offsetWidth + 'px');
  }
  GDK.placeSeg = placeSeg;
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.seg button');
    if (b && !b.dataset.setTheme) {
      const seg = b.parentElement;
      $$('button', seg).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      placeSeg(seg);
      seg.dispatchEvent(new CustomEvent('gd:seg', { bubbles: true, detail: b.dataset.v }));
      soon(placeAll); // бегунки в только что показанных блоках
    }
    const t = e.target.closest('.tabs button');
    if (t) {
      const tabs = t.parentElement;
      $$('button', tabs).forEach((x) => x.setAttribute('aria-selected', String(x === t)));
      placeTabs(tabs);
      const host = tabs.closest('[data-tabs]');
      if (host) $$('[data-panel]', host).forEach((p) => { p.hidden = p.dataset.panel !== t.dataset.v; });
      tabs.dispatchEvent(new CustomEvent('gd:tab', { bubbles: true, detail: t.dataset.v }));
      soon(placeAll);
    }
    const c = e.target.closest('.chip[data-toggle]');
    if (c) c.setAttribute('aria-pressed', String(c.getAttribute('aria-pressed') !== 'true'));
  });
  document.addEventListener('keydown', (e) => {
    const t = e.target.closest && e.target.closest('.tabs button');
    if (!t || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const all = $$('button', t.parentElement);
    const n = all[(all.indexOf(t) + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length];
    n.focus(); n.click();
  });
  function placeAll() { $$('.seg').forEach(placeSeg); $$('.tabs').forEach(placeTabs); }
  GDK.placeAll = placeAll;
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeAll);
  addEventListener('resize', placeAll);
  addEventListener('load', placeAll);

  /* ---------- оглавление: текущая глава, поиск, шторка ---------- */
  const links = $$('#toc a');
  const secs = $$('main > section');
  const crumb = $('#crumb-cur');
  const bar = $('#progress-bar');
  let cur = null;
  const setCur = (id) => {
    if (cur === id) return; cur = id;
    links.forEach((a) => {
      const on = a.dataset.toc === id;
      if (on) { a.setAttribute('aria-current', 'true'); if (a.scrollIntoView && innerWidth > 900) a.scrollIntoView({ block: 'nearest', behavior: 'auto' }); }
      else a.removeAttribute('aria-current');
    });
    const s = document.getElementById(id);
    if (s && crumb) crumb.textContent = s.dataset.title;
  };
  let ticking = false;
  const onScroll = () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const y = scrollY + 120;
      let id = secs[0] && secs[0].id;
      for (const s of secs) { if (s.offsetTop <= y) id = s.id; else break; }
      setCur(id);
      const max = document.documentElement.scrollHeight - innerHeight;
      if (bar) bar.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
    });
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]'); if (!a) return;
    const t = document.getElementById(a.getAttribute('href').slice(1)); if (!t) return;
    e.preventDefault();
    const y = t.getBoundingClientRect().top + scrollY - 64;
    scrollTo({ top: y, behavior: Math.abs(y - scrollY) < 2200 && !reduce.matches ? 'smooth' : 'auto' });
    history.replaceState(null, '', '#' + t.id);
  });
  const search = $('#toc-search');
  if (search) {
    search.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase();
      let any = false;
      links.forEach((a) => { const hit = !q || a.textContent.toLowerCase().includes(q); a.hidden = !hit; any = any || hit; });
      $$('.toc-group').forEach((g) => { g.hidden = !$$('a', g).some((a) => !a.hidden); });
      $('.toc-empty').hidden = any;
    });
    search.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { const f = links.find((a) => !a.hidden); if (f) { f.click(); search.blur(); } }
      if (e.key === 'Escape') { search.value = ''; search.dispatchEvent(new Event('input')); search.blur(); }
    });
    addEventListener('keydown', (e) => {
      if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); openRail(true); search.focus(); }
    });
  }
  const rail = $('#rail'), scrim = $('#rail-scrim'), opener = $('#rail-open');
  function openRail(v) {
    if (innerWidth > 900) return;
    rail.classList.toggle('open', v); scrim.hidden = !v; opener.setAttribute('aria-expanded', String(v)); rail.inert = !v;
    if (v) { const f = $('#toc a[aria-current], #toc a'); f && f.focus({ preventScroll: true }); } else opener.focus({ preventScroll: true });
  }
  const syncRail = () => { rail.inert = innerWidth <= 900 && !rail.classList.contains('open'); };
  syncRail(); addEventListener('resize', syncRail);
  if (opener) {
    opener.addEventListener('click', () => openRail(!rail.classList.contains('open')));
    scrim.addEventListener('click', () => openRail(false));
    rail.addEventListener('click', (e) => { if (e.target.closest('a')) openRail(false); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape') openRail(false); });
  }

  /* ---------- появление при прокрутке ---------- */
  const seen = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      en.target.classList.add('in');
      en.target.dispatchEvent(new CustomEvent('gd:in'));
      // после появления класс снимается: у элемента снова свои переходы и отклик на нажатие
      if (en.target.classList.contains('rv')) setTimeout(() => en.target.classList.remove('rv', 'in'), 900);
      seen.unobserve(en.target);
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  GDK.observe = (el) => seen.observe(el);
  $$('.rv, [data-in]').forEach((el) => seen.observe(el));
  // страховка: если наблюдатель не сработал (печать, снимок страницы), через 2.5 с показать всё
  GDK.revealAll = () => $$('.rv:not(.in), [data-in]:not(.in)').forEach((el) => { el.classList.add('in'); el.dispatchEvent(new CustomEvent('gd:in')); });
  addEventListener('beforeprint', GDK.revealAll);
  if (q.get('shot')) addEventListener('load', () => { GDK.revealAll(); document.querySelectorAll('.chart, .kpi-detail').forEach((c) => c.classList.add('drawn')); setTimeout(() => { GDK.revealAll(); document.querySelectorAll('.chart').forEach((c) => c.classList.add('drawn')); const s = q.get('state'); if (s) document.querySelectorAll('[data-role="state-all"] [data-v="' + s + '"], [data-role="tstate"] [data-v="' + s + '"], [data-role="sstate"] [data-v="' + s + '"]').forEach((b) => b.click()); const cw = root.clientWidth, bad = []; document.querySelectorAll('body *').forEach((e) => { const r = e.getBoundingClientRect(); if (r.width > 0 && r.right > cw + 1 && !e.closest('.spec-scroll,.atlas-scroll,.tbl-scroll,.tabs,.tbl-filters,.frame,.code-block,.sheet-host,.toc,.rail,.tip,.toasts,.seg,.pp-presets,.mp-chips,.st-nav,.t2-scroll,.t2-src,.fade-row,.cl-tbl,.v8-chips,.v8-mp-chips')) bad.push((e.id || e.className || e.tagName) + ':' + Math.round(r.right)); }); root.dataset.overflow = root.scrollWidth + '/' + cw + ' ' + [...new Set(bad)].slice(0, 8).join(', '); if (parent !== window) parent.postMessage({ gd: 1, errors: root.dataset.errors || "", overflow: root.dataset.overflow }, "*"); const dv = q.get("dev"); if (dv) document.querySelectorAll('[data-role="dev"] [data-v="' + dv + '"]').forEach((b) => b.click()); const k = q.get("kpi"); if (k) { const t = document.querySelector('.kpi[data-k="' + k + '"]'); t && t.click(); } }, 300); });

  /* ---------- счёт чисел ---------- */
  const ease = (t) => 1 - Math.pow(1 - t, 4);
  GDK.count = (el, to, o = {}) => {
    const from = o.from != null ? o.from : (el._shown != null ? el._shown : Number(el.dataset.now || 0));
    el.dataset.now = to;
    const sign = o.sign && to > 0 ? '+' : '';
    if (reduce.matches || from === to || root.classList.contains('shot')) { el.textContent = sign + fmt(to); el._shown = to; return; }
    const t0 = performance.now(), dur = o.dur || 900;
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const v = from + (to - from) * ease(p);
      const k = Math.abs(to - from) > 2e5 ? 1e4 : 1; // крупные суммы идут круглыми шагами, без мельтешения
      el._shown = p < 1 ? Math.round(v / k) * k : to;
      el.textContent = (p < 1 ? (v > 0 && sign ? '+' : '') : sign) + fmt(el._shown);
      if (p < 1 && Number(el.dataset.now) === to) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  $$('[data-count]').forEach((el) => {
    const to = Number(el.dataset.count);
    el.textContent = fmt(to); // без скрипта и до появления число уже верное
    const host = el.closest('.rv, [data-in]');
    const run = () => GDK.count(el, to, { from: 0, sign: el.hasAttribute('data-sign') });
    if (host) host.addEventListener('gd:in', run, { once: true });
  });

  /* ---------- подсказка ---------- */
  const tip = $('#tip');
  let tipT = 0, tipWarm = 0;
  GDK.tip = {
    show(html, x, y, o = {}) {
      tip.innerHTML = html; tip.hidden = false;
      tip.classList.toggle('follow', !!o.follow);
      const w = tip.offsetWidth, h = tip.offsetHeight, pad = 10;
      let tx = x - w / 2, ty = y - h - 12;
      if (o.side === 'right') { tx = x + 14; ty = y - h / 2; if (tx + w > innerWidth - pad) tx = x - w - 14; }
      tx = Math.max(pad, Math.min(innerWidth - w - pad, tx));
      if (ty < pad) ty = y + 16;
      tip.style.setProperty('--tx', Math.round(tx) + 'px'); tip.style.setProperty('--ty', Math.round(ty) + 'px');
      void tip.offsetWidth; tip.classList.add('on');
    },
    hide() { tip.classList.remove('on'); tipWarm = performance.now(); },
  };
  // простые подсказки по data-tip: задержка только у первой, соседние открываются сразу
  const tipFor = (el) => {
    const r = el.getBoundingClientRect();
    GDK.tip.show(el.dataset.tip, r.left + r.width / 2, r.top);
  };
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest('[data-tip]'); if (!el || e.pointerType === 'touch') return;
    clearTimeout(tipT);
    const warm = performance.now() - tipWarm < 350;
    tipT = setTimeout(() => tipFor(el), warm ? 0 : 320);
  });
  document.addEventListener('pointerout', (e) => { if (e.pointerType === 'touch') return; const el = e.target.closest('[data-tip]'); if (el && !(e.relatedTarget && el.contains(e.relatedTarget))) { clearTimeout(tipT); GDK.tip.hide(); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { clearTimeout(tipT); GDK.tip.hide(); } });
  // касание: подсказка по нажатию, держится 6 секунд или до касания в другом месте
  document.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; const el = e.target.closest('[data-tip]'); clearTimeout(tipT); if (el) { tipFor(el); tipT = setTimeout(() => GDK.tip.hide(), 6000); } else if (!e.target.closest('.plot')) GDK.tip.hide(); });
  document.addEventListener('focusin', (e) => { const el = e.target.closest('[data-tip]'); if (el && el.matches(':focus-visible')) tipFor(el); });
  document.addEventListener('focusout', (e) => { if (e.target.closest('[data-tip]')) GDK.tip.hide(); });
  addEventListener('scroll', () => { if (tip.classList.contains('on')) GDK.tip.hide(); }, { passive: true });

  /* ---------- сообщения ---------- */
  const toasts = $('#toasts');
  GDK.toast = (text, o = {}) => {
    const t = document.createElement('div');
    t.className = 'toast enter';
    t.innerHTML = `<svg class="i" aria-hidden="true"><use href="#i-${o.icon || 'success'}"/></svg><span>${text}</span>${o.action ? `<button type="button">${o.action}</button>` : ''}`;
    toasts.appendChild(t);
    void t.offsetWidth; soon(() => t.classList.remove('enter'));
    if (o.sticky) t.dataset.sticky = '1';
    const close = () => { t.classList.add('leave'); setTimeout(() => t.remove(), 200); };
    const timer = o.sticky ? 0 : setTimeout(close, o.ms || 4000);
    if (o.sticky) { const x = document.createElement('button'); x.type = 'button'; x.textContent = 'Закрыть'; x.addEventListener('click', close); t.appendChild(x); }
    if (o.action) $('button', t).addEventListener('click', () => { clearTimeout(timer); close(); o.onAction && o.onAction(); });
    const loose = [...toasts.children].filter((x) => !x.dataset.sticky && !x.classList.contains('leave'));
    while (loose.length > 2) { const old = loose.shift(); old.classList.add('leave'); setTimeout(() => old.remove(), 200); }
    return close;
  };
})();
