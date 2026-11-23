/* Акт I «Ночь» (0–9,6) и акт II «Имя» (9,6–12,4). */
function actNight(tl) {
  // --- такт 1: точка печатает «22:40» ---
  const clock = $("#clock");
  odoBuild(clock, "22:40");
  // «22:40» стоит с первого кадра (это обложка в ленте), двоеточие мигает, камера медленно наезжает
  const colon = clock.querySelector(".colon");
  [0.12].forEach((t) => tl.set(colon, { opacity: 0.15 }, t).set(colon, { opacity: 1 }, t + 0.3));
  tl.fromTo(clock, { scale: 0.99 }, { scale: 1.02, duration: 0.3, ease: "power1.inOut", immediateRender: false }, 0);

  // часы уезжают в угол и остаются свидетелем
  const cr = rectOf(clock.querySelector(".col").parentElement);
  const inner = { w: rectOf(clock.firstElementChild).w }; // замер через rectOf: сцена ещё скрыта
  const s = (isV ? 64 : 54) / (isV ? 290 : 500);
  const tx = isV ? 60 + (inner.w * s) / 2 : 96 + (inner.w * s) / 2, ty = isV ? 190 : 80;
  const cy = cr.y + cr.h / 2;
  tl.to(clock, { x: tx - FW / 2, y: ty - cy, scale: s, duration: 0.5, ease: "power3.inOut" }, 0.15);
  odoSwap(tl, clock, "22:46", 3.3, 0.28);
  tl.to(clock, { color: "#6B7080", duration: 0.25 }, 4.8);
  odoSwap(tl, clock, "22:52", 5.4, 0.28);
  odoSwap(tl, clock, "23:04", 8.0, 0.28);
  tl.to(clock, { opacity: 0, duration: 0.4 }, 8.9);

  // --- такт 2: лавина ---
  const objs = $$("#pile .obj");
  const rot = { "o-note": -7, "o-gal": 5, "o-v1": -3, "o-v2": 4, "o-v3": 2, "o-s1": 7, "o-s2": -5, "o-s3": 9, "o-calc": -4 };
  objs.forEach((o, i) => {
    if (o.id === "o-s1") {
      gsap.set(o, { x: isV ? 160 : 300, rotation: 14, opacity: 1 });
      tl.to(o, { x: 0, rotation: rot[o.id], duration: 0.75, ease: "power2.out" }, 0.1);
      return;
    }
    const r = rectOf(o);
    const dx = r.cx - FW * (isV ? 0.5 : 0.62), dy = r.cy - FH * 0.5;
    const k = 900 / Math.hypot(dx, dy || 1);
    gsap.set(o, { rotation: rot[o.id] || 0 });
    tl.fromTo(o, { x: dx * k, y: dy * k, rotation: (rot[o.id] || 0) * 3, opacity: 1 },
      { x: 0, y: 0, rotation: rot[o.id] || 0, duration: 0.8, ease: "back.out(1.25)", immediateRender: false }, 0.6 + i * 0.06);
    gsap.set(o, { opacity: 0 });
    tl.set(o, { opacity: 1 }, 0.6 + i * 0.06);
  });
  tl.to("#pile", { y: -26, scale: 1.03, duration: 4.2, ease: "none" }, 0.6);

  // --- такт 3: щелчок — темнота, ночная галерея ---
  tl.to("#night", { opacity: 1, duration: 0.18, ease: "power1.in" }, 4.8);
  tl.set("#dark", { opacity: 1 }, 4.85);
  rise(tl, "#cone", 4.9, { y: 0, dur: 0.8, ease: "power2.out" });
  tl.fromTo("#nphone", { y: 120, opacity: 0, rotation: -8 }, { y: 0, opacity: 1, rotation: -4, duration: 0.7, ease: "power3.out", immediateRender: false }, 4.9);
  gsap.set("#nphone", { opacity: 0, rotation: -4 });
  tl.fromTo("#nscroll", { y: 0 }, { y: isV ? -2900 : -2300, duration: 1.45, ease: "power2.in", immediateRender: false }, 4.95);
  tl.to("#nscroll", { y: isV ? -2960 : -2350, duration: 0.18, ease: "power2.out" }, 6.4);
  tl.to("#nphone", { rotation: -2, duration: 0.18, ease: "power2.out" }, 6.4);

  // --- такт 4: калькулятор, долги в голове ---
  tl.to(["#nphone", "#cone"], { x: isV ? -900 : -1650, duration: 0.8, ease: "power3.inOut" }, 7.15);
  tl.fromTo("#dcalc", { x: 900, opacity: 1, rotation: 4 }, { x: 0, rotation: -2, duration: 0.8, ease: "power3.inOut", immediateRender: false }, 7.15);
  tl.set("#dcalc", { opacity: 1 }, 7.15);
  $$(".dstick").forEach((d, i) => {
    gsap.set(d, { rotation: [-5, 4, -8][i] });
    rise(tl, d, 7.45 + i * 0.15, { y: 24, dur: 0.6 });
  });
  const lcd = $("#dlcd-t");
  swapText(tl, lcd, [["950\u00A0000", 7.6], ["500\u00A0000", 7.95], ["350\u00A0000", 8.3], ["?", 8.6]]);
  tl.fromTo("#vping", { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.4, ease: "back.out(2)", immediateRender: false }, 8.05);

  // свет экрана калькулятора сжимается в точку
  const core = $("#core");
  const lr = rectOf($("#dlcd"));
  const lcx = lr.cx + 0, lcy = lr.cy;
  tl.set(core, { x: lcx - 15, y: lcy - 15, scale: 8, opacity: 0 }, 8.7);
  tl.to(core, { opacity: 1, scale: 1, duration: 0.35, ease: "power3.in" }, 8.7);
  tl.to(["#dcalc", ".dstick", "#vping"], { opacity: 0, duration: 0.4, ease: "power2.in" }, 8.8);
  tl.to(core, { x: FW / 2 - 15, y: FH / 2 - 15, duration: 0.45, ease: "power2.inOut" }, 9.0);
  tl.to(core, { scale: 1.8, duration: 0.08, yoyo: true, repeat: 1 }, 9.05);
  tl.to(core, { scale: 1.9, duration: 0.08, yoyo: true, repeat: 1 }, 9.3);
  tl.to(core, { scale: 7, duration: 0.14, ease: "power3.in" }, 9.46);

  // --- вспышка 9,6: белое не дольше 4 кадров ---
  tl.set("#flash", { opacity: 1 }, 9.6);
  tl.to("#flash", { opacity: 0, duration: 0.22, ease: "power2.out" }, 9.66);
}

function actName(tl) {
  const letters = $$("#logo span");
  letters.slice(5).forEach((l) => l.classList.add("d"));
  const mid = (letters.length - 1) / 2;
  letters.forEach((l, i) => {
    gsap.set(l, { opacity: 0 });
    tl.fromTo(l, { opacity: 0, x: (mid - i) * 30, scale: 0.7 }, { opacity: 1, x: 0, scale: 1, duration: 0.7, ease: "expo.out", immediateRender: false }, 9.62 + Math.abs(i - mid) * 0.03);
  });
  tl.fromTo("#logo", { scale: 1 }, { scale: 1.1, duration: 2.0, ease: "power1.out", immediateRender: false }, 9.6);
  tl.fromTo("#logo", { filter: "drop-shadow(0px 0px 0px rgba(35,71,168,0))" }, { filter: "drop-shadow(0px 0px 46px rgba(35,71,168,0.38))", duration: 1.4, ease: "sine.inOut", immediateRender: false }, 9.9);
  const p = PH.p05, tag = $("#ph-p05");
  splitWords(tag);
  wordsIn(tl, tag, p.in);
  tl.to("#logo", { y: isV ? -380 : -250, scale: 0.55, opacity: 0, duration: 0.6, ease: "power3.in" }, 11.6);
  tl.to(tag, { y: isV ? -380 : -250, opacity: 0, duration: 0.55, ease: "power3.in" }, p.out - 0.55);
}
