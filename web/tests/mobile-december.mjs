import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { authenticate, base, browserForTest } from "./local.mjs";

const screenshots = process.env.TEST_SCREENSHOT_DIR;
const phase = process.env.TEST_SCREENSHOT_PHASE || "after";
if (screenshots) await mkdir(screenshots, { recursive: true });

await withTestCabinet("mobile-december", async user => {
  const fixture = await user.inCabinet(async sql => {
    const [{ id: client }] = await sql`insert into glow.clients(name) values ('Дилноза') returning id`;
    const [{ id: waiting }] = await sql`insert into glow.clients(name,phone) values ('Учебная клиентка','+998 00 000 00 00') returning id`;
    const [{ id: service }] = await sql`insert into glow.services(name,price_sum)
      values ('Процедура курса',1000000) returning id`;
    const [{ id: product }] = await sql`insert into glow.products(name,unit)
      values ('Препарат курса','шприц') returning id`;
    const [{ id: batch }] = await sql`insert into glow.batches(product_id,series,unit_cost_sum,expires_on)
      values (${product},'B',500000,glow.business_date()+365) returning id`;
    await sql`select glow.move_stock(${batch},glow.business_date(),5)`;
    const [{ id: finished }] = await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
      values(${client},${service},glow.business_date(),'00:00') returning id`;
    await sql`select glow.close_appointment(${finished},gen_random_uuid(),glow.business_date(),
      ${service},1000000,0,${batch},1,1000000,'cash',0,'')`;
    const [{ id: vial }] = await sql`select glow.stock2_open(${batch},glow.business_date(),2,1000,gen_random_uuid()) id`;
    await sql`select glow.stock2_loss(${vial},1000,'Учебная потеря',gen_random_uuid())`;
    const [appointment] = await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at,duration_minutes)
      values(${waiting},${service},glow.business_date(),
        least('17:00'::time, '00:00'::time + greatest(interval '0', date_trunc('minute',now() at time zone 'Asia/Tashkent')::time - time '02:00')),
        1) returning id,scheduled_on::text as day`;
    return appointment;
  });
  const browser = await browserForTest();
  try {
    const page = await browser.newPage({ baseURL: base.href,
      viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: "ru-RU", colorScheme: "light" });
    await authenticate(page, user, false);
    const checks = [];
    async function capture(name, part) {
      if (!screenshots) return;
      await page.evaluate(() => document.fonts.ready.then(() => {}));
      if (part) await part.scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(screenshots, `${name}-${phase}.png`), animations: "disabled" });
    }
    await page.locator("#day-plan").waitFor();
    await capture("today");
    const notice = page.getByText("Есть незакрытые приёмы", { exact: true });
    checks.push([await notice.count(), 1, "напоминание о незакрытом приёме"]);
    if (await notice.count()) {
      const action = page.getByRole("link", { name: "Закрыть приём", exact: true });
      checks.push([await action.getAttribute("href"), "/cabinet/appointments/" + fixture.id, "ссылка открывает приём"]);
    }

    // Keep the due chip visible even when the current sample has no due segment members.
    await page.goto("/cabinet/clients?seg=due");
    const search = page.getByRole("searchbox", { name: "Поиск клиента" });
    await search.waitFor();
    await capture("clients");
    const widths = await search.evaluate(input => {
      const style = getComputedStyle(input), canvas = document.createElement("canvas").getContext("2d");
      canvas.font = `${style.fontSize} ${style.fontFamily}`;
      const text = canvas.measureText(input.placeholder).width;
      return { fits: input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) >= text,
        width: document.documentElement.scrollWidth };
    });
    checks.push([widths.fits, true, "подсказка поиска помещается"], [widths.width, 375, "страница не прокручивается вбок"]);
    const segments = page.getByRole("group", { name: "Сегменты" });
    checks.push([await segments.evaluate(row => {
      const box = row.getBoundingClientRect();
      return [...row.querySelectorAll("button")].every(chip => chip.getBoundingClientRect().right <= box.right + 1)
        && getComputedStyle(row).maskImage === "none";
    }), true, "чипы целиком видны"]);

    await page.goto(`/cabinet/finances?p=custom&from=${fixture.day}&to=${fixture.day}&cmp=off`);
    await page.getByTestId("stock-losses").waitFor();
    await capture("finances", page.getByText("После препаратов, до общих расходов", { exact: true }));
    const costs = page.getByTestId("costs").locator("..");
    checks.push([await costs.getByText(/Списания препаратов/).count(), 1, "состав плитки подписан"]);
    checks.push([(await page.getByTestId("costs").innerText()).replace(/\s/g, ""), "1000000сум", "списание на приём и потеря входят в итог"]);
    checks.push([(await page.getByTestId("after-costs").textContent()).replace(/\s/g, ""), "0сум", "расчёт после потерь совпадает"]);
    const bad = checks.filter(([actual, expected]) => actual !== expected).map(([actual, expected, message]) => ({ message, actual, expected }));
    assert.deepEqual(bad, []);
    console.log("375 px: поиск и сегменты, незакрытый приём и состав финансовой плитки проверены.");
  } finally {
    await browser.close();
  }
});
