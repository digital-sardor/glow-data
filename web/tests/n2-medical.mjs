// TEST_MEDICAL_PREVIEW=1 требует открытых функций в отдельной локальной сборке.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { authenticate, base, browserForTest } from "./local.mjs";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";

const preview = process.env.TEST_MEDICAL_PREVIEW === "1";
const shots = process.env.TEST_SCREENSHOT_DIR;
async function panel(page, id) {
  const box = page.locator("#"+id);
  if (!(await box.evaluate(el => el.open))) await box.locator(":scope > summary").click();
  return box;
}
async function layouts(page,selector,name) {
  const el = page.locator(selector);
  await el.waitFor({state:"visible"});
  for (const width of [375,1440]) {
    await page.setViewportSize({width,height:width===375?812:900});
    for (const theme of ["light","dark"]) {
      await page.evaluate(theme => document.documentElement.dataset.theme=theme,theme);
      await el.scrollIntoViewIfNeeded();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), name+" / "+width);
      if (shots) {
        await mkdir(shots,{recursive:true});
        await el.screenshot({path:join(shots,name+"-"+width+"-"+theme+".png"),animations:"disabled"});
      }
    }
  }
}
async function fixture(sql) {
  const [s] = await sql`insert into glow.services(name,price_sum) values('Биоревитализация',1000000) returning id`;
  const [c] = await sql`insert into glow.clients(name,contraindications) values('Тестовая Дилноза','Прежняя отметка') returning id`;
  const [p] = await sql`insert into glow.products(name,unit) values('Ревиталь HA','шприц') returning id`;
  const [b] = await sql`insert into glow.batches(product_id,series,expires_on,unit_cost_sum)
    values(${p.id},'B',glow.business_date()+365,500000) returning id`;
  await sql`select glow.move_stock(${b.id},glow.business_date()-3,5,null,null)`;
  const [prior,a] = await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
    values(${c.id},${s.id},glow.business_date()-1,'09:00'),(${c.id},${s.id},glow.business_date(),'10:00') returning id`;
  await sql`select * from glow.close_appointment(${prior.id},gen_random_uuid(),glow.business_date()-1,${s.id},1000000,0,${b.id},1,0,'cash',0,'')`;
  return {client:c.id, apt:a.id, prior:prior.id, product:p.id, service:s.id};
}
await withTestCabinet("medical", async user => {
  const f = await user.inCabinet(fixture);
  const card="/cabinet/clients/"+f.client, appointment="/cabinet/appointments/"+f.apt;
  await withTestCabinet("medical-other",async other => {
    await assert.rejects(other.inCabinet(sql=>sql`insert into glow.medical_health(client_id) values(${f.client})`),{code:"23503"});
    const hidden=await other.inCabinet(sql=>sql`select id from glow.clients where id=${f.client}`);
    assert.equal(hidden.length,0);
  });
  const browser=await browserForTest();
  try {
    const page=await browser.newPage({baseURL:base.href, viewport:{width:375,height:812}, reducedMotion:"reduce",locale:"ru-RU"});
    await authenticate(page,user,false);
    await page.goto(card);
    if (!(await page.locator("#medical-health").count())) {
      assert.ok(!preview,"Анкета должна быть доступна в проверочной копии");
      console.log("Анкета скрыта реестром. Изоляция базы проверена.");
      return;
    }
    let health=await panel(page,"medical-health");
    assert.equal(await health.getByLabel("Противопоказания по анкете").inputValue(),"Прежняя отметка");
    await health.getByLabel("Аллергии",{exact:true}).fill("Тестовая запись об аллергии");
    await health.getByLabel("Противопоказания по анкете").fill("Отметка специалиста");
    await health.getByRole("button",{name:"Сохранить анкету"}).click();
    await page.waitForURL(url=>url.hash==="#medical-health");
    await page.goto(appointment);
    await page.getByText("Аллергии · Тестовая запись об аллергии").waitFor();
    await page.getByText("Отметка специалиста",{exact:false}).first().waitFor();
    await layouts(page,"[data-medical=warning]","warning");
    await page.goto(card);
    health=await panel(page,"medical-health");
    await health.locator("summary").filter({hasText:"Наблюдения по партиям"}).click();
    await health.getByLabel("Что наблюдали").fill("Тестовое наблюдение");
    await health.getByRole("button",{name:"Записать наблюдение"}).click();
    await page.waitForURL(url=>url.hash==="#medical-health");
    const notes=await user.inCabinet(sql=>sql`select note from glow.stock2_reactions`);
    assert.deepEqual(notes.map(n=>n.note),["Тестовое наблюдение"]);
    await layouts(page,"#medical-health","health");
    if (process.env.TEST_MEDICAL_LAYOUT==="1") {
      const {stdout} = await promisify(execFile)(process.execPath,["tests/n2-layout.mjs"],{
        env:{...process.env,DEMO_CABINET_EMAIL:user.email,DEMO_CABINET_PASSWORD:user.password,
          N2_LAYOUT_PATHS:[card,appointment].join(","),N2_LAYOUT_SCOPE:"[data-medical]"},
      });
      console.log(stdout.trim());
    }
    console.log("Анкета, предупреждение и наблюдение по фактическому списанию проверены.");
  } finally { await browser.close(); }
});
