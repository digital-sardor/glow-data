import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { formatQty, toMilli } from "../features/stock2/quantity.ts";

assert.equal(toMilli("0,001"), 1);
assert.equal(toMilli(".3"), 300);
assert.equal(toMilli(20), 20000);
for (const space of [" ", "\u00a0", "\u202f"]) assert.equal(toMilli(`1${space}000,5`), 1_000_500);
assert.equal(formatQty(-300, "мл"), "−0,3 мл");
for (const [quantity, expected] of [[300,"0,3 флакона"],[1700,"1,7 флакона"],[2000,"2 флакона"],[5000,"5 флаконов"],[11000,"11 флаконов"],[21000,"21 флакон"]]) {
  assert.equal(formatQty(quantity, "флакон"), expected);
}
for (const [unit, expected] of [["шприц","шприца"],["ампула","ампулы"],["шт.","шт."],["ед.","ед."],["мл","мл"]]) {
  assert.equal(formatQty(300, unit), "0,3 " + expected);
}
for (const invalid of ["0.0001", "-1", "2e1", "", "1 2", "1,00 5", "1 0000", "Infinity"]) assert.throws(() => toMilli(invalid));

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
    page.setDefaultTimeout(30000);
    await authenticate(page,user,false);
    await page.goto("/cabinet/appointments/" + seed.appointment);
    await page.locator('select[name=batch]').selectOption(seed.batch);
    assert.equal(await page.locator('input[name=quantity]').inputValue(), "");
    assert.equal(await page.locator('input[name=quantity]').evaluate(el => el.validity.valueMissing), true);
    const chips = page.getByRole("group",{ name:"Быстрый выбор расхода" });
    if (!(await chips.count()) && !process.env.STOCK2_EXPECT_OPEN) {
      assert.equal(await page.locator('input[name=quantity]').getAttribute("step"),null);
      console.log("Обычный кабинет: активен прежний целочисленный ввод. Флажок дробного расхода выключен.");
      return;
    }
    const range = page.getByText(/Введите от 0,001 до/);
    assert.equal(await range.count(), 0);
    await page.getByLabel("Количество из партии").fill("5,001");
    await range.waitFor();
    await chips.getByRole("button",{name:"0,3",exact:true}).click();
    assert.equal(await range.count(), 0);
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
      if (directory) await page.locator(".qty").first().screenshot({animations:"disabled",path:join(directory,`visit-${width}-${theme}.png`)});
    }
    await doubleSubmit(page,page.getByRole("button",{name:"Завершить",exact:true}));
    await page.getByRole("heading",{name:"Приём завершён"}).waitFor();
    await page.getByText(/Учебный раствор · Партия B · 0,3\s*мл/).first().waitFor();
    const [used] = await user.inCabinet(sql => sql`select count(*)::int n,sum(quantity_milli)::int milli,
      sum(amount_delta_sum)::int value from glow.stock_movements where batch_id=${seed.batch} and visit_id is not null`);
    assert.deepEqual([used.n,used.milli,used.value],[1,-300,-150000]);
    await page.goto("/cabinet/stock");
    await page.getByTestId("stock-product").filter({hasText:"Учебный раствор"}).click();
    const peek = page.getByTestId("stock-peek");
    await peek.waitFor();
    assert.match(await peek.innerText(),/Осталось 4,7 из 5[^\n]*списано 0,3(?:[^0-9]|$)/);
    await page.goto("/cabinet/stock");
    if (process.env.STOCK2_EXPECT_OPEN) assert.equal(await page.locator("#stock2-openVials, #stock2-inventory, #stock2-suppliers, #stock2-batchReactions, #stock2-stockForecast").count(),5);
    if (await page.locator("#stock2-openVials, #stock2-stockForecast").count()===2) {
      const open = page.locator("#stock2-openVials");
      await open.locator(":scope > summary").click();
      await open.getByText("Отметить вскрытие",{exact:true}).click();
      await open.getByLabel("Партия",{exact:true}).selectOption(seed.batch);
      await open.getByLabel("Сколько вскрываете из партии").fill("1,5");
      await open.getByLabel("Срок после вскрытия, дней").fill("7");
      await open.getByRole("button",{name:"Сохранить вскрытие"}).click();
      await open.locator(":scope > summary").filter({hasText:"· 1"}).waitFor();
      async function expand(section, summary) {
        const details = section.locator("details").filter({has:page.locator("summary").filter({hasText:summary})}).last();
        if (!await details.evaluate(e=>e.open)) await details.locator(":scope > summary").click();
      }
      if (!await open.evaluate(e=>e.open)) await open.locator(":scope > summary").click();
      await expand(open,"Списать потери");
      await open.getByLabel("Флакон",{exact:true}).selectOption({ index:1 });
      await open.getByLabel("Количество потерь").fill("0");
      await open.getByLabel("Причина потерь").fill("Учебная потеря");
      const lossButton = open.getByRole("button",{name:"Записать потери"});
      const lossError = open.getByRole("alert").filter({hasText:"Укажите количество больше нуля"});
      for (const width of [375,1440]) for (const theme of ["light","dark"]) {
        await page.setViewportSize({width,height:width===375?812:900});
        await page.evaluate(t => document.documentElement.dataset.theme = t,theme);
        await lossButton.click();
        await lossError.waitFor();
        const error = await lossError.boundingBox(), button = await lossButton.boundingBox();
        assert.ok(error.y + error.height <= button.y + 1,"Ошибка потерь должна находиться над кнопкой");
        if (width===375) {
          const nav = await page.getByRole("navigation",{name:"Кабинет",exact:true}).boundingBox();
          assert.ok(error.y >= 0 && error.y + error.height <= nav.y,`Ошибка ${error.y}…${error.y+error.height}, верх меню ${nav.y}`);
        }
        if (directory) await page.locator("#stock2-loss").screenshot({animations:"disabled",path:join(directory,`loss-${width}-${theme}.png`)});
      }
      await open.getByLabel("Количество потерь").fill("0,3");
      await open.getByRole("button",{name:"Записать потери"}).click();
      await open.getByText(/1,2 мл · годен/).waitFor({state:"attached"});
      if (!await open.evaluate(e=>e.open)) await open.locator(":scope > summary").click();
      await expand(open,"История потерь");
      await open.getByRole("button",{name:"Отменить потери"}).click();
      await open.getByText(/1,5 мл · годен/).waitFor({state:"attached"});
      const forecast = page.locator("#stock2-stockForecast");
      if (!await forecast.evaluate(e=>e.open)) await forecast.locator(":scope > summary").click();
      await expand(forecast,"Изменить минимальный остаток");
      await forecast.getByLabel("Препарат",{exact:true}).selectOption(seed.product);
      await forecast.getByLabel("Минимальный остаток",{exact:true}).fill("12");
      await forecast.getByRole("button",{name:"Сохранить минимум"}).click();
      await forecast.locator(":scope > summary").filter({hasText:"Купить"}).waitFor();
      for (const width of [375,1440]) for (const theme of ["light","dark"]) {
        await page.setViewportSize({width,height:width===375?812:900});
        await page.evaluate(t => localStorage.setItem("glow-theme",t),theme);
        await page.reload();
        await page.locator(`html[data-theme="${theme}"] #stock2-stockForecast`).waitFor();
        for (const block of [forecast,open]) {
          if (!await block.evaluate(e=>e.open)) await block.locator(":scope > summary").click();
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          if (directory) await block.screenshot({animations:"disabled",path:join(directory,`${await block.getAttribute("id")}-${width}-${theme}.png`)});
        }
      }
      const inventory = page.locator("#stock2-inventory");
      if (await page.locator("#stock2-inventory, #stock2-suppliers, #stock2-batchReactions").count()===3) {
        const showBlock = async block => {
          if (!await block.evaluate(e=>e.open)) await block.locator(":scope > summary").click();
        };
        await showBlock(inventory);
        await inventory.getByLabel("Партия для пересчёта").selectOption(seed.batch + "/4700");
        await inventory.getByLabel("Фактически в партии").fill("4,5");
        await inventory.getByLabel("Комментарий к пересчёту").fill("Учебная сверка");
        await inventory.getByRole("button",{name:"Записать результат"}).click();
        await inventory.getByText("Учебная сверка",{exact:true}).waitFor({state:"attached"});
        await showBlock(inventory);
        await expand(inventory,"Результаты пересчётов");
        await inventory.getByRole("button",{name:"Отменить исправление"}).click();
        await inventory.getByText("Исправление отменено",{exact:true}).waitFor({state:"attached"});

        const suppliers = page.locator("#stock2-suppliers");
        await showBlock(suppliers);
        await expand(suppliers,"Добавить поставщика");
        await suppliers.getByLabel("Название поставщика").fill("Учебный поставщик");
        await suppliers.getByRole("button",{name:"Сохранить поставщика"}).click();
        await suppliers.locator("li > strong").filter({hasText:"Учебный поставщик"}).waitFor({state:"attached"});
        await showBlock(suppliers);
        await expand(suppliers,"Указать поставщика прихода");
        await suppliers.getByLabel("Приход",{exact:true}).selectOption({index:1});
        await suppliers.getByLabel("Поставщик",{exact:true}).selectOption({index:1});
        await suppliers.getByRole("button",{name:"Связать с приходом"}).click();
        await suppliers.locator("li > span").filter({hasText:"Учебный поставщик"}).first().waitFor({state:"attached"});

        const reactions = page.locator("#stock2-batchReactions");
        await showBlock(reactions);
        await expand(reactions,"Добавить наблюдение");
        await reactions.getByLabel("Партия препарата",{exact:true}).selectOption(seed.batch);
        await reactions.getByLabel("Партия и приём").selectOption({index:1});
        await reactions.getByLabel("Что наблюдали").fill("Вымышленное наблюдение");
        await reactions.getByRole("button",{name:"Записать наблюдение"}).click();
        await reactions.getByText("Вымышленное наблюдение").waitFor({state:"attached"});
        for (const width of [375,1440]) for (const theme of ["light","dark"]) {
          await page.setViewportSize({width,height:width===375?812:900});
          await page.evaluate(t=>localStorage.setItem("glow-theme",t),theme);
          await page.reload();
          await page.locator(`html[data-theme="${theme}"] #stock2-inventory`).waitFor();
          for (const block of [inventory,suppliers,reactions]) {
            await showBlock(block);
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
            if (directory) await block.screenshot({animations:"disabled", path:join(directory,`${await block.getAttribute("id")}-${width}-${theme}.png`)});
          }
        }
      }
      if (process.env.STOCK2_EXPECT_OPEN) {
        await page.goto("/cabinet/stock?view=moves");
        const moves = page.getByRole("region",{name:"Движения по партиям"});
        for (const label of ["Инвентаризация","Потери","Обратная запись"]) await moves.getByText(label,{exact:true}).first().waitFor();
        await page.goto("/cabinet/stock");
      }
      await page.getByRole("link",{name:"Приход",exact:true}).click();
      const sheet = page.getByRole("dialog",{name:"Поступление препарата"});
      await sheet.waitFor();
      if (await sheet.locator('input[name=stockKey]').count()) {
        await sheet.getByLabel("Препарат",{exact:true}).fill("Учебный гель");
        await sheet.getByLabel("Единица",{exact:true}).fill("мл");
        await sheet.getByLabel("Серия партии").fill("МЛ");
        const [clock] = await user.inCabinet(sql=>sql`select (glow.business_date()+60)::text as expiry`);
        await sheet.getByLabel("Годен до").fill(clock.expiry);
        await sheet.getByLabel("Количество",{exact:true}).fill("0");
        await sheet.getByLabel("Себестоимость единицы, сум").fill("101");
        await sheet.getByRole("button",{name:"Записать приход"}).click();
        await sheet.getByRole("alert").filter({hasText:"Укажите количество больше нуля."}).waitFor();
        for (const width of [375,1440]) for (const theme of ["light","dark"]) {
          await page.setViewportSize({width,height:width===375?812:900});
          await page.evaluate(t => document.documentElement.dataset.theme = t,theme);
          const [dateTop, quantityTop] = await sheet.evaluate(el => ["expiry", "quantity"].map(name =>
            el.querySelector(`[name="${name}"]`).getBoundingClientRect().top));
          assert.ok(Math.abs(dateTop - quantityTop) <= 1,`Поля прихода на ${width}: дата ${dateTop}, количество ${quantityTop}`);
          assert.equal(await sheet.getByLabel("Единица",{exact:true}).getAttribute("placeholder"),"шприц");
          if (directory) await sheet.screenshot({animations:"disabled",path:join(directory,`receipt-${width}-${theme}.png`)});
        }
        await sheet.getByLabel("Количество",{exact:true}).fill("1 000,5");
        await doubleSubmit(page,sheet.getByRole("button",{name:"Записать приход"}));
        await sheet.waitFor({state:"hidden"});
        const [result] = await user.inCabinet(sql=>sql`select quantity_milli,value_sum from glow.stock2_balances where name='Учебный гель'`);
        assert.deepEqual([Number(result?.quantity_milli),Number(result?.value_sum)],[1_000_500,101_051]);
        console.log("Приход через форму: 1 000,5 мл, 101 051 сум, двойной POST принят один раз.");
      } else if (process.env.STOCK2_EXPECT_OPEN) assert.fail("Не подключено поле дробного прихода");
      if (process.env.STOCK2_LAYOUT) {
        execFileSync(process.execPath,["tests/n2-layout.mjs"],{stdio:"inherit",env:{...process.env,
          DEMO_CABINET_EMAIL:user.email,DEMO_CABINET_PASSWORD:user.password,
          N2_LAYOUT_PATHS:process.env.N2_LAYOUT_PATHS || "/cabinet/stock",N2_LAYOUT_CABINET:"1"}});
      }
    }
    if (process.env.STOCK2_EXPECT_OPEN) {
      await user.inCabinet(sql=>sql`insert into glow.cabinet_prefs(key,value) values('cabinet-tier','basic')
        on conflict(cabinet_id,key) do update set value=excluded.value`);
      await page.goto("/cabinet/stock");
      assert.equal(await page.locator("#stock2-openVials, #stock2-inventory, #stock2-suppliers, #stock2-batchReactions, #stock2-stockForecast").count(),0);
      const lock = page.getByRole("region",{name:"Вскрытые флаконы — в Pro"});
      assert.equal(await lock.locator(".pro-lock-figure").innerText(),"1");
    }
    console.log("Приём: 0,3 мл, ранняя партия, черновик, двойная отправка, 375/1440, обе темы.");
  } finally { await browser.close(); }
});

import { shoppingList } from "../features/stock2/forecast.ts";

await withTestCabinet("stock2-planning", async ({ inCabinet }) => {
  const seed = await inCabinet(async sql => {
    const [p] = await sql`insert into glow.products(name,unit) values('Учебный флакон','ед.') returning id`;
    const [b] = await sql`insert into glow.batches(product_id,series,expires_on,unit_cost_sum)
      values(${p.id},'A',glow.business_date()+60,400000) returning id`;
    await sql`select glow.move_stock(${b.id},glow.business_date()-10,5)`;
    const [svc] = await sql`insert into glow.services(name) values('Учебная процедура') returning id`;
    await sql`insert into glow.service_passports(service_id,product_id,norm_milli) values(${svc.id},${p.id},2500)`;
    const [c] = await sql`insert into glow.clients(name) values('Учебная клиентка') returning id`;
    const [v] = await sql`insert into glow.visits(client_id,visited_on) values(${c.id},glow.business_date()) returning id`;
    await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at) values
      (${c.id},${svc.id},glow.business_date(),'09:00'),(${c.id},${svc.id},glow.business_date(),'10:00')`;
    await sql`insert into glow.stock2_minimums(product_id,min_milli) values(${p.id},1000)`;
    const expired = randomUUID(), fresh = randomUUID();
    await sql`select glow.stock2_open(${b.id},glow.business_date()-5,2,2000,${expired})`;
    for (let i=0;i<2;i++) await sql`select glow.stock2_open(${b.id},glow.business_date(),4,1500,${fresh})`;
    const [day] = await sql`select glow.business_date()::text as day`;
    return { batch:b.id,client:c.id,visit:v.id,day:day.day,expired,fresh };
  });
  const items = () => inCabinet(async sql => (await shoppingList(sql,seed.day)).items[0]);
  const plan = await items();
  assert.deepEqual([plan.availableMilli,plan.needMilli,plan.buyMilli],[3000,5000,3000]);
  const remain = id => inCabinet(async sql => Number((await sql`select remaining from glow.stock2_vial_balances where id=${id}`)[0].remaining));
  await assert.rejects(inCabinet(sql => sql`select glow.stock2_consume(${seed.batch},glow.business_date(),3001,${seed.client},${seed.visit})`), /пригодного/);
  const [used] = await inCabinet(sql => sql`select glow.stock2_consume(${seed.batch},glow.business_date(),1200,${seed.client},${seed.visit}) id`);
  assert.equal(await remain(seed.fresh),300);
  assert.equal(await remain(seed.expired),2000);
  const lossKey = randomUUID();
  const loss = () => inCabinet(async sql => (await sql`select glow.stock2_loss(${seed.expired},500,'Учебная потеря',${lossKey}) id`)[0].id);
  const lossId = await loss();
  assert.equal(await loss(),lossId);
  assert.equal(await remain(seed.expired),1500);
  await assert.rejects(inCabinet(sql => sql`select glow.stock2_loss(${seed.expired},1600,'Учебная потеря',${randomUUID()})`), /остаток/);
  await inCabinet(sql => sql`select glow.reverse_entry('stock',${lossId},glow.business_date())`);
  await inCabinet(sql => sql`select glow.reverse_entry('stock',${used.id},glow.business_date())`);
  assert.equal(await remain(seed.expired),2000);
  assert.equal(await remain(seed.fresh),1500);
  await withTestCabinet("stock2-vial-other", async other => {
    assert.equal((await other.inCabinet(sql => sql`select * from glow.stock2_vial_balances`)).length,0);
    await assert.rejects(other.inCabinet(sql => sql`select glow.stock2_loss(${seed.fresh},1,'Проверка',${randomUUID()})`), /не найден/);
  });
});
console.log("Склад Б: независимые флаконы, пригодность, распределение, возврат потерь, нормы и список закупки прошли.");

await withTestCabinet("stock2-registers", async ({inCabinet}) => {
  const seed = await inCabinet(async sql=>{
    const [p] = await sql`insert into glow.products(name,unit) values('Учебный препарат','шт.') returning id`;
    const [b] = await sql`insert into glow.batches(product_id,series,expires_on,unit_cost_sum)
      values(${p.id},'Т',glow.business_date()+90,500000) returning id`;
    const [r] = await sql`select glow.move_stock(${b.id},glow.business_date(),5) id`;
    const [s] = await sql`insert into glow.stock2_suppliers(name) values('Учебный поставщик') returning id`;
    const [c] = await sql`insert into glow.clients(name) values('Учебный клиент') returning id`;
    const [v] = await sql`insert into glow.visits(client_id,visited_on) values(${c.id},glow.business_date()) returning id`;
    const [m] = await sql`select glow.stock2_consume(${b.id},glow.business_date(),300,${c.id},${v.id}) id`;
    return {batch:b.id,receipt:r.id,supplier:s.id,move:m.id};
  });
  await inCabinet(sql=>sql`select glow.stock2_link_supplier(${seed.receipt},${seed.supplier})`);
  await assert.rejects(inCabinet(sql=>sql`select glow.stock2_link_supplier(${seed.move},${seed.supplier})`),/приход/);
  const countKey = randomUUID(), noteKey = randomUUID();
  const count = () => inCabinet(async sql=>(await sql`select glow.stock2_count(${seed.batch},4700,4500,'Учебная сверка',${countKey}) id`)[0].id);
  const ids = await Promise.all([count(),count()]);
  assert.equal(ids[0],ids[1]);
  async function accounting() {
    return inCabinet(async sql => (await sql`select
      (select value_sum::int from glow.stock2_balances where id=${seed.batch}) as balance,
      (select costs::int from glow.finance_totals(glow.business_date(),glow.business_date(),null)) as costs,
      (select after_costs::int from glow.finance_month_series(date_trunc('month',glow.business_date())::date,
        glow.business_date(),null) limit 1) as after_costs`)[0]);
  }
  assert.deepEqual(await accounting(), { balance: 2250000, costs: 250000, after_costs: -250000 });
  await assert.rejects(inCabinet(sql=>sql`select glow.stock2_count(${seed.batch},4700,4499,'Старая форма',${randomUUID()})`),/изменился/);
  await inCabinet(sql=>sql`select glow.reverse_entry('stock',${ids[0]},glow.business_date())`);
  assert.deepEqual(await accounting(), { balance: 2350000, costs: 150000, after_costs: -150000 });
  await inCabinet(sql=>sql`select glow.stock2_count(${seed.batch},4700,4700,'Совпало',${randomUUID()})`);
  await inCabinet(sql=>sql`select glow.stock2_count(${seed.batch},4700,4800,'Найдено',${randomUUID()})`);
  for (let i=0;i<2;i++) await inCabinet(sql=>sql`select glow.stock2_react(${seed.move},glow.business_date(),'Наблюдение',${noteKey})`);
  await assert.rejects(inCabinet(sql=>sql`select glow.stock2_react(${seed.move},glow.business_date()+1,'Наблюдение',${randomUUID()})`),/дату/);
  await inCabinet(sql=>sql`select glow.reverse_entry('stock',${seed.move},glow.business_date())`);
  await assert.rejects(inCabinet(sql=>sql`select glow.stock2_react(${seed.move},glow.business_date(),'Наблюдение',${randomUUID()})`),/отменено/);
  const [counts] = await inCabinet(sql=>sql`select (select count(*)::int from glow.stock2_reactions) reactions,
    (select count(*)::int from glow.stock2_sources) sources,(select count(*)::int from glow.stock2_counts) counts,
    (select quantity_milli::int from glow.stock2_balances where id=${seed.batch}) milli`);
  assert.deepEqual([counts.reactions,counts.sources,counts.counts,counts.milli],[1,1,3,5100]);
  await withTestCabinet("stock2-reg-other",async other=>{
    await assert.rejects(other.inCabinet(sql=>sql`select glow.stock2_count(${seed.batch},5100,0,'Проверка',${randomUUID()})`),/не найдена/);
    await assert.rejects(other.inCabinet(sql=>sql`select glow.stock2_link_supplier(${seed.receipt},${seed.supplier})`),/не найден/);
    await assert.rejects(other.inCabinet(sql=>sql`select glow.stock2_react(${seed.move},glow.business_date(),'Наблюдение',${randomUUID()})`),/не найден/);
    for (const t of ["stock2_counts","stock2_suppliers","stock2_sources","stock2_reactions"]) {
      const rows = await other.inCabinet(sql=>sql`select * from glow.${sql(t)}`);
      assert.equal(rows.length,0);
    }
  });
});
console.log("Склад В: пересчёт, защита устаревшей формы, отмена, поставщик прихода, наблюдение по фактическому визиту, изоляция.");

await withTestCabinet("stock2-valued", async ({inCabinet}) => {
  const batch = await inCabinet(async sql=>{
    const [p] = await sql`insert into glow.products(name,unit) values('Учебная закупка','шт.') returning id`;
    const [b] = await sql`insert into glow.batches(product_id,series,expires_on,unit_cost_sum) values(${p.id},'USD',glow.business_date()+60,41668) returning id`;
    return b.id;
  });
  const key = randomUUID();
  const receive = total => inCabinet(async sql=>(await sql`select glow.stock2_receive_valued(${batch},glow.business_date(),3000,${total},${key},'Учебный счёт') id`)[0].id);
  assert.equal(await receive(125005),await receive(125005));
  await assert.rejects(receive(125004));
  await inCabinet(async sql => {
    const [c] = await sql`insert into glow.clients(name) values('Учебная клиентка') returning id`;
    const [v] = await sql`insert into glow.visits(client_id,visited_on) values(${c.id},glow.business_date()) returning id`;
    await sql`select glow.move_stock(${batch},glow.business_date(),-1,${c.id},${v.id})`;
    await sql`select glow.stock2_consume(${batch},glow.business_date(),375,${c.id},${v.id})`;
    await sql`select glow.stock2_consume(${batch},glow.business_date(),1625,${c.id},${v.id})`;
    const [r] = await sql`select quantity_milli,value_sum from glow.stock2_balances where id=${batch}`;
    assert.deepEqual([Number(r.quantity_milli),Number(r.value_sum)],[0,0]);
    const [totals] = await sql`select costs::int from glow.finance_totals(glow.business_date(),glow.business_date(),${c.id})`;
    assert.equal(totals.costs,125005);
  });
});
console.log("Закупка с валютным счётом: 125 005 сум на 3 единицы полностью распределены по целым и дробным списаниям.");

await withTestCabinet("stock2-week",async ({inCabinet}) => {
  await inCabinet(async sql => {
    const [p] = await sql`insert into glow.products(name,unit) values('Учебная партия','мл') returning id`;
    const [batch] = await sql`insert into glow.batches(product_id,series,expires_on,unit_cost_sum) values(${p.id},'А','2026-11-24',400000) returning id`;
    await sql`select glow.move_stock(${batch.id},'2026-11-23',5)`;
    const [svc] = await sql`insert into glow.services(name) values('Учебная услуга') returning id`;
    await sql`insert into glow.service_passports(service_id,product_id,norm_milli) values(${svc.id},${p.id},500)`;
    const [client] = await sql`insert into glow.clients(name) values('Учебная клиентка') returning id`;
    await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at,status) values
      (${client.id},${svc.id},'2026-11-24','10:00','booked'),(${client.id},${svc.id},'2026-11-28','10:00','booked'),
      (${client.id},${svc.id},'2026-11-28','11:00','cancelled'),(${client.id},${svc.id},'2026-11-30','10:00','booked'),
      (${client.id},null,'2026-11-28','12:00','booked')`;
    const forecast = await shoppingList(sql,'2026-11-23');
    assert.equal(forecast.until,'2026-11-29');
    assert.equal(forecast.unknown,1);
    assert.deepEqual([forecast.items[0].availableMilli,forecast.items[0].needMilli,forecast.items[0].buyMilli],[5000,1000,500]);
  });
});
console.log("Прогноз: остаток на дату приёма, отмены, граница воскресенья и незаполненные нормы проверены.");

/** Отдельная локальная БД: здесь действительно есть движения до установки новой схемы. */
if (process.env.STOCK2_MIGRATION_CHECK) {
  const {readFile} = await import("node:fs/promises");
  const database = "test_s_stock2_" + randomUUID().replaceAll("-","");
  const run = (utility,...args) => execFileSync("docker",["compose","--env-file","../infra/.env.local","-f","../infra/compose.yaml",
    "exec","-T","db",utility,"-U","postgres",...args]);
  const psql = input => execFileSync("docker",["compose","--env-file","../infra/.env.local","-f","../infra/compose.yaml",
    "exec","-T","db","psql","-Xq","-v","ON_ERROR_STOP=1","-U","postgres","-d",database],{input,stdio:["pipe","pipe","pipe"]});
  const legacy = (await Promise.all(["cabinets","practice","ledger","clients"].map(name=>readFile("../infra/"+name+".sql","utf8")))).join("\n");
  const upgrade = await readFile("../infra/n2-stock2.sql","utf8");
  run("createdb",database);
  try {
    psql(legacy);
    psql(`begin;
      insert into glow.cabinets default values returning id as cab \\gset
      select set_config('glow.cabinet_id', :'cab', true);
      set local role glow_app;
      insert into glow.products(name,unit) values('Учебный препарат','шприц') returning id as product \\gset
      insert into glow.batches(product_id,series,expires_on,unit_cost_sum) values(:'product','B','2027-11-10',500000) returning id as batch \\gset
      select glow.move_stock(:'batch','2026-11-10',5);
      insert into glow.clients(name) values('Учебная клиентка') returning id as client \\gset
      insert into glow.visits(client_id,visited_on) values(:'client','2026-11-19') returning id as visit \\gset
      select glow.move_stock(:'batch','2026-11-19',-1,:'client',:'visit') as used \\gset
      select glow.reverse_entry('stock',:'used','2026-11-20');
      reset role;
      create table original_movements as select * from glow.stock_movements;
      commit;`);
    psql(upgrade);
    psql(legacy + "\n" + upgrade);
    psql(`do $$ begin
      assert (select count(*)=3 from original_movements) and (select count(*)=3 from glow.stock_movements);
      assert not exists(select from original_movements old left join glow.stock_movements m on m.id=old.id
        where m.id is null or not (to_jsonb(old) <@ to_jsonb(m)) or m.quantity_milli<>old.quantity_delta::bigint*1000
        or m.amount_delta_sum<>old.quantity_delta::bigint*old.unit_cost_sum);
      assert (select (quantity_milli,value_sum)=(5000,2500000) from glow.stock2_balances);
    end $$;`);
    console.log("Миграция поверх старой БД и повтор всего обновления: приход, расход, обратная запись и все исходные поля сохранены.");
  } finally { run("dropdb",database); }
}
