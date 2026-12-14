import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { authenticate, base, browserForTest, query } from "./local.mjs";
import { withLayoutCabinet } from "./helpers/n2-layout-fixture.mjs";
import { withAdminBrowser } from "./n3-admin-browser-fixture.mjs";

const dir = process.env.AUDIT_SHOTS;
if (dir) await mkdir(dir, {recursive:true});
const capture = async (target, name) => {
  if (dir) await target.screenshot({path:dir + "/" + name + ".png", animations:"disabled"});
};
const snapshot = process.env.AUDIT_BASELINE === "1";
const errors = [];
await withLayoutCabinet(async (user, id, ids) => {
  query(`insert into glow.cabinet_prefs(cabinet_id,key,value) values('${id}','cabinet-tier','pro')
         on conflict(cabinet_id,key) do update set value=excluded.value`);
  const browser = await browserForTest();
  try {
    const context = await browser.newContext({baseURL:base.href,viewport:{width:1720,height:915},deviceScaleFactor:2,locale:"ru-RU",timezoneId:"Asia/Tashkent"});
    const page = await context.newPage();
    page.on("pageerror", e => errors.push(e.name));
    await authenticate(page,user,false);
    await page.goto("/cabinet/analytics?p=12m");
    await page.getByRole("tab",{name:"Цены"}).click();
    const panel = page.locator("#panel-prices");
    await panel.locator(".chart-stage").nth(1).waitFor();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [1720, 1366, 390]) {
      await page.setViewportSize({width,height:width<500?844:915});
      await page.waitForTimeout(500);
      const pair = panel.locator(".an-pair");
      const axes = await pair.locator(".chart-zero").evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().y));
      assert.equal(axes.length,2);
      const diff = Math.abs(axes[0]-axes[1]);
      console.log("chart",width,"axis delta",diff);
      if (!snapshot && width>1000) assert.ok(diff<1);
      await capture(pair,"prices-"+width);
      if (!snapshot) {
        const stacks = await pair.locator("g.draw-bar").evaluateAll(nodes=>nodes.map(n=>({
          clips:n.querySelectorAll("clipPath path").length,
          rounded:n.querySelectorAll("rect[rx]").length,
          parts:n.querySelectorAll("rect").length
        })));
        assert.ok(stacks.some(n=>n.parts===3));
        assert.ok(stacks.every(n=>n.clips===1 && !n.rounded));
      }
    }
    await page.setViewportSize({width:1440,height:900});
    await page.goto("/cabinet/clients");
    const cards=page.locator(".cl-list .cl-row:visible, .cl-row:visible");
    await cards.nth(1).click();
    const old = await page.locator(".cl-aside").getAttribute("aria-label");
    if (!snapshot) {
      await page.getByRole("button",{name:"Выбрать несколько"}).click();
      await cards.nth(1).click();
      await page.locator(".cl-bulk-count b").filter({hasText:"1"}).waitFor();
      await page.getByLabel("Поиск клиента").fill("Дилноза");
      await page.locator(".cl-aside").filter({hasText:"Дилноза"}).waitFor();
      assert.notEqual(old,await page.locator(".cl-aside").getAttribute("aria-label"));
      assert.equal(await page.locator(".cl-bulk-count b").innerText(),"0");
      assert.equal(await page.locator(".cl-bulk").getByRole("button",{name:"Метка"}).isDisabled(),true);
      console.log("client filtering OK");
    }
    await context.close();
  } finally {await browser.close();}
});
await withAdminBrowser(async ({context, report})=>{
  const available=(await report("messages")).inbox.filter(m=>m.status!=="resolved");
  const ctx=await context(1440), page=await ctx.newPage();
  page.on("pageerror",e=>errors.push(e.name));
  await page.goto("/admin/cabinets");
  const table=page.locator(".dt-table");
  await table.locator("tbody tr").first().waitFor();
  if(!snapshot){
    await table.getByRole("checkbox",{name:"Выбрать все на странице"}).check();
    await page.locator(".dt-bulk").waitFor();
    await page.getByRole("searchbox").fill("нет-совпадений-000");
    await page.getByText("Таких кабинетов нет",{exact:true}).waitFor();
    assert.equal(await page.locator(".dt-bulk").count(),0);
    assert.equal(await page.locator(".dt-sets .count:visible").evaluateAll(nodes=>nodes.every(n=>n.textContent.trim()==="0")),true);
    await page.getByRole("searchbox").clear();
    await page.locator("details.dt-more-sets > summary").click();
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("details.dt-more-sets").evaluate(e=>e.open), false);
  }
  await page.goto("/admin/inbox");
  await page.locator("h1").waitFor();
  await page.waitForTimeout(350);
  await capture(page,"inbox");
  if(!snapshot && available.length>1){
    const rows=page.locator(".inbox-index:visible button");
    await rows.first().focus();await page.keyboard.press("j");
    assert.equal(await rows.nth(1).getAttribute("aria-pressed"),"true");
    await page.locator(".inbox-detail:visible textarea:visible").first().waitFor();
    const field = page.locator(".inbox-detail:visible textarea:visible").first();
    await field.fill("Локальный черновик");
    await rows.nth(1).focus();await page.keyboard.press("k");
    assert.equal(await rows.first().getAttribute("aria-pressed"),"true");
    await page.keyboard.press("j");
    assert.equal(await field.inputValue(),"Локальный черновик");
    await capture(page,"inbox-edit");
    console.log("inbox keyboard and draft OK");
  }
  await ctx.close();
});
assert.deepEqual(errors,[]);
console.log("PASS");
