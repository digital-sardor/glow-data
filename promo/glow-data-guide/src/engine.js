/* Движок сцены видео-гайда. Всё строится из window.SCENE (журнал действий записи) и зависит только от времени шкалы.
   Координаты: «сцена» — кадр при камере 1:1; «кадр» — после камеры (film = t + z * stage). */
(function () {
  const S = window.SCENE;
  const $ = (s) => document.querySelector(s);
  const NS = "http://www.w3.org/2000/svg";
  const svg = (parent, tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.appendChild(e); return e; };
  const tl = gsap.timeline({ paused: true });
  const VIEW = { x0: 0, x1: 1920, y0: 132, y1: 1020, cx: 960, cy: 576 };
  const phone = S.device === "phone";

  // ---------- устройство ----------
  const L = phone
    ? (() => { const s = 814 / 844, w = 390 * s, h = 814, pad = 15; const left = Math.round(960 - (w + 2 * pad) / 2); return { s, sx: left + pad, sy: 160 + pad, sw: w, sh: h, dev: { x: left, y: 160, w: w + 2 * pad, h: h + 2 * pad } }; })()
    : (() => { const s = 800 / 900, w = 1440 * s, h = 800, left = Math.round(960 - w / 2); return { s, sx: left, sy: 160 + 44, sw: w, sh: h, dev: { x: left, y: 160, w, h: h + 44 } }; })();
  const dev = $("#device");
  Object.assign(dev.style, { left: L.dev.x + "px", top: L.dev.y + "px", width: L.dev.w + "px", height: L.dev.h + "px" });
  const scr = $("#screen");
  Object.assign(scr.style, { width: L.sw + "px", height: L.sh + "px" });
  const toStage = (r) => ({ x: L.sx + r.x * L.s, y: L.sy + r.y * L.s, w: r.w * L.s, h: r.h * L.s, r: (r.r || 0) * L.s });

  // ---------- камера ----------
  const ZOOM = phone ? 1.4 : 1.65, MOVE = 0.6;
  function camFor(rs, z) {
    const cx = rs.x + rs.w / 2, cy = rs.y + rs.h / 2;
    let tx = VIEW.cx - z * cx, ty = VIEW.cy - z * cy;
    const d = L.dev, m = 36;
    if ((d.h + 2 * m) * z >= VIEW.y1 - VIEW.y0) { ty = Math.min(ty, VIEW.y0 - z * (d.y - m)); ty = Math.max(ty, VIEW.y1 - z * (d.y + d.h + m)); }
    if ((d.w + 2 * m) * z >= VIEW.x1 - VIEW.x0) { tx = Math.min(tx, VIEW.x0 - z * (d.x - m)); tx = Math.max(tx, VIEW.x1 - z * (d.x + d.w + m)); }
    return { z, tx, ty };
  }
  const BASE = { z: 1, tx: 0, ty: 0 };
  const film = (c, p) => ({ x: c.tx + c.z * p.x, y: c.ty + c.z * p.y });

  // кадры удержания камеры из журнала
  const ev = S.events.slice().sort((a, b) => a.t - b.t);
  const same = (a, b) => a && b && Math.abs(a.x - b.x) < 4 && Math.abs(a.y - b.y) < 4 && Math.abs(a.w - b.w) < 4;
  const shots = [];
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i];
    if (e.kind === "focus") {
      const tap = ev.slice(i + 1).find((x) => x.kind === "tap" || x.kind === "click");
      let end = (tap ? tap.t : e.t + 0.7) + 0.5;
      const ty = ev.slice(i + 1).find((x) => x.kind === "type");
      if (ty && same(ty.rect, e.rect) && ty.t - end < 0.6) end = ty.t + (ty.dur || 0) + 0.4;
      e._end = end; e._tap = tap;
      shots.push({ t0: e.t, t1: end, rect: e.rect, z: e.zoom || ZOOM, src: e });
    } else if (e.kind === "point") {
      e._end = e.t + (e.dur || 1.6);
      shots.push({ t0: e.t, t1: e._end, rect: e.rect, z: e.zoom || ZOOM, src: e });
    }
  }
  if (S.camera === false) shots.length = 0;
  let cur = BASE, prevEnd = 0;
  const camTween = (from, to, t, d) => { tl.fromTo("#cam", { x: from.tx, y: from.ty, scale: from.z }, { x: to.tx, y: to.ty, scale: to.z, duration: d, ease: "power3.inOut", immediateRender: false }, t); };
  gsap.set("#cam", { x: 0, y: 0, scale: 1 });
  shots.forEach((sh, i) => {
    sh.cam = camFor(toStage(sh.rect), sh.z);
    let st = Math.max(prevEnd, sh.t0 - MOVE);
    if (i > 0 && st - prevEnd > 0.9 && cur !== BASE) { camTween(cur, BASE, prevEnd, 0.6); cur = BASE; st = Math.max(st, prevEnd + 0.6); }
    const d = Math.max(0.3, Math.min(MOVE, sh.t0 + 0.05 - st));
    camTween(cur, sh.cam, st, d);
    cur = sh.cam; prevEnd = sh.t1;
    sh.settled = st + d;
  });
  if (cur !== BASE) camTween(cur, BASE, Math.min(prevEnd, S.duration - 0.7), 0.6);
  const camAt = (t) => { let c = BASE; for (const sh of shots) { if (t >= sh.settled - 0.01 && t <= sh.t1 + 0.01) c = sh.cam; } return c; };

  // ---------- отметки ----------
  const marks = $("#marks");
  const defs = svg(marks, "defs");
  const cp = svg(defs, "clipPath", { id: "scrClip" });
  svg(cp, "rect", { x: L.sx, y: L.sy, width: L.sw, height: L.sh, rx: phone ? 48 : 0 });
  const dimG = svg(marks, "g", { "clip-path": "url(#scrClip)" });
  const g = svg(marks, "g");
  const dimPath = (rs, pad) => {
    const x = rs.x - pad, y = rs.y - pad, w = rs.w + 2 * pad, h = rs.h + 2 * pad, r = Math.min(rs.r + pad, h / 2);
    return `M-4000,-4000H6000V6000H-4000Z M${x + r},${y}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + h - r}A${r},${r} 0 0 1 ${x + w - r},${y + h}H${x + r}A${r},${r} 0 0 1 ${x},${y + h - r}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}Z`;
  };
  const outline = (rs, pad) => ({ x: rs.x - pad, y: rs.y - pad, width: rs.w + 2 * pad, height: rs.h + 2 * pad, rx: Math.min(rs.r + pad, (rs.h + 2 * pad) / 2) });

  function drawFocus(e) {
    const rs = toStage(e.rect), pad = 5;
    const t0 = e.t, t1 = e._end;
    const dim = svg(dimG, "path", { d: dimPath(rs, pad), class: "dim", opacity: 0 });
    tl.to(dim, { opacity: 1, duration: 0.3, ease: "power2.out" }, t0);
    tl.to(dim, { opacity: 0, duration: 0.35, ease: "power2.in" }, t1 - 0.35);
    const o = outline(rs, pad);
    const glow = svg(g, "rect", { ...o, class: "ol-glow", opacity: 0 });
    const ol = svg(g, "rect", { ...o, class: "ol", pathLength: 1, "stroke-dasharray": 1, "stroke-dashoffset": 1 });
    const cxp = rs.x + rs.w / 2, cyp = rs.y + rs.h / 2;
    for (const el of [ol, glow]) el.style.transformOrigin = `${cxp}px ${cyp}px`;
    tl.to(ol, { attr: { "stroke-dashoffset": 0 }, duration: 0.45, ease: "power2.out" }, t0 + 0.05);
    tl.to(glow, { opacity: 1, duration: 0.3 }, t0 + 0.3);
    tl.to([ol, glow], { opacity: 0, duration: 0.3, ease: "power2.in" }, t1 - 0.3);
    if (e._tap) {
      const tt = e._tap.t;
      tl.to([ol, glow], { scale: 0.96, duration: 0.08, ease: "power2.out" }, tt);
      tl.to([ol, glow], { scale: 1, duration: 0.25, ease: "back.out(3)" }, tt + 0.08);
    }
    if (e.label) callout(e, rs, t0 + 0.15, t1 - 0.12);
  }

  function ripple(e) {
    const p = { x: L.sx + e.x * L.s, y: L.sy + e.y * L.s };
    const dot = svg(g, "circle", { cx: p.x, cy: p.y, r: 0, class: "dot" });
    const r1 = svg(g, "circle", { cx: p.x, cy: p.y, r: 6, class: "rip", opacity: 0 });
    const r2 = svg(g, "circle", { cx: p.x, cy: p.y, r: 6, class: "rip", opacity: 0 });
    tl.fromTo(dot, { attr: { r: 0 }, opacity: 1 }, { attr: { r: 18 }, duration: 0.12, ease: "power2.out", immediateRender: false }, e.t);
    tl.to(dot, { opacity: 0, duration: 0.35, ease: "power1.in" }, e.t + 0.14);
    tl.fromTo(r1, { attr: { r: 8 }, opacity: 0.95 }, { attr: { r: 46 }, opacity: 0, duration: 0.6, ease: "power2.out", immediateRender: false }, e.t);
    tl.fromTo(r2, { attr: { r: 8 }, opacity: 0.6 }, { attr: { r: 70 }, opacity: 0, duration: 0.8, ease: "power2.out", immediateRender: false }, e.t + 0.1);
  }

  function shutter(e) {
    const rs = { x: L.sx, y: L.sy, w: L.sw, h: L.sh };
    const fl = svg(g, "rect", { x: rs.x, y: rs.y, width: rs.w, height: rs.h, rx: phone ? 48 : 0, class: "flash", opacity: 0 });
    tl.fromTo(fl, { opacity: 0 }, { opacity: 0.92, duration: 0.06, immediateRender: false }, e.t);
    tl.to(fl, { opacity: 0, duration: 0.45, ease: "power2.out" }, e.t + 0.08);
  }

  function scrollMark(e) {
    const down = e.dy > 0, x = L.sx + L.sw - 22, cy = L.sy + L.sh * 0.5;
    const grp = svg(g, "g", { opacity: 0 });
    svg(grp, "rect", { x: x - 3, y: cy - 90, width: 6, height: 180, rx: 3, class: "scr-track" });
    const th = svg(grp, "rect", { x: x - 3, y: cy - 28, width: 6, height: 56, rx: 3, class: "scr-thumb" });
    const chev = svg(grp, "path", { d: down ? `M${x - 9},${cy + 112} l9,9 l9,-9` : `M${x - 9},${cy - 112} l9,-9 l9,9`, fill: "none", stroke: "var(--mark)", "stroke-width": 3, "stroke-linecap": "round", "stroke-linejoin": "round", "vector-effect": "non-scaling-stroke" });
    const d = Math.max(0.4, e.dur || 0.7);
    tl.to(grp, { opacity: 1, duration: 0.15 }, e.t - 0.05);
    tl.fromTo(th, { attr: { y: down ? cy - 90 : cy + 34 } }, { attr: { y: down ? cy + 34 : cy - 90 }, duration: d, ease: "power2.inOut", immediateRender: false }, e.t);
    tl.fromTo(chev, { y: 0 }, { y: down ? 14 : -14, duration: d, ease: "power2.inOut", immediateRender: false }, e.t);
    tl.to(grp, { opacity: 0, duration: 0.25 }, e.t + d + 0.1);
  }

  // ---------- курсор (только ноутбук, по выбору) ----------
  let cursor = null, cpos = null;
  if (!phone && S.cursor) {
    cursor = $("#cursor");
    cpos = { x: L.sx + L.sw * 0.62, y: L.sy + L.sh * 0.78 };
    gsap.set(cursor, { x: cpos.x - 3, y: cpos.y - 3, opacity: 0 });
    tl.to(cursor, { opacity: 1, duration: 0.3 }, 0.2);
  }
  function cursorTo(e) {
    const rs = toStage(e.rect);
    const to = { x: rs.x + Math.min(rs.w * 0.5, rs.w - 8), y: rs.y + rs.h * 0.55 };
    tl.to(cursor, { x: to.x - 3, y: to.y - 3, duration: 0.55, ease: "power3.inOut" }, e.t - 0.05);
    cpos = to;
    if (e._tap) {
      tl.to(cursor, { scale: 0.82, duration: 0.07 }, e._tap.t - 0.02);
      tl.to(cursor, { scale: 1, duration: 0.2, ease: "back.out(3)" }, e._tap.t + 0.06);
    }
  }

  // ---------- подписи со стрелками ----------
  const cos = $("#callouts");
  function callout(e, rs, t0, t1) {
    const sh = shots.find((x) => x.src === e);
    const c = sh ? sh.cam : BASE;
    const a = film(c, { x: rs.x - 5, y: rs.y - 5 }), b = film(c, { x: rs.x + rs.w + 5, y: rs.y + rs.h + 5 });
    const tr = { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
    const box = document.createElement("div"); box.className = "co"; cos.appendChild(box);
    const pill = document.createElement("div"); pill.className = "pill"; pill.textContent = e.label; box.appendChild(pill);
    const pw = pill.offsetWidth, ph = 62, GAP = 64;
    let px, py, from, to;
    if (phone) {
      const dl = film(c, { x: L.dev.x, y: 0 }).x, dr = film(c, { x: L.dev.x + L.dev.w, y: 0 }).x;
      const left = (e.arrow ? e.arrow === "left" : tr.cx < 960) && dl - GAP - pw >= 120 || dr + GAP + pw > 1800;
      py = Math.max(184, Math.min(1000 - ph, tr.cy - ph / 2));
      if (left) { px = Math.max(120, dl - GAP - pw); from = { x: px + pw + 10, y: py + ph / 2 }; to = { x: tr.x - 12, y: tr.cy }; }
      else { px = Math.min(1800 - pw, dr + GAP); from = { x: px - 10, y: py + ph / 2 }; to = { x: tr.x + tr.w + 12, y: tr.cy }; }
    } else {
      const above = tr.cy > VIEW.cy;
      px = Math.max(120, Math.min(1800 - pw, tr.cx - pw / 2));
      py = above ? tr.y - GAP - ph : tr.y + tr.h + GAP;
      py = Math.max(184, Math.min(1000 - ph, py));
      from = { x: px + pw / 2, y: above ? py + ph + 10 : py - 10 };
      to = { x: Math.max(tr.x + 16, Math.min(tr.x + tr.w - 16, px + pw / 2)), y: above ? tr.y - 12 : tr.y + tr.h + 12 };
    }
    pill.style.left = px + "px"; pill.style.top = py + "px";
    const s = document.createElementNS(NS, "svg"); box.appendChild(s);
    const mx = (from.x + to.x) / 2, my = (from.y + to.y) / 2;
    const bend = phone ? { x: mx, y: from.y + (to.y - from.y) * 0.15 } : { x: from.x + (to.x - from.x) * 0.15, y: my };
    const path = svg(s, "path", { d: `M${from.x},${from.y} Q${bend.x},${bend.y} ${to.x},${to.y}`, class: "arr", pathLength: 1, "stroke-dasharray": 1, "stroke-dashoffset": 1 });
    const ang = Math.atan2(to.y - bend.y, to.x - bend.x), hl = 16;
    const head = svg(s, "path", { d: `M${to.x - hl * Math.cos(ang - 0.5)},${to.y - hl * Math.sin(ang - 0.5)} L${to.x},${to.y} L${to.x - hl * Math.cos(ang + 0.5)},${to.y - hl * Math.sin(ang + 0.5)}`, class: "arr", opacity: 0 });
    const dx = phone ? (from.x < to.x ? -24 : 24) : 0, dy = phone ? 0 : (from.y < to.y ? -18 : 18);
    tl.fromTo(pill, { opacity: 0, x: dx, y: dy, scale: 0.92 }, { opacity: 1, x: 0, y: 0, scale: 1, duration: 0.4, ease: "back.out(1.6)", immediateRender: false }, t0);
    tl.to(path, { attr: { "stroke-dashoffset": 0 }, duration: 0.32, ease: "power2.out" }, t0 + 0.18);
    tl.to(head, { opacity: 1, duration: 0.12 }, t0 + 0.44);
    tl.to([pill, path, head], { opacity: 0, duration: 0.25, ease: "power2.in" }, Math.max(t0 + 0.9, t1));
    gsap.set(pill, { opacity: 0 });
  }

  // ---------- проход по журналу ----------
  for (const e of ev) {
    if (e.kind === "focus" || e.kind === "point") { drawFocus(e); if (cursor && e.kind === "focus") cursorTo(e); }
    else if (e.kind === "tap" || e.kind === "click") ripple(e);
    else if (e.kind === "shutter") shutter(e);
    else if (e.kind === "scroll") scrollMark(e);
  }

  // ---------- плашка шага ----------
  const chip = $("#chip");
  const plate = $("#plate");
  plate.style.left = 120 + chip.offsetWidth + 24 + "px";
  tl.fromTo(chip, { opacity: 0, x: -20 }, { opacity: 1, x: 0, duration: 0.5, ease: "power3.out", immediateRender: false }, 0.1);
  let prevPl = null;
  S.steps.forEach((st, i) => {
    if (!st.plate) return;
    const el = document.createElement("div"); el.className = "pl";
    el.innerHTML = (st.n ? `<em>${st.n}</em>` : "") + st.plate;
    plate.appendChild(el);
    const t = Math.max(0.2, st.start + (i === 0 ? 0.15 : 0));
    if (prevPl) tl.to(prevPl, { opacity: 0, y: -22, duration: 0.3, ease: "power2.in" }, t - 0.05);
    tl.fromTo(el, { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out", immediateRender: false }, t + 0.2);
    prevPl = el;
  });

  // ---------- полоска глав ----------
  const prog = $("#prog");
  const C = S.chapter || { index: 0, total: 9, weights: null, from: 0, to: 1 };
  const W = C.weights || Array(C.total).fill(1);
  W.forEach((w, i) => { const s = document.createElement("i"); s.style.flex = w; s.innerHTML = "<b></b>"; if (i < C.index) s.className = "done"; prog.appendChild(s); });
  const seg = prog.children[C.index].firstChild;
  tl.fromTo(seg, { scaleX: C.from }, { scaleX: C.to, duration: S.duration, ease: "none", immediateRender: false }, 0);
  gsap.set(seg, { scaleX: C.from });

  // ---------- появление устройства ----------
  if (S.enter) tl.fromTo("#device", { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, ease: "power3.out", immediateRender: false }, 0);
  tl.set({}, {}, S.duration);
  window.__timelines = window.__timelines || {};
  window.__timelines["main"] = tl;
})();
