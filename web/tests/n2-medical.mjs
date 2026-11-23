// TEST_MEDICAL_PREVIEW=1 требует открытых функций в отдельной локальной сборке.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { checkPassport } from "./helpers/n2-medical-passport.mjs";
import { checkPhotos } from "./helpers/n2-medical-photos.mjs";
import { audit } from "./n2-layout.mjs";
import { authenticate, base, browserForTest } from "./local.mjs";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";

const preview = process.env.TEST_MEDICAL_PREVIEW === "1";
const shots = process.env.TEST_SCREENSHOT_DIR;
async function panel(page, id) {
  if (id === "medical-camera") {
    const after = page.getByText("Добавить фото после приёма", { exact: true });
    if (await after.isVisible() && !await page.getByRole("button", { name: "По ракурсам", exact: true }).isVisible()) await after.click();
    await page.getByRole("button", { name: "По ракурсам", exact: true }).click();
  }
  const box = page.locator("#" + id);
  if (new URL(page.url()).hash === "#" + id) {
    await page.locator("#" + id + "[open]").waitFor();
  } else {
    await page.waitForLoadState("networkidle");
    if (!(await box.evaluate((el) => el.open))) await box.locator(":scope > summary").click();
  }
  return box;
}
async function layouts(page, selector, name) {
  await page.waitForLoadState("networkidle");
  const el = page.locator(selector);
  await el.waitFor({ state: "visible" });
  for (const width of process.env.TEST_MEDICAL_LAYOUT === "1" ? [375, 440, 768, 1440] : [375, 1440]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate((theme) => (document.documentElement.dataset.theme = theme), theme);
      await el.scrollIntoViewIfNeeded();
      await page.waitForTimeout(150); // Смена темы и пересчёт размеров, как у общего стража.
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        name + " / " + width,
      );
      if (process.env.TEST_MEDICAL_LAYOUT === "1") {
        const issues = await page.evaluate(audit, { touch: width < 1024, scope: selector });
        assert.deepEqual(issues, [], name + " / " + width + " / " + theme + ": " + JSON.stringify(issues));
      }
      if (shots) {
        await mkdir(shots, { recursive: true });
        await el.screenshot({
          path: join(shots, name + "-" + width + "-" + theme + ".png"),
          animations: "disabled",
        });
      }
    }
  }
}
async function fixture(sql) {
  const [s] =
    await sql`insert into glow.services(name,price_sum) values('Биоревитализация',1000000) returning id`;
  const [c] =
    await sql`insert into glow.clients(name,contraindications) values('Тестовая Дилноза','Прежняя отметка') returning id`;
  const [p] = await sql`insert into glow.products(name,unit) values('Ревиталь HA','шприц') returning id`;
  const [b] = await sql`insert into glow.batches(product_id,series,expires_on,unit_cost_sum)
    values(${p.id},'B',glow.business_date()+365,500000) returning id`;
  await sql`select glow.move_stock(${b.id},glow.business_date()-3,5,null,null)`;
  const [prior, a] = await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
    values(${c.id},${s.id},glow.business_date()-1,'09:00'),(${c.id},${s.id},glow.business_date(),'10:00') returning id`;
  const [plan] =
    await sql`insert into glow.plans(client_id,name) values(${c.id},'Тестовый курс') returning id`;
  const steps = await sql`insert into glow.plan_steps(client_id,plan_id,service_id,position,status)
    values(${c.id},${plan.id},${s.id},1,'booked'),(${c.id},${plan.id},${s.id},2,'booked') returning id,position`;
  for (const step of steps)
    await sql`update glow.appointments set plan_step_id=${step.id} where id=${step.position === 1 ? prior.id : a.id}`;
  await sql`select * from glow.close_appointment(${prior.id},gen_random_uuid(),glow.business_date()-1,${s.id},1000000,0,${b.id},1,0,'cash',0,'')`;
  return { client: c.id, apt: a.id, prior: prior.id, product: p.id, service: s.id, plan: plan.id };
}
await withTestCabinet("medical", async (user) => {
  const f = await user.inCabinet(fixture);
  const card = "/cabinet/clients/" + f.client,
    appointment = "/cabinet/appointments/" + f.apt;
  await withTestCabinet("medical-other", async (other) => {
    await assert.rejects(
      other.inCabinet((sql) => sql`insert into glow.medical_health(client_id) values(${f.client})`),
      { code: "23503" },
    );
    const hidden = await other.inCabinet((sql) => sql`select id from glow.clients where id=${f.client}`);
    assert.equal(hidden.length, 0);
  });
  const browser = await browserForTest();
  try {
    const page = await browser.newPage({
      baseURL: base.href,
      viewport: { width: 375, height: 812 },
      reducedMotion: "reduce",
      locale: "ru-RU",
    });
    await authenticate(page, user, false);
    await page.goto(card);
    if (!(await page.locator("#medical-health").count())) {
      assert.ok(!preview, "Анкета должна быть доступна в проверочной копии");
      console.log("Анкета скрыта реестром. Изоляция базы проверена.");
    } else {
      let health = await panel(page, "medical-health");
      assert.equal(await health.getByLabel("Противопоказания по анкете").inputValue(), "Прежняя отметка");
      await health.getByLabel("Аллергии", { exact: true }).fill("Тестовая запись об аллергии");
      await health.getByLabel("Противопоказания по анкете").fill("Отметка специалиста");
      await health.getByRole("button", { name: "Сохранить анкету" }).click();
      await page.waitForURL((url) => url.hash === "#medical-health");
      await page.getByText("Аллергии. Тестовая запись об аллергии").waitFor();
      await page.goto(appointment);
      await page.getByText("Аллергии · Тестовая запись об аллергии").waitFor();
      await page.getByText("Отметка специалиста", { exact: false }).first().waitFor();
      await layouts(page, "[data-medical=warning]", "warning");
      await page.goto(card);
      health = await panel(page, "medical-health");
      const observations = health.locator("summary").filter({ hasText: "Наблюдения по партиям" });
      if (await observations.count()) {
        await observations.click();
        await health.getByLabel("Что наблюдали").fill("Тестовое наблюдение");
        await health.getByRole("button", { name: "Записать наблюдение" }).click();
        await page.waitForURL((url) => url.hash === "#medical-health");
        const notes = await user.inCabinet((sql) => sql`select note from glow.stock2_reactions`);
        assert.deepEqual(
          notes.map((n) => n.note),
          ["Тестовое наблюдение"],
        );
      }
      await layouts(page, "#medical-health", "health");
    }
    await page.goto("/cabinet/appointments/" + f.prior);
    if (await page.locator("#medical-face").count()) {
      const old = await panel(page, "medical-face");
      await old.getByLabel("Лоб", { exact: true }).fill("2");
      await old.getByRole("button", { name: "Сохранить карту" }).click();
      await old.getByText("Сумма по зонам больше расхода на приёме.").waitFor();
      await old.getByLabel("Лоб", { exact: true }).fill("0,3");
      await old.getByRole("button", { name: "Сохранить карту" }).click();
      await page.waitForURL((url) => url.hash === "#medical-face");
      await page.goto(appointment);
      let face = await panel(page, "medical-face");
      await face.getByText("Прошлый раз · 0,3 шприца").waitFor();
      await face.getByLabel("Правая щека", { exact: true }).fill("0,125");
      await face.getByRole("button", { name: "Сохранить карту" }).click();
      await page.waitForURL((url) => url.hash === "#medical-face");
      await page.reload();
      face = await panel(page, "medical-face");
      assert.equal(await face.getByLabel("Правая щека", { exact: true }).inputValue(), "0,125");
      await face.locator("svg text").filter({ hasText: "0,125" }).waitFor();
      await layouts(page, "#medical-face", "face");
      const [map] = await user.inCabinet(
        (sql) => sql`select amounts from glow.medical_face_maps where appointment_id=${f.apt}`,
      );
      assert.deepEqual(map.amounts, [0, 125, 0, 0, 0, 0]);
      console.log("Карта: дробные количества, лимит фактического расхода и предыдущая карта проверены.");
    } else assert.ok(!preview, "Карта должна быть доступна в проверочной копии");
    await checkPhotos({ page, user, f, layouts, panel, preview });
    await checkPassport({ page, user, f, layouts, preview });
    if (preview) {
      await user.inCabinet(
        (sql) => sql`insert into glow.cabinet_prefs(key,value) values ('cabinet-tier','basic')
        on conflict(cabinet_id,key) do update set value=excluded.value`,
      );
      await page.goto(card);
      await page.locator("#medical-health").waitFor();
      assert.equal(await page.locator("#medical-progress").count(), 0);
      await page.getByText("Завершённых приёмов в паспорте").waitFor();
      await page.getByText("Снимков в истории клиентки").waitFor();
      await page.goto(appointment);
      assert.equal(await page.locator("#medical-face,#medical-camera").count(), 0);
      await page.getByText("Отмеченных зон на приёме").waitFor();
      assert.equal((await page.goto("/medical/passport/" + f.client)).status(), 404);
      assert.equal((await page.goto("/medical/show/" + f.client + "?course=" + f.plan)).status(), 404);
    }
    console.log("Проверка доступных функций M завершена.");
  } finally {
    await browser.close();
  }
});
