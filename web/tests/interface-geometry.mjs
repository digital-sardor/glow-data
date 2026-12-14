import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { authenticate, base, browserForTest, query } from "./local.mjs";
import { withLayoutCabinet } from "./helpers/n2-layout-fixture.mjs";

// Такой дефект не ловит проверка размеров ссылок. Сравниваем положение
// видимой подложки с самим пунктом и проверяем шрифт после загрузки.
const shots = process.env.INTERFACE_SHOTS;
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
if (shots) await mkdir(shots, { recursive: true });
await withLayoutCabinet(async (user, id, ids) => {
  query(`insert into glow.cabinet_prefs (cabinet_id,key,value) values ('${id}','cabinet-tier','pro')
    on conflict(cabinet_id,key) do update set value=excluded.value`);
  const browser = await browserForTest();
  try {
    const context = await browser.newContext({ baseURL: base.href, viewport: { width: 1720, height: 890 },
      deviceScaleFactor: 2, locale: "ru-RU", timezoneId: "Asia/Tashkent" });
    const page = await context.newPage();
    const fonts = new Set();
    page.on("response", r => { if (r.request().resourceType() === "font") fonts.add(r.url()); });
    page.on("pageerror", e => failures.push(e.name));
    await authenticate(page, user, false);
    const shot = async (name, target = page) => {
      if (shots) await target.screenshot({ path: shots + "/" + name + ".png", animations: "disabled" });
    };
    for (const [name, path, ready] of [
      ["day", "?day=" + ids.day, "#day-bookings"], ["list","/clients",".cl-root"],
      ["client","/clients/" + ids.client,".cl-card-meta a.cl-tag"], ["stock","/stock",".st-root"],
      ["finance","/finances",".kpi-block"], ["analytics","/analytics?p=12m","#panel-months .chart-stage"],
    ]) {
      await page.goto("/cabinet" + path);
      await page.locator(ready).first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(450);
      const data = await page.evaluate(() => {
        const el = document.querySelector(".nav-link[aria-current]");
        const list = el.closest(".nav-list");
        const before = getComputedStyle(list, "::before");
        const active = getComputedStyle(el);
        const pos = el.getBoundingClientRect();
        const offset = before.content === "none" ? 0 :
          new DOMMatrix(before.transform).m42 + list.getBoundingClientRect().top - pos.top;
        const mismatches = [...document.querySelectorAll("body *")].filter(x =>
          x.getClientRects().length && [...x.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())
          && !getComputedStyle(x).fontFamily.toLowerCase().includes("manrope"));
        return { offset, fill: active.backgroundColor, font: getComputedStyle(document.querySelector("h1")).fontFamily,
          other: [...new Set(mismatches.map(x => x.localName + "." + x.getAttribute("class")))].slice(0,6),
          tag: [...document.querySelectorAll(".cl-tag,.cl-status")].map(x => Number(getComputedStyle(x).fontWeight)) };
      });
      console.log(name, data.offset, data.font, data.other, Math.max(0,...data.tag));
      check(Math.abs(data.offset) < 0.5 && data.fill !== "rgba(0, 0, 0, 0)", name + ": selected row");
      check(!data.other.length, name + ": non-Manrope text");
      check(data.tag.every(weight => weight <= 520), name + ": tags");
      await shot(name);
      if (name === "analytics") {
        const seg = page.locator("#panel-months .an-seg");
        const chart = seg.getByRole("button", { name: "График" });
        const table = seg.getByRole("button", { name: "Таблица" });
        const initial = await seg.boundingBox();
        await shot("switch",seg);
        await shot("nav",page.locator(".nav-list"));
        await table.click();
        await page.locator("#panel-months table").first().waitFor();
        await shot("table");
        const selected = await seg.boundingBox();
        check(Math.abs(initial.width - selected.width) < 0.5 && Math.abs(initial.height - selected.height) < 0.5, "switch changed size on table");
        await chart.click();
        await page.locator(ready).first().waitFor();
        const final = await seg.boundingBox();
        check(Math.abs(initial.width - final.width) < 0.5 && Math.abs(initial.height - final.height) < 0.5, "unstable switch");
        for (const button of [chart,table]) {
          const delta = await button.evaluate(e => {
            const r = document.createRange(); r.selectNodeContents(e);
            const box = e.getBoundingClientRect(), text = r.getBoundingClientRect();
            return [(text.top+text.bottom-box.top-box.bottom)/2,(text.left+text.right-box.left-box.right)/2];
          });
          console.log("center",delta);
          check(delta.every(n => Math.abs(n) <= 1), "off-center switch");
        }
        await page.goto(`/cabinet/analytics?p=custom&from=${ids.from}&to=${ids.to}&cmp=prev`);
        await page.locator("#panel-months .chart-stage").first().waitFor();
        await page.waitForTimeout(420);
        await shot("comparison");
      }
    }
    check(fonts.size === 1, "expected a single font resource, got " + fonts.size);
    assert.deepEqual(failures, []);
    console.log("PASS Manrope, active item, badges and switch");
  } finally { await browser.close(); }
});
