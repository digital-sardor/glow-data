/* Акт IV «Деньги» (38,4–50,4). Все суммы — полные, из src/data.json (вечер 19 ноября, «Финансы» за 1–19 ноября). */
function actMoney(tl) {
  const F = D.fin;
  // ---- замеры до любых трансформаций ----
  const heroNum = $("#cashHero .hero-num"), heroKl = $("#cashHero .kl"), heroSvg = $("#heroLine");
  const main = $("#k-cash");
  const hR = rectOf(heroNum), hK = rectOf(heroKl), hL = rectOf(heroSvg);
  const cR = rectOf(main.querySelector(".kn")), cK = rectOf(main.querySelector(".kl")), cL = rectOf(main.querySelector(".spark"));

  // --- такт 17: точка рисует линию кассы, барабан до 30 550 000 ---
  const ho = $("#heroOdo");
  odoBuild(ho, fmtSum(F.cash), "count");
  const hc = areaChart(heroSvg, F.cashCum, { color: "#2347A8", max: F.cash * 1.04, width: isV ? 8 : 10, fillOpacity: 0.3, id: "hero", tipR: isV ? 10 : 12 });
  rise(tl, heroKl, 38.42, { y: 14, dur: 0.4 });
  gsap.set(heroNum, { opacity: 0 });
  tl.set(heroNum, { opacity: 1 }, 38.45);
  drawChart(tl, hc, 38.45, 1.7);
  odoCount(tl, ho, F.cash, 38.5, 1.65, "power2.inOut");
  tl.fromTo("#cashHero", { scale: 1 }, { scale: 1.025, transformOrigin: "50% 50%", duration: 2.3, ease: "none", immediateRender: false }, 38.4);

  // --- такт 18: отъезд — сумма и линия садятся в карточку «Касса», рядом остальные карточки ---
  const T0 = 40.8, TD = 0.7;
  gsap.set([heroNum, heroKl, heroSvg], { transformOrigin: "0 0" });
  tl.to(heroNum, { x: cR.x - hR.x, y: cR.y - hR.y, scale: cR.h / hR.h, duration: TD, ease: "power3.inOut" }, T0);
  tl.to(heroKl, { x: cK.x - hK.x, y: cK.y - hK.y, scale: cK.h / hK.h, duration: TD, ease: "power3.inOut" }, T0);
  tl.to(heroSvg, { x: cL.x - hL.x, y: cL.y - hL.y, scaleX: cL.w / hL.w, scaleY: cL.h / hL.h, duration: TD, ease: "power3.inOut" }, T0);
  tl.to("#cashHero", { scale: 1, duration: TD, ease: "power3.inOut" }, T0);
  tl.to(main, { opacity: 1, duration: 0.35 }, T0 + 0.15);
  const mainInner = [main.querySelector(".kl"), main.querySelector(".kn"), main.querySelector(".spark")];
  gsap.set(mainInner, { opacity: 0 });
  tl.set(mainInner, { opacity: 1 }, T0 + TD);
  tl.set([heroNum, heroKl, heroSvg], { opacity: 0 }, T0 + TD);
  rise(tl, main.querySelector(".ks"), T0 + 0.55, { y: 10 });
  rise(tl, main.querySelector(".chip"), T0 + 0.65, { y: 10, scale: 0.8 });
  const series = { "k-cash": [F.cashCum, "#2347A8"], "k-rev": [F.revCum, "#438D99"], "k-mar": [F.marginCum, "#1D6A50"] };
  $$("#wall .kcard").forEach((card, i) => {
    const odo = card.querySelector(".odo");
    const to = Number(odo.dataset.to);
    const svg = card.querySelector(".spark");
    if (card.id === "k-cash") {
      odoBuild(odo, fmtSum(to));
      const c = areaChart(svg, series[card.id][0], { color: series[card.id][1], max: to * 1.04, width: 6, id: card.id, tipR: 7 });
      drawChart(tl, c, T0 + TD, 0.01);
      return;
    }
    const t = T0 + 0.3 + i * 0.08;
    rise(tl, card, t, { y: 50, dur: 0.6 });
    odoBuild(odo, fmtSum(to), "count");
    odoCount(tl, odo, to, t + 0.1, 0.85, "power2.out");
    if (series[card.id]) {
      const c = areaChart(svg, series[card.id][0], { color: series[card.id][1], max: to * 1.06, width: isV ? 4 : 5, id: card.id, tipR: 5 });
      drawChart(tl, c, t + 0.15, 1.1);
    } else svg.remove();
    const chip = card.querySelector(".chip");
    if (chip) rise(tl, chip, t + 0.9, { y: 8 });
  });
  // такт 19: ныряем в линию кассы
  const sp = rectOf(main.querySelector(".spark"));
  gsap.set("#wall", { transformOrigin: `${sp.cx}px ${sp.cy}px` });
  tl.to("#wall", { scale: 0.94, y: -30, opacity: 0, duration: 0.35, ease: "power2.in" }, 42.85);
  tl.to("#cashHero", { opacity: 0, duration: 0.2 }, 42.85);

  // --- такты 19–20: ноябрь против октября, разница ---
  const svg = $("#cmpSvg");
  const mx = Math.max(F.cash, ...F.cashCumPrev) * 1.06;
  const oc = areaChart(svg, F.cashCumPrev, { color: "#A7ACB8", max: mx, width: isV ? 5 : 6, fillOpacity: 0, id: "oct", tipR: 6 });
  const nc = areaChart(svg, F.cashCum, { color: "#2347A8", max: mx, width: isV ? 8 : 10, fillOpacity: 0.22, id: "nov", tipR: isV ? 10 : 12 });
  rise(tl, svg, 43.0, { y: 30, dur: 0.4, ease: "power3.out" });
  drawChart(tl, oc, 43.0, 1.2, "power2.out");
  drawChart(tl, nc, 43.02, 1.35, "power2.out");
  const sr = rectOf(svg);
  const nEnd = nc.pts[nc.pts.length - 1], oEnd = oc.pts[oc.pts.length - 1];
  const nl = $("#cmpNov"), ol = $("#cmpOct");
  if (isV) {
    // в вертикали справа места нет: подпись ноября над концом линии, октября — под концом
    nl.style.right = `${FW - (sr.x + nEnd[0]) - 10}px`; nl.style.top = `${sr.y + nEnd[1] - 120}px`;
    ol.style.right = `${FW - (sr.x + oEnd[0]) - 10}px`; ol.style.top = `${sr.y + sr.h + 24}px`; // под графиком, как легенда: на линиях ей нет места
    nl.style.textAlign = ol.style.textAlign = "right";
  } else {
    nl.style.left = `${sr.x + nEnd[0] + 44}px`; nl.style.top = `${sr.y + nEnd[1] - 46}px`;
    ol.style.left = `${sr.x + oEnd[0] + 44}px`; ol.style.top = `${sr.y + oEnd[1] - 30}px`;
  }
  rise(tl, ol, 44.05, { y: 10 });
  rise(tl, nl, 44.15, { y: 10 });
  // зелёная скобка разницы между концами линий
  const bx = nEnd[0] + (isV ? 34 : 50);
  const br = svgEl(svg, "path", { d: `M${bx - 14},${oEnd[1]} L${bx},${oEnd[1]} L${bx},${nEnd[1]} L${bx - 14},${nEnd[1]}`, class: "ln", stroke: "#1D6A50", "stroke-width": isV ? 6 : 7 });
  const blen = br.getTotalLength();
  gsap.set(br, { strokeDasharray: blen, strokeDashoffset: blen, opacity: 0 });
  tl.set(br, { opacity: 1 }, 44.95);
  tl.to(br, { strokeDashoffset: 0, duration: 0.5, ease: "power2.inOut" }, 44.95);
  tl.to(svg, { opacity: 0.25, y: isV ? 60 : 110, duration: 0.45, ease: "power2.inOut" }, 45.2);
  tl.to([nl, ol], { opacity: 0, duration: 0.2 }, 45.1);
  const dif = $("#diffOdo");
  dif.textContent = fmtSum(F.cashDiff); // итог сразу, без счёта: «+7 000 000» не должен «прыгать»
  tl.fromTo("#diff", { opacity: 0, scale: 0.86, transformOrigin: "0% 50%" }, { opacity: 1, scale: 1, duration: 0.6, ease: "expo.out", immediateRender: false }, 45.4);
  rise(tl, "#diff .chip", 45.95, { y: 12, scale: 0.85 });
  tl.to(["#diff", "#cmp"], { opacity: 0, y: -50, duration: 0.3, ease: "power2.in" }, 47.85);

  // --- такт 24: авансы и долги (без счёта: долг не «растёт» на глазах) ---
  const off = isV ? { y: 50 } : { x: 70 };
  tl.fromTo("#hAdv", { opacity: 0, ...(isV ? { y: -50 } : { x: 70 }) }, { opacity: 1, x: 0, y: 0, duration: 0.55, ease: "expo.out", immediateRender: false }, 48.05);
  tl.fromTo("#hDebt", { opacity: 0, ...(isV ? off : { x: -70 }) }, { opacity: 1, x: 0, y: 0, duration: 0.55, ease: "expo.out", immediateRender: false }, 48.12);
  $$("#split .hl").forEach((h, i) => rise(tl, h, 48.4 + i * 0.06, { y: 10, dur: 0.4 }));
  tl.to("#split", { opacity: 0, duration: 0.2 }, 50.25);
}
