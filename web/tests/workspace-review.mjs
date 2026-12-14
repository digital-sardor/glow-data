import assert from "node:assert/strict";
import { authenticate, base, browserForTest, query } from "./local.mjs";
import { withLayoutCabinet } from "./helpers/n2-layout-fixture.mjs";
import { cabinetLabels } from "../features/admin/model.ts";

const namesakes = ["first", "second"].map((key, i) => ({
  cabinet_id: key, email: key + "@example.test", owner_name: "Учебный специалист",
  cabinet_title: i ? "учебный  кабинет " : "Учебный кабинет",
}));
const labels = cabinetLabels(namesakes);
assert.equal(new Set(namesakes.map(labels.detail)).size, 2);
assert.equal(new Set(namesakes.map(labels.label)).size, 2);
console.log("PASS Панель отличает два одноимённых кабинета с одним именем владельца");

await withLayoutCabinet(async (user, id, ids) => {
  query(`insert into glow.cabinet_prefs (cabinet_id,key,value) values ('${id}','cabinet-tier','pro')
    on conflict(cabinet_id,key) do update set value=excluded.value`);
  const browser = await browserForTest();
  try {
    const ctx=await browser.newContext({baseURL:base.href,viewport:{width:360,height:800},hasTouch:true,isMobile:true,
      locale:"ru-RU",timezoneId:"Asia/Tashkent",reducedMotion:"reduce"});
    const p=await ctx.newPage();
    p.setDefaultTimeout(12000);
    const errors=[];
    p.on("pageerror",e=>errors.push(e.name));
    await authenticate(p,user,false);

    await p.goto("/cabinet?view=month&day="+ids.day);
    const days=p.locator(".schedule-month .ml-link");
    await days.first().waitFor();
    const cells=await days.evaluateAll(links=>links.map(link=>({
      day:new URL(link.href).searchParams.get("day"),
      bookings:Number(link.querySelector(".ml-count")?.textContent??0),
      w:link.getBoundingClientRect().width,
      name:link.getAttribute("aria-label")
    })));
    assert.ok(cells.length>=28 && cells.length<=31);
    const first=cells[0].day, last=cells.at(-1).day;
    const daysWithBookings=new Map(query(`select scheduled_on::text,count(*) from glow.appointments
      where cabinet_id='${id}' and status='booked' and scheduled_on between '${first}' and '${last}'
      group by scheduled_on`).split("\n").map(line=>line.split("|")));
    for (const cell of cells) {
      assert.equal(cell.bookings, Number(daysWithBookings.get(cell.day)??0),cell.day);
      assert.ok(cell.w>=43.95, "Касание даты "+cell.w);
      assert.ok(cell.name.includes(String(cell.bookings)+" запис"));
    }
    const chosen=p.locator(".ml-day[data-selected] a");
    assert.equal(await chosen.getAttribute("href"),"/cabinet?day="+ids.day);
    await chosen.tap();
    await p.waitForURL(url=>url.searchParams.get("day")===ids.day && !url.searchParams.has("view"));
    await p.locator("#day-bookings").waitFor();
    console.log("PASS Все даты месяца совпадают с базой, ширина касания от 44 px, переход на день");

    await p.goto("/cabinet/stock?view=batches");
    const views=p.getByRole("group",{name:"Вид склада"});
    const chip=k=>p.locator(`.st-root .cl-segments [data-seg=${k}]`);
    const count=async k=>Number(await chip(k).locator(".count").innerText());
    const live=await count("stock");
    const batches=await count("all");
    assert.ok(live>0 && live<batches);
    await chip("used").click();
    await views.getByRole("button",{name:"Сроки"}).click();
    await p.locator(".st-bands").waitFor();
    assert.equal(await count("all"),live);
    assert.equal(await p.locator(".st-band .list > li").count(),live);
    assert.equal(await chip("used").count(),0);
    await views.getByRole("button",{name:"Движения"}).click();
    await p.locator(".st-moves").waitFor();
    const moves=Number(query(`select count(*) from glow.stock2_movements m join glow.batches b on b.id=m.batch_id where b.cabinet_id='${id}'`));
    assert.equal(await count("all"),moves);
    assert.equal(await count("stock")+await count("used"),moves);
    console.log("PASS Сроки и движения",{live,batches,moves});

    await p.goto("/cabinet/clients?view=table");
    await p.locator(".cl-ledger-row").first().waitFor();
    assert.equal(await p.locator('.cl-ledger-row:visible').count(),Number(query(`select count(*) from glow.clients where cabinet_id='${id}' and archived_at is null`)));
    assert.ok(await p.locator(".cl-ledger-row").first().locator('[data-column="visits"]').isVisible());
    await p.setViewportSize({width:1440,height:920});
    const visits=p.getByRole("columnheader",{name:"Визитов"});
    await visits.getByRole("button").click();
    assert.equal(await visits.getAttribute("aria-sort"),"descending");
    const index=await visits.evaluate(el=>el.cellIndex);
    const values=async()=>p.locator(".cl-table tbody tr:not(.cl-tr-group)").evaluateAll((rows,i)=>rows.map(r=>Number(r.cells[i].innerText)),index);
    const descending=await values();
    assert.ok(descending.length>1 && descending.every(Number.isFinite));
    assert.deepEqual(descending,[...descending].sort((a,b)=>b-a));
    await visits.getByRole("button").click();
    assert.equal(await visits.getAttribute("aria-sort"),"ascending");
    assert.deepEqual(await values(),descending.reverse());
    assert.deepEqual(errors,[]);
    console.log("PASS На телефоне видны выбранные поля, на компьютере направление сортировки соответствует строкам");
  } finally { await browser.close(); }
});
