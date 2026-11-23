/* Акт III «День» (12,0–38,4): утро, приём Дилнозы, «до и после» Ферузы, «Кому написать». */
function actDay(tl) {
  const rr = rectOf($("#row-hero")); // замер строки 11:30 до поворота телефона
  // --- такт 6: телефон в повороте, часы 23:04 → 8:40, «Утро.» ---
  const phone = $("#dphone");
  gsap.set(phone, { transformPerspective: 2400, rotationY: -16, rotationX: 8, y: FH, opacity: 1 });
  tl.to(phone, { y: 0, duration: 0.85, ease: "power3.out" }, 12.45); // телефон въезжает после подписи имени, не поверх неё
  tl.to(phone, { rotationY: -6, rotationX: 3, duration: 2.0, ease: "sine.inOut" }, 12.4);
  const c2 = $("#clock2");
  odoBuild(c2, "23:04");
  rise(tl, c2, 12.05, { y: 30, dur: 0.45 });
  odoSwap(tl, c2, " 8:40", 12.35, 0.7, 0.06);
  fadeOut(tl, c2, 14.35, 0.3);
  const p6 = $("#ph-p06");
  splitWords(p6);
  wordsIn(tl, p6, PH.p06.in);
  fadeOut(tl, p6, PH.p06.out, 0.3);

  // --- такт 7: наезд в строку 11:30, строка становится листом ---
  const row = $("#row-hero");
  const sheetR = isV ? { x: 50, y: 400, w: 980, h: 930 } : { x: 780, y: 80, w: 1020, h: 920 };
  const S = sheetR.w / rr.w;
  const rowH = rr.h * S;
  // строка встаёт на место шапки листа: лист раскрывается из неё вниз
  const cx = sheetR.x + sheetR.w / 2, cy = sheetR.y + rowH / 2;
  gsap.set("#dphone-cam", { transformOrigin: "0 0" });
  tl.to(phone, { rotationY: 0, rotationX: 0, duration: 0.6, ease: "power2.inOut" }, 14.4);
  tl.to(row, { backgroundColor: "#EEF2FC", borderColor: "#2347A8", duration: 0.25 }, 14.55);
  tl.to("#dphone-cam", { scale: S, x: cx - S * rr.cx, y: cy - S * rr.cy, duration: 0.95, ease: "power3.inOut" }, 14.6);
  // рамка телефона гаснет на наезде: иначе она растёт чёрными полосами по краям кадра
  tl.to(phone, { backgroundColor: "rgba(11,11,12,0)", boxShadow: "0 0 0 rgba(18,24,38,0)", duration: 0.3, ease: "power1.in" }, 14.62);
  if (window.HOWTO) {
    // «Как пользоваться»: видно касание строки 11:30
    const tap = $("#tap");
    gsap.set(tap, { left: rr.x + rr.w * 0.78 - 45, top: rr.cy - 45, opacity: 0, scale: 0.4 });
    tl.to(tap, { opacity: 0.9, scale: 0.8, duration: 0.12, ease: "power2.out" }, 14.4);
    tl.to(tap, { opacity: 0, scale: 1.5, duration: 0.35, ease: "power2.out" }, 14.55);
  }
  tl.to(row, { scale: 0.97, duration: 0.08, yoyo: true, repeat: 1 }, 15.3);
  tl.to("#dphone-cam", { opacity: 0, duration: 0.12 }, 15.46);
  gsap.set("#morph", { opacity: 0 });

  // --- лист приёма: камера едет по разделам ---
  const sheet = $("#sheet");
  gsap.set(sheet, { opacity: 0 });
  tl.set(sheet, { opacity: 1, clipPath: `inset(0px 0px ${(sheetR.h - rowH).toFixed(1)}px 0px round 24px)` }, 15.46);
  tl.to(sheet, { clipPath: "inset(0px 0px 0px 0px round 40px)", duration: 0.55, ease: "power3.inOut" }, 15.5);
  const SEC = isV ? 740 : 730;
  const track = $("#track");
  // смена раздела: старый уходит вверх и гаснет, новый встаёт на его место (без прокрутки с обрезанными краями)
  const secs = $$("#track .sec");
  [[19.15, 1], [21.55, 2], [23.95, 3]].forEach(([t, k]) => {
    tl.to(secs[k - 1], { opacity: 0, y: -50, duration: 0.28, ease: "power2.in" }, t);
    tl.set(track, { y: -SEC * k }, t + 0.28);
    tl.fromTo(secs[k], { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out", immediateRender: false }, t + 0.28);
  });

  // такт 8: фото, затвор ×2
  rise(tl, "#sec-photo .sec-t", 16.0, { y: 16 });
  [["#slot1", 17.4], ["#slot2", 18.0]].forEach(([s, t]) => {
    const img = $(s + " img"), sh = $(s + " .shut"), tg = $(s + " .tag");
    tl.set(sh, { opacity: 1 }, t).set(img, { opacity: 1 }, t);
    tl.to(sh, { opacity: 0, duration: 0.3, ease: "power2.out" }, t + 0.07);
    tl.fromTo(img, { scale: 1.08 }, { scale: 1, duration: 0.6, ease: "expo.out", immediateRender: false }, t);
    rise(tl, tg, t + 0.15, { y: 10 });
  });
  rise(tl, "#strip", 18.45, { y: 14 });
  tl.fromTo(["#th1", "#th2"], { scale: 0 }, { scale: 1, duration: 0.4, ease: "back.out(2)", stagger: 0.1, immediateRender: false }, 18.55);

  // такт 9: склад 5 → 4
  const po = $("#prepOdo");
  odoBuild(po, String(D.hero.leftBefore));
  odoSwap(tl, po, String(D.hero.leftAfter), 19.6, 0.6);
  rise(tl, ".prep-w", 20.1, { y: 12 });

  // такт 10: оплата из аванса
  rise(tl, "#sec-pay .chip", 21.7, { y: 12 });
  rise(tl, ".pay-sum", 21.78, { y: 24 });
  const ao = $("#advOdo");
  odoBuild(ao, fmtSum(D.hero.advBefore));
  odoSwap(tl, ao, fmtSum(D.hero.advAfter), 22.05, 0.6);
  rise(tl, "#paFrom", 22.75, { y: 10 });

  // такт 11: «Завершить приём»
  const btn = $("#btn"), done = $("#done"), finger = $("#finger");
  const secW = sheetR.w;
  gsap.set(finger, { x: secW / 2 + 260, y: 290 - 50 });
  tl.fromTo(finger, { opacity: 0, y: 290 - 50 + 120 }, { opacity: 1, y: 290 - 50, duration: 0.35, ease: "power3.out", immediateRender: false }, 24.2);
  tl.to(finger, { scale: 0.82, duration: 0.08 }, 24.58);
  tl.to(btn, { scale: 0.965, backgroundColor: "#1B3886", duration: 0.08 }, 24.58);
  tl.to(btn, { opacity: 0, scale: 1.03, duration: 0.22, ease: "power2.in" }, 24.72);
  tl.to(finger, { opacity: 0, duration: 0.2 }, 24.75);
  finger.style.visibility = "hidden"; // кольцо касания закрывало текст кнопки: нажатие видно по самой кнопке
  gsap.set(done, { opacity: 0 });
  tl.set(done, { opacity: 1 }, 24.78);
  tl.fromTo(".done-ic", { scale: 0 }, { scale: 1, duration: 0.5, ease: "back.out(1.8)", immediateRender: false }, 24.78);
  const tick = $("#tickp"), tlen = 50;
  gsap.set(tick, { strokeDasharray: tlen, strokeDashoffset: tlen });
  tl.to(tick, { strokeDashoffset: 0, duration: 0.35, ease: "power2.out" }, 24.9);
  rise(tl, ".done-t", 25.0, { y: 20 });
  rise(tl, ".done-s", 25.2, { y: 14 });
  tl.to(sheet, { opacity: 0, duration: 0.2 }, 26.3);

  // --- такт 12: чат «Ничего не изменилось…» ---
  rise(tl, "#chat", 26.4, { y: 0, dur: 0.25, ease: "power2.out" });
  const typing = $("#typing");
  tl.set(typing, { opacity: 1 }, 26.42);
  tl.fromTo($$("#typing i"), { y: 0 }, { y: -8, duration: 0.12, yoyo: true, repeat: 1, stagger: 0.06, ease: "sine.inOut", immediateRender: false }, 26.45);
  tl.set(typing, { opacity: 0 }, 26.74);
  const msg = $("#ph-p11");
  tl.fromTo(msg, { opacity: 0, scale: 0.92, transformOrigin: "0% 100%" }, { opacity: 1, scale: 1, duration: 0.45, ease: "back.out(1.6)", immediateRender: false }, PH.p11.in);
  tl.fromTo("#bub-photo", { opacity: 0, scale: 0.85, transformOrigin: "100% 100%" }, { opacity: 1, scale: 1, duration: 0.45, ease: "back.out(1.6)", immediateRender: false }, 27.7);

  // --- такты 13–14: фото растёт в шторку «до и после» ---
  const ba = $("#ba"), baR = rectOf(ba), bub = rectOf($("#bub-photo"));
  gsap.set(ba, { transformOrigin: "0 0", opacity: 0 });
  tl.fromTo(ba, { opacity: 1, x: bub.x - baR.x, y: bub.y - baR.y, scale: bub.h / baR.h }, { x: 0, y: 0, scale: 1, duration: 0.6, ease: "power3.inOut", immediateRender: false }, 28.8);
  tl.set("#bub-photo", { opacity: 0 }, 28.8);
  tl.to("#chat", { opacity: 0, duration: 0.3 }, 28.85);
  const handle = $("#baHandle"), before = $("#baBefore");
  const W = baR.w;
  const hp = { p: 0 };
  const setH = () => { handle.style.transform = `translateX(${(W * hp.p).toFixed(1)}px)`; before.style.clipPath = `inset(0 ${(100 - hp.p * 100).toFixed(2)}% 0 0)`; };
  setH();
  [[0, 0.55, 29.25, 0.9], [0.55, 0.82, 31.4, 0.7], [0.82, 0.28, 32.25, 0.7], [0.28, 0.5, 33.0, 0.4]].forEach(([a, b, t, d]) =>
    tl.fromTo(hp, { p: a }, { p: b, duration: d, ease: "power2.inOut", onUpdate: setH, immediateRender: false }, t));
  $$(".ba .tag").forEach((tg, i) => rise(tl, tg, 29.3 + i * 0.1, { y: -10 }));
  const focus = isV ? "50% 44%" : "50% 44%";
  tl.fromTo(["#zA", "#zB"], { scale: 1 }, { scale: 1.35, transformOrigin: focus, duration: 0.9, ease: "power2.inOut", immediateRender: false }, 31.2);
  tl.to(ba, { clipPath: "inset(0% 0% 100% 0% round 34px)", duration: 0.3, ease: "power2.in" }, 33.3);

  // --- такты 15–16: «Кому написать» ---
  rise(tl, "#remind", 33.6, { y: 40, dur: 0.5, ease: "power3.out" });
  const cnt = $("#rmCnt");
  odoBuild(cnt, String(D.remind.length));
  const rows = $$("#remind .rm-g, #remind .rm-r");
  rows.forEach((r, i) => rise(tl, r, 33.68 + i * 0.04, { y: 16, dur: 0.45 }));
  const first = $("#rmFirst"), box = $("#rmFirst .rm-c"), path = $("#rmFirst .rm-c path");
  tl.to(box, { backgroundColor: "#1D6A50", borderColor: "#1D6A50", duration: 0.15 }, 36.45);
  tl.to(path, { stroke: "#ffffff", duration: 0.1 }, 36.45);
  tl.fromTo(box, { scale: 1 }, { scale: 1.12, duration: 0.12, yoyo: true, repeat: 1, immediateRender: false }, 36.45);
  tl.to(first, { opacity: 0, duration: 0.25 }, 36.7);
  const after = rows.slice(rows.indexOf(first) + 1);
  const rowStep = rectOf(first).h;
  tl.to(after, { y: -rowStep, duration: 0.35, ease: "power3.inOut" }, 36.78);
  odoSwap(tl, cnt, String(D.remind.length - 1), 36.9, 0.45);

  // галочка становится точкой и улетает к линии денег
  const dot = $("#rdot"), br = rectOf(box), hl = rectOf($("#heroLine"));
  const sx = hl.x, sy = hl.y + hl.h;
  if (window.HOWTO) gsap.set(dot, { display: "none" });
  tl.set(dot, { x: br.cx - 15, y: br.cy - 15, opacity: 0, scale: 0.4 }, 37.0);
  tl.to(dot, { opacity: 1, scale: 1, duration: 0.25 }, 37.05);
  tl.to(dot, { x: sx - 15, duration: 1.05, ease: "power2.inOut" }, 37.3);
  tl.to(dot, { y: sy - 15, duration: 1.05, ease: "back.in(1.4)" }, 37.3);
  tl.to(dot, { opacity: 0, duration: 0.1 }, 38.4);
  if (window.HOWTO) tl.to("#remind", { y: 60, opacity: 0, duration: 0.3, ease: "power2.in" }, 38.05); // «Как пользоваться»: без пустого кадра перед деньгами
  else tl.to("#remind", { y: 140, opacity: 0, duration: 0.55, ease: "power2.in" }, 37.45);
}
