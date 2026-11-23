import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { formatQty, toMilli } from "../features/stock2/quantity.ts";

assert.equal(toMilli("0,001"), 1);
assert.equal(toMilli(".3"), 300);
assert.equal(toMilli(20), 20000);
assert.equal(formatQty(-300, "мл"), "−0,3 мл");
for (const invalid of ["0.0001", "-1", "2e1", "", "1 2", "Infinity"]) assert.throws(() => toMilli(invalid));

// Существующий пример создаёт новый кабинет внутри BEGIN с ROLLBACK.
execFileSync("sh", ["tests/domain.sh"], { stdio: "inherit" });

await withTestCabinet("stock2", async ({ inCabinet }) => {
  const { batch, client, visit } = await inCabinet(async sql => {
    const [p] = await sql`insert into glow.products(name,unit) values('Учебный препарат','мл') returning id`;
    const [b] = await sql`insert into glow.batches(product_id,series,expires_on,unit_cost_sum)
      values(${p.id},'Дробная','2027-04-30',101) returning id`;
    await sql`select glow.move_stock(${b.id}, '2026-11-19', 1)`;
    const [c] = await sql`insert into glow.clients(name) values('Учебная клиентка') returning id`;
    const [v] = await sql`insert into glow.visits(client_id,visited_on) values(${c.id},'2026-11-19') returning id`;
    return { batch: b.id, client: c.id, visit: v.id };
  });
  const balance = () => inCabinet(async sql => {
    const [b] = await sql`select quantity_milli::int q,value_sum::int v from glow.stock2_balances where id=${batch}`;
    return [b.q,b.v];
  });
  const take = milli => inCabinet(async sql => (await sql`select glow.stock2_consume(${batch},'2026-11-19',${milli},${client},${visit}) id`)[0].id);
  const reverse = id => inCabinet(async sql => (await sql`select glow.reverse_entry('stock',${id},'2026-11-19') id`)[0].id);
  assert.deepEqual(await balance(), [1000,101]);
  const movement = await take(300);
  assert.deepEqual(await balance(), [700,71]);
  await assert.rejects(take(701), /недостаточно/);
  await assert.rejects(take(-1), /Проверьте/);
  await assert.rejects(inCabinet(sql => sql`select glow.stock2_consume(${batch},'2028-01-01',1,${client},${visit})`), /срок/);
  const [a,b] = await Promise.all([reverse(movement),reverse(movement)]);
  assert.equal(a,b);
  assert.deepEqual(await balance(), [1000,101]);
  const races = await Promise.allSettled([take(600),take(600)]);
  assert.equal(races.filter(r => r.status === "fulfilled").length,1);
  await take(399);
  await take(1);
  assert.deepEqual(await balance(), [0,0]);
  const [totals] = await inCabinet(sql => sql`select costs::int from glow.finance_totals('2026-11-19','2026-11-19',${client})`);
  assert.equal(totals.costs,101);
  await withTestCabinet("stock2-other", async other => {
    assert.equal((await other.inCabinet(sql => sql`select id from glow.stock2_movements where batch_id=${batch}`)).length,0);
    await assert.rejects(other.inCabinet(sql => sql`select glow.stock2_consume(${batch},'2026-11-19',1,${client},${visit})`), /не найдена/);
  });
});
console.log("Склад А: история, тысячные, целые сумы, контрольный пример, параллельное списание, отмена и изоляция прошли.");

// В обычном прогоне состояние флажка берётся из приложения. Проверочная копия
// с включённым модулем требует реального закрытия приёма даже до приёмки Китом.
import { authenticate, base, browserForTest, doubleSubmit } from "./local.mjs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

await withTestCabinet("stock2-browser", async user => {
  const seed = await user.inCabinet(async sql => {
    const [p] = await sql`insert into glow.products(name,unit) values('Учебный раствор','мл') returning id`;
    const [client] = await sql`insert into glow.clients(name) values('Учебная клиентка') returning id`;
    const [svc] = await sql`insert into glow.services(name,price_sum) values('Учебная процедура',1000000) returning id`;
    const [a] = await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
      values(${client.id},${svc.id},glow.business_date(),'10:00') returning id`;
    const [early,late] = await sql`insert into glow.batches(product_id,series,expires_on,unit_cost_sum)
      values(${p.id},'A',glow.business_date()+60,400000),(${p.id},'B',glow.business_date()+120,500000) returning id`;
    for (const b of [early,late]) await sql`select glow.move_stock(${b.id},glow.business_date(),5)`;
    return { appointment:a.id, batch:late.id, product:p.id };
  });
  const browser = await browserForTest();
  try {
    const page = await browser.newPage({ baseURL: base.href, viewport:{width:375,height:812}, locale:"ru-RU" });
    await authenticate(page,user,false);
    await page.goto("/cabinet/appointments/" + seed.appointment);
    await page.locator('select[name=batch]').selectOption(seed.batch);
    const chips = page.getByRole("group",{ name:"Быстрый выбор расхода" });
    if (!(await chips.count()) && !process.env.STOCK2_EXPECT_OPEN) {
      assert.equal(await page.locator('input[name=quantity]').getAttribute("step"),null);
      console.log("Обычный кабинет: активен прежний целочисленный ввод. Флажок дробного расхода выключен.");
      return;
    }
    await chips.getByRole("button",{name:"0,3",exact:true}).click();
    assert.equal(await page.locator('input[name=quantity]').inputValue(),"0,3");
    await page.getByText(/Сначала берите партию A/).waitFor();
    await page.reload();
    await chips.getByRole("button",{name:"0,3",exact:true,pressed:true}).waitFor();
    const directory = process.env.TEST_SCREENSHOT_DIR;
    if (directory) await mkdir(directory,{recursive:true});
    for (const width of [375,1440]) for (const theme of ["light","dark"]) {
      await page.setViewportSize({width,height:width===375?812:900});
      await page.evaluate(t => localStorage.setItem("glow-theme",t),theme);
      await page.reload();
      await page.locator(`html[data-theme="${theme}"] .qty`).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (directory) await page.locator(".qty").first().screenshot({path:join(directory,`visit-${width}-${theme}.png`)});
    }
    await doubleSubmit(page,page.getByRole("button",{name:"Завершить",exact:true}));
    await page.getByRole("heading",{name:"Приём завершён"}).waitFor();
    const [used] = await user.inCabinet(sql => sql`select count(*)::int n,sum(quantity_milli)::int milli,
      sum(amount_delta_sum)::int value from glow.stock_movements where batch_id=${seed.batch} and visit_id is not null`);
    assert.deepEqual([used.n,used.milli,used.value],[1,-300,-150000]);
    console.log("Приём: 0,3 мл, ранняя партия, черновик, двойная отправка, 375/1440, обе темы.");
  } finally { await browser.close(); }
});
