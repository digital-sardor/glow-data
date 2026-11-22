/* Glow Data · взаимодействия: кнопка с ответом, лист, сравнение «до и после», увеличение фото, рамки устройств, закрытие приёма. */
(function () {
  'use strict';
  const { $, $$, fmt, reduce } = GDK;

  /* ---------- кнопка: загрузка → успех → обратно. Повторное нажатие не срабатывает. ---------- */
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-async]');
    if (!b || b.getAttribute('aria-busy') === 'true' || b.classList.contains('is-done')) return;
    const label = $('.btn-label', b); if (!b.dataset.label) b.dataset.label = label.textContent; const was = b.dataset.label;
    const swap = (text) => { b.classList.add('swap'); setTimeout(() => { label.textContent = text; b.classList.remove('swap'); }, 110); };
    b.style.minWidth = b.offsetWidth + 'px'; // ширина не прыгает при смене подписи
    b.setAttribute('aria-busy', 'true'); swap(b.dataset.busy || 'Сохраняем');
    setTimeout(() => {
      b.removeAttribute('aria-busy'); b.classList.add('is-done'); swap(b.dataset.done || 'Готово');
      if (b.dataset.toast) GDK.toast(b.dataset.toast);
      b.dispatchEvent(new CustomEvent('gd:done', { bubbles: true }));
      setTimeout(() => { b.classList.remove('is-done'); swap(was); }, Number(b.dataset.hold || 1800));
    }, 950);
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-toast]:not([data-async])');
    if (b) GDK.toast(b.dataset.toast, { icon: b.dataset.toastIcon, action: b.dataset.toastAction, sticky: b.hasAttribute('data-toast-sticky') });
  });

  /* ---------- счётчик количества ---------- */
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.stepper button'); if (!b) return;
    const s = b.closest('.stepper'), out = $('output', s), min = Number(s.dataset.min || 0), max = Number(s.dataset.max || 99);
    const v = Math.max(min, Math.min(max, Number(out.textContent) + (b.dataset.d === '+' ? 1 : -1)));
    out.textContent = v;
    $('[data-d="-"]', s).disabled = v <= min; $('[data-d="+"]', s).disabled = v >= max;
    s.dispatchEvent(new CustomEvent('gd:step', { bubbles: true, detail: v }));
  });

  /* ---------- лист снизу: тянется пальцем, закрывается рывком ---------- */
  $$('.sheet-host').forEach((host) => {
    const sheet = $('.sheet', host), scrim = $('.sheet-scrim', host);
    let opener = null;
    sheet.inert = true;
    const open = (v) => { host.classList.toggle('open', v); sheet.style.transform = ''; sheet.setAttribute('aria-hidden', String(!v)); sheet.inert = !v; if (v) { opener = document.activeElement; const f = $('button:not(:disabled), input', sheet); f && f.focus({ preventScroll: true }); } else if (opener) { opener.focus({ preventScroll: true }); opener = null; } };
    host.addEventListener('click', (e) => { if (e.target.closest('[data-sheet-open]')) open(true); if (e.target.closest('[data-sheet-close]') || e.target === scrim) open(false); });
    host.addEventListener('keydown', (e) => { if (e.key === 'Escape') open(false); });
    let y0 = 0, t0 = 0, dy = 0, drag = false, lastY = 0, lastT = 0, vel = 0;
    const grab = $('.sheet-grab', sheet).parentElement;
    sheet.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, input, .sheet-body') && !e.target.closest('.sheet-grab')) return;
      drag = true; y0 = lastY = e.clientY; t0 = lastT = performance.now(); dy = 0; vel = 0; sheet.classList.add('dragging'); sheet.setPointerCapture(e.pointerId);
    });
    sheet.addEventListener('pointermove', (e) => {
      if (!drag) return;
      dy = e.clientY - y0;
      const now = performance.now(); if (now - lastT > 16) { vel = (e.clientY - lastY) / (now - lastT); lastY = e.clientY; lastT = now; } // скорость конца жеста
      const y = dy > 0 ? dy : dy / (1 + -dy / 60); // вверх — с плавным сопротивлением
      sheet.style.transform = `translateY(${y}px)`;
    });
    const end = () => {
      if (!drag) return; drag = false; sheet.classList.remove('dragging');
      if (performance.now() - lastT > 80) vel = 0;
      if (dy > sheet.offsetHeight * 0.35 || (vel > 0.5 && dy > 12)) open(false); else sheet.style.transform = '';
    };
    sheet.addEventListener('pointerup', end); sheet.addEventListener('pointercancel', end);
    void grab;
  });

  /* ---------- сравнение «до и после» ---------- */
  $$('.ba').forEach((ba) => {
    const set = (p) => { p = Math.max(0, Math.min(100, p)); ba.style.setProperty('--p', p + '%'); ba.setAttribute('aria-valuenow', Math.round(p)); ba.setAttribute('aria-valuetext', `«До» занимает ${Math.round(p)} % ширины`); };
    const fromEvent = (e) => { const r = ba.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * 100; };
    let drag = false, armed = null; const timers = [];
    const start = (e) => { drag = true; armed = null; ba.classList.add('drag'); ba.classList.remove('settle'); try { ba.setPointerCapture(e.pointerId); } catch (x) {} set(fromEvent(e)); };
    ba.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button !== 0) return; timers.forEach(clearTimeout); ba.classList.remove('settle'); if (e.pointerType === 'touch') armed = [e.clientX, e.clientY]; else start(e); });
    ba.addEventListener('pointermove', (e) => {
      if (armed) { const dx = Math.abs(e.clientX - armed[0]), dy = Math.abs(e.clientY - armed[1]); if (dx > 6 && dx > dy) start(e); else if (dy > 10) armed = null; }
      if (drag) set(fromEvent(e));
    });
    const up = () => { drag = false; armed = null; ba.classList.remove('drag'); };
    ba.addEventListener('pointerup', up); ba.addEventListener('pointercancel', up);
    ba.addEventListener('keydown', (e) => {
      const cur = Number(ba.getAttribute('aria-valuenow') || 50);
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); set(cur - (e.shiftKey ? 10 : 2)); }
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); set(cur + (e.shiftKey ? 10 : 2)); }
      if (e.key === 'Home') { e.preventDefault(); set(0); } if (e.key === 'End') { e.preventDefault(); set(100); }
    });
    ba.addEventListener('dblclick', () => { ba.classList.add('settle'); set(50); timers.push(setTimeout(() => ba.classList.remove('settle'), 300)); });
    // подсказка движением: один раз при первом появлении
    ba.addEventListener('gd:in', () => {
      if (reduce.matches) return;
      ba.classList.add('settle'); set(68);
      timers.push(setTimeout(() => set(38), 420), setTimeout(() => set(50), 840), setTimeout(() => ba.classList.remove('settle'), 1200));
    }, { once: true });
    GDK.observe(ba);
  });

  /* ---------- увеличение фото: двойное касание, колесо с Ctrl, щипок, перетаскивание ---------- */
  $$('.zoomer').forEach((z) => {
    const hud = $('[data-zoom]', z);
    let s = 1, x = 0, y = 0;
    const pts = new Map(); let d0 = 0, s0 = 1, mid0 = null, last = 0, lastP = [0, 0];
    const apply = (anim) => {
      const w = z.clientWidth, h = z.clientHeight;
      s = Math.max(1, Math.min(4, s));
      x = Math.min(0, Math.max(w - w * s, x)); y = Math.min(0, Math.max(h - h * s, y));
      z.classList.toggle('anim', !!anim); z.classList.toggle('zoomed', s > 1.01);
      z.style.setProperty('--zs', s); z.style.setProperty('--zx', x + 'px'); z.style.setProperty('--zy', y + 'px');
      if (hud) hud.textContent = `×${s.toFixed(1).replace('.', ',')}`;
    };
    const zoomAt = (ns, cx, cy, anim) => { ns = Math.max(1, Math.min(4, ns)); const r = z.getBoundingClientRect(), px = cx - r.left, py = cy - r.top; x = px - ((px - x) / s) * ns; y = py - ((py - y) / s) * ns; s = ns; apply(anim); };
    z.addEventListener('wheel', (e) => {
      const pinch = e.ctrlKey || e.metaKey;
      if (!pinch && s <= 1.01) return; // обычная прокрутка страницы не перехватывается
      e.preventDefault();
      if (pinch) zoomAt(s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.003)), e.clientX, e.clientY);
      else { x -= e.deltaX; y -= e.deltaY; apply(); } // увеличенный снимок двигается двумя пальцами
    }, { passive: false });
    z.addEventListener('pointerdown', (e) => {
      z.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); z.classList.remove('anim');
      if (pts.size === 2) { const [a, b] = [...pts.values()]; d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); s0 = s; mid0 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
      const now = performance.now();
      if (pts.size === 1 && now - last < 300 && Math.hypot(e.clientX - lastP[0], e.clientY - lastP[1]) < 30) zoomAt(s > 1.01 ? 1 : 2.5, e.clientX, e.clientY, true);
      last = pts.size === 1 ? now : 0; lastP = [e.clientX, e.clientY];
    });
    z.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); zoomAt(s0 * (d / d0), mid0[0], mid0[1]); }
      else if (s > 1.01) { x += e.clientX - prev[0]; y += e.clientY - prev[1]; apply(); }
    });
    const up = (e) => { pts.delete(e.pointerId); };
    z.addEventListener('pointerup', up); z.addEventListener('pointercancel', up);
    z.addEventListener('keydown', (e) => {
      const r = z.getBoundingClientRect(), c = [r.left + r.width / 2, r.top + r.height / 2];
      if (e.key === '+' || e.key === '=') zoomAt(s * 1.4, c[0], c[1]);
      if (e.key === '-') zoomAt(s / 1.4, c[0], c[1]);
      if (e.key === 'Escape' || e.key === '0') { s = 1; x = 0; y = 0; apply(true); }
      const step = 40; if (s > 1.01 && e.key.startsWith('Arrow')) { e.preventDefault(); if (e.key === 'ArrowLeft') x += step; if (e.key === 'ArrowRight') x -= step; if (e.key === 'ArrowUp') y += step; if (e.key === 'ArrowDown') y -= step; apply(); }
    });
    const host = z.closest('.zoom-wrap') || z.parentElement;
    host.addEventListener('click', (e) => {
      const b = e.target.closest('[data-z]'); if (!b) return;
      const r = z.getBoundingClientRect(), c = [r.left + r.width / 2, r.top + r.height / 2];
      if (b.dataset.z === 'in') zoomAt(s * 1.5, c[0], c[1], true);
      if (b.dataset.z === 'out') zoomAt(s / 1.5, c[0], c[1], true);
      if (b.dataset.z === 'reset') { s = 1; x = 0; y = 0; apply(true); }
    });
    apply();
  });

  /* ---------- рамки устройств: экран настоящего размера, уменьшенный под ширину сцены ---------- */
  const fit = (frame) => {
    const w = Number(frame.dataset.w), h = Number(frame.dataset.h);
    const avail = frame.parentElement.clientWidth;
    const k = Math.min(1, avail / w, Number(frame.dataset.max || 1));
    frame.style.setProperty('--k', k);
    frame.style.width = w * k + 'px'; frame.style.height = h * k + 'px';
  };
  const frames = $$('.frame[data-w]');
  const fitAll = () => frames.forEach(fit);
  fitAll(); addEventListener('resize', fitAll);
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => GDK.soon(fitAll)); $$('.frame-slot').forEach((s) => ro.observe(s)); }
  // переключатель ширины у экрана
  document.addEventListener('gd:seg', (e) => {
    if (e.target.dataset.role !== 'device') return;
    const frame = $('.frame[data-w]', e.target.closest('.screen-demo'));
    const [w, h] = e.detail.split('x').map(Number);
    frame.dataset.w = w; frame.dataset.h = h; frame.dataset.kind = w < 600 ? 'phone' : w < 1100 ? 'tablet' : 'laptop';
    $('.frame-in', frame).style.width = w + 'px'; $('.frame-in', frame).style.height = h + 'px';
    fit(frame);
  });
  document.addEventListener('gd:seg', (e) => {
    if (e.target.dataset.role !== 'dev') return;
    $('.frames', e.target.closest('.screen-demo')).dataset.dev = e.detail;
    fitAll(); GDK.placeAll();
  });
  document.addEventListener('gd:seg', (e) => {
    if (e.target.dataset.role !== 'sstate') return;
    $$('[data-sstate]', e.target.closest('.screen-demo')).forEach((n) => { n.hidden = n.dataset.sstate !== e.detail; });
  });

  /* закрытие приёма: при завершении остаток досчитывается от «было» к «стало» */
  document.addEventListener('gd:done', (e) => {
    const app = e.target.closest('.app'); const el = app && $('[data-left]', app);
    if (el) { const box = $('[data-close]', app); GDK.count(el, Number(el.dataset.now), { from: Number(box.dataset.before), dur: 500 }); }
  });
  /* ---------- закрытие приёма: живая арифметика аванса ---------- */
  $$('[data-close]').forEach((box) => {
    const before = Number(box.dataset.before), price = Number(box.dataset.price);
    const state = { paid: 0, done: false };
    const leftEl = $('[data-left]', box), barUsed = $('[data-bar-now]', box), barLeft = $('[data-bar-left]', box), dueEl = $('[data-due]', box);
    const upd = () => {
      const fromAdvance = Math.min(before, price), due = Math.max(0, price - before - state.paid), left = before - fromAdvance;
      GDK.count(leftEl, left, { dur: 500 });
      if (dueEl) dueEl.textContent = fmt(due);
      if (barUsed) barUsed.style.setProperty('--v', fromAdvance / 1e6); if (barLeft) barLeft.style.setProperty('--v', Math.max(left / 1e6, 0.0001));
    };
    box.addEventListener('click', (e) => {
      const b = e.target.closest('.batch'); if (b && !b.disabled) { $$('.batch', box).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }
      const w = e.target.closest('[data-window]'); if (w) { $$('[data-window]', box).forEach((x) => x.setAttribute('aria-pressed', String(x === w))); }
    });
    upd();
  });
})();
