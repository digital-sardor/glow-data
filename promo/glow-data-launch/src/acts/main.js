/* Одна шкала «main»: свет, зерно, акты, фразы. */
(function () {
  const tl = gsap.timeline({ paused: true });

  // свет на фоне: дрейф и яркость по актам
  tl.to(".g1", { x: 140, y: 90, duration: 8, ease: "sine.inOut", yoyo: true, repeat: 7 }, 0);
  tl.to(".g2", { x: -120, y: -70, duration: 9, ease: "sine.inOut", yoyo: true, repeat: 6 }, 0);
  tl.to(".g3", { x: -90, y: 60, duration: 7, ease: "sine.inOut", yoyo: true, repeat: 8 }, 0);
  gsap.set(".g1", { opacity: 0.35 }); gsap.set(".g2", { opacity: 0.25 }); gsap.set(".g3", { opacity: 0 });
  const light = [
    [9.6, 0.95, 0.85, 0], [12.0, 0.6, 0.4, 0.95], [15.5, 0.75, 0.55, 0.35], [38.4, 1, 1, 0],
    [50.4, 0.45, 0.3, 1], [55.2, 0.85, 0.6, 0.55],
  ];
  for (const [t, a, b, c] of light) {
    tl.to(".g1", { opacity: a, duration: 0.8 }, t);
    tl.to(".g2", { opacity: b, duration: 0.8 }, t);
    tl.to(".g3", { opacity: c, duration: 0.8 }, t);
  }
  // зерно: четыре кадра по кругу
  tl.to("#grain", { x: -173, y: -97, duration: 4 / 30, ease: "steps(4)", repeat: Math.floor((T.total * 30) / 4) - 1 }, 0);

  actNight(tl);
  actName(tl);
  actDay(tl);
  actMoney(tl);
  actEnd(tl);
  for (const p of T.phrases) if (!p.custom) phrase(tl, p.id);

  window.__timelines = window.__timelines || {};
  window.__timelines["main"] = tl;
})();
