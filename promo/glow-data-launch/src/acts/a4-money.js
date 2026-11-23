/* Акт IV «Деньги» (38,4–48,0). Все суммы — полные, из src/data.json (вечер 19 ноября, «Финансы» за 1–19 ноября). */
function actMoney(tl) {
  const F = D.fin;
  // ---- замеры до любых трансформаций ----
  const heroNum = $("#cashHero .hero-num"), heroKl = $("#cashHero .kl"), heroSvg = $("#heroLine");

  // --- такт 17: точка рисует линию кассы, барабан до 30 550 000 ---
  const ho = $("#heroOdo");
  odoBuild(ho, fmtSum(F.cash), "count");
  const hc = areaChart(heroSvg, F.cashCum, { color: "#2347A8", max: F.cash * 1.04, width: isV ? 8 : 10, fillOpacity: 0.3, id: "hero", tipR: isV ? 10 : 12 });
  rise(tl, heroKl, 38.42, { y: 14, dur: 0.4 });
  gsap.set(heroNum, { opacity: 0 });
  tl.set(heroNum, { opacity: 1 }, 38.45);
  drawChart(tl, hc, 38.45, 1.25);
  odoCount(tl, ho, F.cash, 38.5, 1.2, "power2.inOut");
  tl.fromTo("#cashHero", { scale: 1 }, { scale: 1.025, transformOrigin: "50% 50%", duration: 2.3, ease: "none", immediateRender: false }, 38.4);

  // v6: без стены карточек — касса сразу уступает место сравнению
  tl.to("#cashHero", { opacity: 0, y: -30, scale: 0.97, duration: 0.3, ease: "power2.in" }, 40.45);

  // --- такты 19–20: ноябрь против октября, разница ---
  const svg = $("#cmpSvg");
  const mx = Math.max(F.cash, ...F.cashCumPrev) * 1.06;
  const oc = areaChart(svg, F.cashCumPrev, { color: "#A7ACB8", max: mx, width: isV ? 5 : 6, fillOpacity: 0, id: "oct", tipR: 6 });
  const nc = areaChart(svg, F.cashCum, { color: "#2347A8", max: mx, width: isV ? 8 : 10, fillOpacity: 0.22, id: "nov", tipR: isV ? 10 : 12 });
  rise(tl, svg, 40.6, { y: 30, dur: 0.4, ease: "power3.out" });
  drawChart(tl, oc, 40.6, 1.2, "power2.out");
  drawChart(tl, nc, 40.62, 1.35, "power2.out");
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
  rise(tl, ol, 41.65, { y: 10 });
  rise(tl, nl, 41.75, { y: 10 });
  // зелёная скобка разницы между концами линий
  const bx = nEnd[0] + (isV ? 34 : 50);
  const br = svgEl(svg, "path", { d: `M${bx - 14},${oEnd[1]} L${bx},${oEnd[1]} L${bx},${nEnd[1]} L${bx - 14},${nEnd[1]}`, class: "ln", stroke: "#1D6A50", "stroke-width": isV ? 6 : 7 });
  const blen = br.getTotalLength();
  gsap.set(br, { strokeDasharray: blen, strokeDashoffset: blen, opacity: 0 });
  tl.set(br, { opacity: 1 }, 42.55);
  tl.to(br, { strokeDashoffset: 0, duration: 0.5, ease: "power2.inOut" }, 42.55);
  tl.to(svg, { opacity: 0.25, y: isV ? 60 : 110, duration: 0.45, ease: "power2.inOut" }, 42.8);
  tl.to([nl, ol], { opacity: 0, duration: 0.2 }, 42.7);
  const dif = $("#diffOdo");
  dif.textContent = fmtSum(F.cashDiff); // итог сразу, без счёта: «+7 000 000» не должен «прыгать»
  tl.fromTo("#diff", { opacity: 0, scale: 0.86, transformOrigin: "0% 50%" }, { opacity: 1, scale: 1, duration: 0.6, ease: "expo.out", immediateRender: false }, 43);
  rise(tl, "#diff .chip", 43.55, { y: 12, scale: 0.85 });
  tl.to(["#diff", "#cmp"], { opacity: 0, y: -50, duration: 0.3, ease: "power2.in" }, 45.45);

  // --- такт 24: авансы и долги (без счёта: долг не «растёт» на глазах) ---
  const off = isV ? { y: 50 } : { x: 70 };
  tl.fromTo("#hAdv", { opacity: 0, ...(isV ? { y: -50 } : { x: 70 }) }, { opacity: 1, x: 0, y: 0, duration: 0.55, ease: "expo.out", immediateRender: false }, 45.65);
  tl.fromTo("#hDebt", { opacity: 0, ...(isV ? off : { x: -70 }) }, { opacity: 1, x: 0, y: 0, duration: 0.55, ease: "expo.out", immediateRender: false }, 45.72);
  $$("#split .hl").forEach((h, i) => rise(tl, h, 46 + i * 0.06, { y: 10, dur: 0.4 }));
  tl.to("#split", { opacity: 0, duration: 0.2 }, 47.85);
}
