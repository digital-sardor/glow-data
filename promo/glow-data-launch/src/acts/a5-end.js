/* Акт V «Вечер и финал» (50,4–60,0). */
function actEnd(tl) {
  // --- такт 25: 8:40 → 19:10, старое «22:40» зачёркнуто ---
  const c3 = $("#clock3");
  odoBuild(c3, " 8:40");
  rise(tl, c3, 50.42, { y: 20, dur: 0.35 });
  odoSwap(tl, c3, "19:10", 50.6, 0.7, 0.06);
  rise(tl, "#old", 50.95, { y: 20, dur: 0.45 });
  const strike = $("#strike");
  gsap.set(strike, { scaleX: 0 });
  tl.to(strike, { scaleX: 1, duration: 0.42, ease: "power2.inOut" }, 51.4);
  tl.to(["#clock3", "#old"], { opacity: 0, y: -40, duration: 0.3, ease: "power2.in" }, 52.7);

  // --- такт 26: итог дня ---
  const num = $("#ph-p21");
  odoBuild(num, fmtSum(D.day.revenue), "count");
  tl.set(num, { opacity: 1 }, PH.p21.in);
  odoCount(tl, num, D.day.revenue, PH.p21.in, 0.9, "power3.out");
  rise(tl, ".ds-n small", 53.1, { y: 10 });
  rise(tl, ".ds-l", 53.05, { y: 16 });
  const p22 = $("#ph-p22");
  rise(tl, p22, PH.p22.in, { y: 14 });
  const amounts = [0];
  D.day.rows.forEach((r) => amounts.push(amounts[amounts.length - 1] + r.amount));
  const dl = areaChart($("#dayLine"), amounts, { color: "#2347A8", max: D.day.revenue * 1.05, width: isV ? 6 : 7, fillOpacity: 0.3, id: "day", tipR: 8 });
  drawChart(tl, dl, 52.95, 1.1);
  tl.to("#daysum", { opacity: 0, scale: 0.96, duration: 0.3 }, 54.9);

  // --- такты 27–28: финал ---
  const ll = $$("#endLogo span");
  ll.slice(5).forEach((l) => l.classList.add("d"));
  rise(tl, "#endLogo", 55.1, { y: 16, dur: 0.6 });
  tl.fromTo("#end", { scale: 1 }, { scale: 1.03, transformOrigin: "50% 45%", duration: 4.8, ease: "none", immediateRender: false }, 55.2);
  const q = $("#ph-p23");
  splitWords(q);
  wordsIn(tl, q, PH.p23.in);
  tl.fromTo("#ph-p24", { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.55, ease: "back.out(1.7)", immediateRender: false }, PH.p24.in);
  tl.to("#ph-p24", { scale: 1.045, duration: 0.45, ease: "sine.inOut", yoyo: true, repeat: 1 }, 57.6);
  if (D.hasContact) rise(tl, "#endContact", 56.7, { y: 12 }); else $("#endContact").remove();
  if (D.hasPrivacy) rise(tl, "#endPriv", 55.95, { y: 12 }); else $("#endPriv").remove();
}
