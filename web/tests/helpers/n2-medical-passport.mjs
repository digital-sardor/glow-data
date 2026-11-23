import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { authenticate } from "../local.mjs";
import { withTestCabinet } from "./n2-cabinet.mjs";

export async function checkPassport({ page, user, f, layouts, preview }) {
  const passport = "/medical/passport/" + f.client;
  await page.goto("/cabinet/clients/" + f.client);
  const link = page.getByRole("link", { name: "Паспорт процедур", exact: true });
  if (!(await link.count())) {
    assert.ok(!preview);
    assert.equal((await page.goto(passport)).status(), 404);
    return;
  }
  const service = await user.inCabinet(async (sql) => {
    const [s] =
      await sql`insert into glow.services(name,price_sum) values('Тестовый уход',1000000) returning id`;
    await sql`insert into glow.service_passports(service_id,repeat_from_days,repeat_to_days,after_note)
      values(${s.id},21,28,'Памятка на дату визита')`;
    const [a] = await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
      values(${f.client},${s.id},glow.business_date(),'14:00') returning id`;
    return { id: s.id, a: a.id };
  });
  await page.goto("/cabinet/appointments/" + service.a);
  await page.locator("#finish").getByRole("button", { name: "Завершить", exact: true }).click();
  await page.getByRole("heading", { name: "Приём завершён" }).waitFor();
  await user.inCabinet(async (sql) => {
    const [saved] =
      await sql`select aftercare,(repeat_to-repeat_from) as span from glow.medical_passport_entries where service_id=${service.id}`;
    assert.equal(saved?.aftercare, "Памятка на дату визита");
    assert.equal(saved.span, 7);
    await sql`update glow.service_passports set after_note='Позднейшая памятка', repeat_from_days=30,repeat_to_days=45 where service_id=${service.id}`;
  });
  await page.goto("/cabinet/clients/" + f.client);
  await link.click();
  await page.getByRole("heading", { name: "Паспорт процедур", exact: true }).waitFor();
  await page.getByText("Памятка на дату визита", { exact: false }).first().waitFor();
  const text = await page.locator("main").innerText();
  assert.match(text, /Ревиталь HA · партия B · 1 шприц/);
  assert.doesNotMatch(
    text,
    /Позднейшая памятка|Отметка специалиста|Тестовая запись об аллергии|Наличные|Останется долг/,
  );
  await layouts(page, "main.medical-passport", "passport");
  await page.evaluate(() => {
    window.print = () => {
      window.printCalled = true;
    };
  });
  await page.getByRole("button", { name: "Распечатать" }).click();
  assert.equal(await page.evaluate(() => window.printCalled), true);
  await page.emulateMedia({ media: "print" });
  assert.equal(await page.getByRole("button", { name: "Распечатать" }).isVisible(), false);
  assert.equal(await page.getByRole("heading", { name: "Паспорт процедур" }).isVisible(), true);
  if (process.env.TEST_BROWSER !== "webkit") {
    const dir = process.env.TEST_SCREENSHOT_DIR;
    if (dir) await mkdir(dir, { recursive: true });
    const pdf = await page.pdf({ format: "A4", path: dir ? join(dir, "passport.pdf") : undefined });
    assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  }
  await page.emulateMedia({ media: "screen" });
  await withTestCabinet("medical-print", async (other) => {
    const tab = await page.context().browser().newPage({ baseURL: page.url() });
    try {
      await authenticate(tab, other, false);
      assert.equal((await tab.goto(passport)).status(), 404);
      await other.inCabinet(async (sql) => {
        for (const table of ["medical_health", "medical_face_maps", "medical_passport_entries"]) {
          assert.equal(
            (await sql`select client_id from glow.${sql(table)} where client_id=${f.client}`).length,
            0,
          );
        }
      });
    } finally {
      await tab.close();
    }
  });
  console.log(
    "Паспорт: фактическая партия и расход, памятка на дату визита, повтор, печать и изоляция проверены.",
  );
}
