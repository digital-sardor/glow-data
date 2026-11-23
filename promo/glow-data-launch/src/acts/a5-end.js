/* Акт V «Вечер и финал» (55,2–64,8). */
function actEnd(tl) {
  // --- такт 25: 8:40 → 19:10, старое «22:40» зачёркнуто ---
  const c3 = $("#clock3");
  odoBuild(c3, " 8:40");
  rise(tl, c3, 55.22, { y: 20, dur: 0.35 });
  odoSwap(tl, c3, "19:10", 55.4, 0.7, 0.06);
  rise(tl, "#old", 55.75, { y: 20, dur: 0.45 });
  const strike = $("#strike");
  gsap.set(strike, { scaleX: 0 });
  tl.to(strike, { scaleX: 1, duration: 0.42, ease: "power2.inOut" }, 56.2);
  tl.to(["#clock3", "#old"], { opacity: 0, y: -40, duration: 0.3, ease: "power2.in" }, 57.5);

  // --- такт 26: итог дня ---
  const num = $("#ph-p21");
  odoBuild(num, fmtSum(D.day.revenue), "count");
  tl.set(num, { opacity: 1 }, PH.p21.in);
  odoCount(tl, num, D.day.revenue, PH.p21.in, 0.9, "power3.out");
  rise(tl, ".ds-n small", 57.9, { y: 10 });
  rise(tl, ".ds-l", 57.85, { y: 16 });
  const p22 = $("#ph-p22");
  rise(tl, p22, PH.p22.in, { y: 14 });
  const amounts = [0];
  D.day.rows.forEach((r) => amounts.push(amounts[amounts.length - 1] + r.amount));
  const dl = areaChart($("#dayLine"), amounts, { color: "#2347A8", max: D.day.revenue * 1.05, width: isV ? 6 : 7, fillOpacity: 0.3, id: "day", tipR: 8 });
  drawChart(tl, dl, 57.75, 1.1);
  tl.to("#daysum", { opacity: 0, scale: 0.96, duration: 0.3 }, 59.7);

  // --- такты 27–28: финал ---
  const ll = $$("#endLogo span");
  ll.slice(5).forEach((l) => l.classList.add("d"));
  rise(tl, "#endLogo", 59.9, { y: 16, dur: 0.6 });
  const q = $("#ph-p23");
  splitWords(q);
  wordsIn(tl, q, PH.p23.in);
  tl.fromTo("#ph-p24", { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.55, ease: "back.out(1.7)", immediateRender: false }, PH.p24.in);
  if (D.hasContact) rise(tl, "#endContact", 61.5, { y: 12 }); else $("#endContact").remove();
  if (D.hasPrivacy) rise(tl, "#endPriv", 60.75, { y: 12 }); else $("#endPriv").remove();
}
