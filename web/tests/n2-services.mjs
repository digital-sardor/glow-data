// Обычный сервер проверяет реально доступный уровень; для QA-копии со всеми
// флажками U включёнными TEST_SERVICES_PREVIEW=1 требует весь браузерный сценарий.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { checkBookingCatalog } from "./helpers/n2-services-booking.mjs";
import { authenticate, base, browserForTest, doubleSubmit, query } from "./local.mjs";

const path = "/cabinet/settings/services";
const preview = process.env.TEST_SERVICES_PREVIEW === "1";
const shots = process.env.TEST_SCREENSHOT_DIR;
// Прямой переход в тесте выгружает весь документ. В WebKit даём закончиться
// штатной фоновой предзагрузке ссылок до следующего такого перехода.
async function openPage(page, route) {
  await page.waitForLoadState("networkidle");
  return page.goto(route, { waitUntil: "networkidle" });
}
async function layouts(page, key, panel) {
  for (const width of [375, 1440]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate((theme) => localStorage.setItem("glow-theme", theme), theme);
      await page.waitForLoadState("networkidle");
      await page.reload({ waitUntil: "networkidle" });
      await page.locator(`html[data-theme="${theme}"]`).waitFor();
      if (panel) {
        const box = page.locator(panel);
        await box.locator("summary").click();
        await box.scrollIntoViewIfNeeded();
      }
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        key + " / " + width,
      );
      if (shots) {
        await mkdir(shots, { recursive: true });
        await page.screenshot({ animations: "disabled", path: join(shots, `${key}-${width}-${theme}.png`) });
      }
    }
  }
}
await withTestCabinet("services", async (user) => {
  const fixture = await user.inCabinet(async (sql) => {
    const [s] =
      await sql`insert into glow.services (name,price_sum,minutes) values ('Биоревитализация',1200000,60) returning id`;
    const [p] = await sql`insert into glow.products (name,unit) values ('Ревиталь HA','шприц') returning id`;
    const [batch] =
      await sql`insert into glow.batches (product_id,series,expires_on,unit_cost_sum) values (${p.id},'B',glow.business_date()+365,500000) returning id`;
    await sql`select glow.move_stock(${batch.id},glow.business_date()-2,5,null,null)`;
    const [c] = await sql`insert into glow.clients (name) values ('Тестовая Дилноза') returning id`;
    const [prior, apt] = await sql`insert into glow.appointments (client_id,service_id,scheduled_on,scheduled_at)
      values (${c.id},${s.id},glow.business_date()-1,'09:00'),(${c.id},${s.id},glow.business_date(),'10:00') returning id`;
    await sql`select * from glow.close_appointment(${prior.id},gen_random_uuid(),glow.business_date()-1,${s.id},
      1000000,0,${batch.id},1,0,'cash',0,'')`;
    await sql`insert into glow.service_passports(service_id,repeat_from_days,repeat_to_days,product_id,norm_milli) values(${s.id},21,28,${p.id},1000)`;
    return { s: s.id, p: p.id, batch: batch.id, c: c.id, apt: apt.id };
  });
  await withTestCabinet("services-other", async (other) => {
    await other.inCabinet(async (sql) => {
      assert.equal((await sql`select * from glow.service_passports where service_id=${fixture.s}`).length, 0);
      assert.equal(
        (
          await sql`update glow.service_passports set norm_milli=1 where service_id=${fixture.s} returning service_id`
        ).length,
        0,
      );
    });
    await assert.rejects(
      other.inCabinet((sql) => sql`insert into glow.service_passports(service_id) values(${fixture.s})`),
      { code: "23503" },
    );
  });
  const browser = await browserForTest();
  try {
    const page = await browser.newPage({
      baseURL: base.href,
      reducedMotion: "reduce",
      viewport: { width: 375, height: 812 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await authenticate(page, user, false);
    await checkBookingCatalog(page, user);
    await openPage(page, "/cabinet/settings#settings-services");
    const link = page.getByRole("link", { name: "Открыть прайс" });
    if (!(await link.count())) {
      assert.ok(!preview, "В QA-копии должен быть доступен прайс");
      assert.equal((await openPage(page, path)).status(), 404);
      console.log("Услуги: миграция, изоляция и скрытый маршрут проверены.");
      return;
    }
    await link.click();
    await page.waitForURL((url) => url.pathname === path);
    await page.getByRole("heading", { name: "Услуги", exact: true }).waitFor();
    await layouts(page, "catalog");
    await page.getByText("Набор услуг по специализации", { exact: true }).click();
    await page.locator("[name=speciality]").selectOption("injections");
    await page.getByRole("button", { name: "Добавить услуги" }).click();
    await page.getByRole("link", { name: /Мезотерапия/ }).waitFor();
    await page.getByRole("link", { name: /Биоревитализация/ }).click();
    await page.getByLabel("Название услуги").waitFor();
    await layouts(page, "passport");
    if (preview || (await page.locator("[name=passport]").count())) {
      await page.getByLabel("Процедур в курсе").fill("4");
      await page.getByLabel("Интервал в курсе, дней").fill("3");
      await page.getByLabel("Цена одной процедуры в курсе").fill("1000000");
      await page.getByLabel("Перед процедурой", { exact: true }).fill("Взять карту.");
      await page.getByRole("button", { name: "Сохранить услугу" }).click();
      await page.waitForURL((url) => url.pathname === path && !url.search);
      await user.inCabinet(async (sql) => {
        const [p] = await sql`select * from glow.service_passports where service_id=${fixture.s}`;
        assert.equal(p.course_count, 4);
        assert.equal(p.before_note, "Взять карту.");
        assert.equal(p.norm_milli, 1000);
      });
      await openPage(page, "/cabinet/appointments/" + fixture.apt);
      await page.locator("select[name=batch]").waitFor({ state: "attached" });
      assert.equal(await page.locator("select[name=batch]").inputValue(), fixture.batch);
      assert.equal(await page.locator("input[name=price]").inputValue(), "1200000");
      await page.getByRole("button", { name: "Предложить следующий визит" }).click();
      assert.equal(await page.locator("[name=nextWindow]").inputValue(), "custom");
      if (preview || (await page.getByRole("button", { name: "Повторить прошлый приём" }).count())) {
        await page.getByRole("button", { name: "Повторить прошлый приём" }).click();
        assert.equal(await page.locator("input[name=price]").inputValue(), "1000000");
      }
      await layouts(page, "visit");
    }
    let runCourse = preview;
    let runTemplates = preview;
    const pendingRoute = "/cabinet/appointments/";
    let openId = fixture.apt;
    if (!preview) {
      await openPage(page, path + "?service=" + fixture.s);
      const templateTools = await page.locator("#protocols, #timers, #plannedPrices").count();
      await openPage(page, "/cabinet/clients/" + fixture.c);
      const courseAndNote = await page.locator("#service-course, #service-reminder").count();
      await openPage(page, "/cabinet/finances#service-discounts");
      runCourse = courseAndNote === 2 && (await page.locator("#service-discounts").count()) === 1;
      runTemplates = templateTools === 3;
    }
    const editorPath = path + "?service=" + fixture.s;
    if (runTemplates) {
      await openPage(page, editorPath);
      await page.getByText("Поля протокола", { exact: true }).click();
      await page.getByRole("button", { name: "Добавить поле", exact: true }).click();
      await page.getByLabel("Название поля").fill("Оценка результата");
      await page.getByLabel("Тип ответа").selectOption("number");
      await page.getByLabel("Обязательный ответ").check();
      await page.getByRole("button", { name: "Сохранить поля", exact: true }).click();
      await page.waitForURL((url) => url.hash === "#protocols");
      await page.getByText("Таймеры процедуры", { exact: true }).click();
      await page.getByRole("button", { name: "Добавить этап", exact: true }).click();
      await page.getByLabel("Название этапа").fill("Первый этап");
      await page.getByLabel("Минут на этап").fill("1");
      await page.getByRole("button", { name: "Сохранить таймеры", exact: true }).click();
      await page.waitForURL((url) => url.hash === "#timers");
      const { tomorrow } = await user.inCabinet(
        async (sql) => (await sql`select (glow.business_date()+1)::text as tomorrow`)[0],
      );
      await page.getByText("Повышение цены", { exact: true }).click();
      await page.getByLabel("Дата новой цены").fill(tomorrow);
      await page.getByLabel("Новая разовая цена").fill("1500000");
      await page.getByRole("button", { name: "Запланировать повышение" }).click();
      await page.waitForURL((url) => url.hash === "#plannedPrices");
      if (shots) {
        await openPage(page, editorPath);
        await layouts(page, "protocol-builder", "#protocols");
        await layouts(page, "timer-settings", "#timers");
        await layouts(page, "planned-price", "#plannedPrices");
      }
      await user.inCabinet(async (sql) => {
        const [p] = await sql`select glow.service_price_on(${fixture.s},glow.business_date()) as today,
          glow.service_price_on(${fixture.s},glow.business_date()+1) as future`;
        assert.equal(Number(p.today), 1200000);
        assert.equal(Number(p.future), 1500000);
        const [prior] = await sql`select amount_sum from glow.charges where client_id=${fixture.c}`;
        assert.equal(Number(prior.amount_sum), 1000000);
      });
    }
    if (runCourse) {
      const clientPath = "/cabinet/clients/" + fixture.c;
      await user.inCabinet(async sql => {
        await sql`insert into glow.schedule_week (weekday, starts_at, ends_at)
          select i, '09:00', '17:00' from generate_series(0,4) i`;
        await sql`insert into glow.schedule_exceptions (starts_on, ends_on, kind) values
          ('2027-02-05','2027-02-08','vacation'), ('2027-02-12','2027-02-12','off')`;
      });
      await openPage(page, clientPath);
      await page.getByText("Начать курс", { exact: true }).click();
      await page.getByLabel("Дата первой процедуры").fill("2027-02-05");
      await page.getByLabel("Предоплата за курс", { exact: true }).fill("4000000");
      await doubleSubmit(page, page.getByRole("button", { name: "Создать курс", exact: true }), clientPath + "#service-course");
      await page.locator("#service-course").getByText("0 из 4", { exact: true }).waitFor();
      await page.getByText("Вспомнить перед приёмом", { exact: true }).click();
      await page.getByLabel("Напоминание специалисту").fill("Посмотреть фото прошлого визита.");
      await page.locator("#service-reminder").getByRole("button", { name: "Сохранить заметку" }).click();
      await page.waitForURL((url) => url.hash === "#service-reminder");
      const second = await user.inCabinet(async (sql) => {
        const [course] =
          await sql`select plan_id,payment_id from glow.service_courses where client_id=${fixture.c}`;
        const [payment] = await sql`select amount_sum from glow.payments where id=${course.payment_id}`;
        assert.equal(Number(payment.amount_sum), 4000000);
        assert.equal((await sql`select id from glow.payments where client_id=${fixture.c}`).length, 1);
        const steps = await sql`select id,window_from::text as start,window_to::text as end_date
          from glow.plan_steps where plan_id=${course.plan_id} order by position`;
        const expectedDates = ["2027-02-09", "2027-02-15", "2027-02-18", "2027-02-22"];
        assert.deepEqual(steps.map(row => row.start), expectedDates);
        assert.deepEqual(steps.map(row => row.end_date), expectedDates);
        await sql`update glow.appointments set plan_step_id=${steps[0].id} where id=${fixture.apt}`;
        const [next] =
          await sql`insert into glow.appointments(client_id,service_id,plan_step_id,scheduled_on,scheduled_at)
          values(${fixture.c},${fixture.s},${steps[1].id},glow.business_date(),'13:00') returning id`;
        return next.id;
      });
      // После проверки черновика начинаем с настоящей согласованной цены шага курса.
      await page.evaluate((key) => localStorage.removeItem(key), "glow-close-draft:" + fixture.apt);
      await openPage(page, "/cabinet/appointments/" + fixture.apt);
      await page.getByText("Посмотреть фото прошлого визита.", { exact: false }).first().waitFor();
      assert.equal(await page.locator("input[name=price]").inputValue(), "1000000");
      await page.getByText("Изменить услугу или цену", { exact: true }).click();
      await page.getByLabel("Скидка, сум", { exact: true }).fill("100000");
      await page.getByLabel("Причина скидки", { exact: true }).fill("Скидка постоянной клиентке");
      await page.locator("input[name=quantity]").fill("2");
      await page.getByText("Больше нормы на 1 шприц.", { exact: true }).waitFor();
      if (runTemplates) {
        await page.getByRole("button", { name: "Запустить", exact: true }).click();
        await page.getByRole("button", { name: "Пауза", exact: true }).click();
        await page.getByRole("button", { name: "Продолжить", exact: true }).waitFor();
        await page.getByLabel("Оценка результата").fill("ошибка");
        await page.getByRole("button", { name: "Завершить", exact: true }).click();
        await page.getByText("В поле «Оценка результата» нужно число.", { exact: true }).waitFor();
        await user.inCabinet(async (sql) => {
          assert.equal((await sql`select id from glow.visits where appointment_id=${fixture.apt}`).length, 0);
          const [rest] = await sql`select quantity from glow.batch_balances where id=${fixture.batch}`;
          assert.equal(Number(rest.quantity), 4);
        });
        await page.getByLabel("Оценка результата").fill("2");
      }
      await doubleSubmit(page, page.getByRole("button", { name: "Завершить", exact: true }));
      await page.getByText("Скидка постоянной клиентке", { exact: false }).first().waitFor();
      await page.getByText(/Использовано 2 шприц/).waitFor();
      if (runTemplates)
        await page.getByRole("region", { name: "Протокол процедуры" }).getByText("2", { exact: true }).waitFor();
      await openPage(page, "/cabinet/appointments/" + second);
      if (runTemplates) await page.getByLabel("Оценка результата").fill("3");
      await page.getByRole("button", { name: "Завершить", exact: true }).click();
      await page.getByRole("heading", { name: "Приём завершён" }).waitFor();
      await openPage(page, clientPath);
      await page.locator("#service-course").getByText("2 из 4", { exact: true }).waitFor();
      await openPage(page, "/cabinet/finances#service-discounts");
      const summary = page.getByRole("region", { name: "Скидки за месяц", exact: true });
      await summary.waitFor();
      assert.match(await summary.innerText(), /100\s000 сум/);
      console.log("Курс и предоплата при повторе, прогресс 2/4, скидка и перерасход проверены.");
    }
    if (runTemplates && runCourse) {
      // Имя в готовом протоколе сохраняется, даже когда шаблон изменили.
      await openPage(page, editorPath);
      await page.getByText("Поля протокола", { exact: true }).click();
      await page.getByLabel("Название поля").fill("Оценка после процедуры");
      await page.getByRole("button", { name: "Сохранить поля", exact: true }).click();
      await page.waitForURL((url) => url.hash === "#protocols");
      await openPage(page, pendingRoute + fixture.apt);
      await page
        .getByRole("region", { name: "Протокол процедуры" })
        .getByText("Оценка результата", { exact: true })
        .waitFor();

      // Уже вступившая цена, вчерашний тариф, дробная норма и визит без выбранной услуги.
      openId = await user.inCabinet(async (sql) => {
        await sql`insert into glow.service_prices(service_id,effective_on,price_sum) values(${fixture.s},glow.business_date(),1300000)`;
        await sql`update glow.service_passports set norm_milli=300 where service_id=${fixture.s}`;
        const [fresh] =
          await sql`insert into glow.appointments(client_id,scheduled_on,scheduled_at) values(${fixture.c},glow.business_date(),'15:00') returning id`;
        assert.equal(
          Number((await sql`select glow.service_price_on(${fixture.s},glow.business_date()-1) as price`)[0].price),
          1200000,
        );
        return fresh.id;
      });
      await openPage(page, pendingRoute + openId);
      await page.getByLabel("Выбрать услугу из паспорта").selectOption({ label: "Биоревитализация" });
      assert.equal(await page.locator("input[name=price]").inputValue(), "1300000");
      // Когда включён дробный склад, подставляются ровно три десятых.
      if (await page.locator(".stock2-qty").count()) {
        assert.equal(await page.locator("input[name=quantity]").inputValue(), "0,3");
        assert.equal(await page.locator("select[name=batch]").inputValue(), fixture.batch);
      }
      await openPage(page, path);
      assert.match(await page.getByRole("link", { name: /Биоревитализация/ }).innerText(), /1\s300\s000/);
      // Повторяем первый вход только в своём временном кабинете.
      query("delete from glow.profiles where cabinet_id='" + user.id + "'");
      await openPage(page, "/welcome");
      await page.getByLabel("Стартовый прайс").selectOption("devices");
      await page.getByLabel("Ваше имя").fill("Тестовый косметолог");
      await page.getByRole("button", { name: "Открыть кабинет" }).click();
      await page.waitForURL((url) => url.pathname === "/cabinet");
      await user.inCabinet(async (sql) => {
        assert.equal((await sql`select id from glow.services where name='Ультразвуковая чистка'`).length, 1);
        assert.equal((await sql`select id from glow.services where name='Консультация'`).length, 1);
      });
      await withTestCabinet("services-private", async (other) => {
        await other.inCabinet(async (sql) => {
          for (const table of [
            "service_passports",
            "service_templates",
            "service_protocol_results",
            "service_prices",
            "service_courses",
            "service_visit_details",
            "service_client_reminders",
          ]) {
            const [row] =
              await sql`select count(*)::int as seen from glow.${sql(table)} where cabinet_id=${user.id}`;
            assert.equal(row.seen, 0, table);
          }
          const [price] = await sql`select glow.service_price_on(${fixture.s},glow.business_date()) as price`;
          assert.equal(price.price, null);
        });
      });
      // Понижение уровня проверяется сервером даже у уже открытой формы.
      await openPage(page, editorPath);
      await page.getByText("Поля протокола", { exact: true }).click();
      await page.getByLabel("Название поля").fill("Нельзя заменить");
      await user.inCabinet(
        (sql) => sql`insert into glow.cabinet_prefs(key,value) values('cabinet-tier','basic')
        on conflict(cabinet_id,key) do update set value=excluded.value`,
      );
      await page.getByRole("button", { name: "Сохранить поля", exact: true }).click();
      await page.getByText("Эта настройка недоступна в вашем кабинете.", { exact: true }).waitFor();
      await page.waitForLoadState("networkidle");
      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("region", { name: "Паспорт услуги — в Pro" }).waitFor();
      assert.equal(await page.locator("[name=passport], #protocols, #timers, #plannedPrices").count(), 0);
      await user.inCabinet(async (sql) => {
        const [t] = await sql`select fields from glow.service_templates where service_id=${fixture.s}`;
        assert.equal(t.fields[0].label, "Оценка после процедуры");
        await sql`update glow.cabinet_prefs set value='pro' where key='cabinet-tier'`;
      });
    }
    if (runCourse && runTemplates)
      console.log(
        "Протокол с откатом ошибочного закрытия, таймер, смена цены по дате, доступ в Базовой и стартовый прайс проверены.",
      );
    if (process.env.TEST_SERVICES_LAYOUT === "1") {
      const { execFile } = await import("node:child_process");
      const { promisify } = await import("node:util");
      const { stdout } = await promisify(execFile)(process.execPath, ["tests/n2-layout.mjs"], {
        env: {
          ...process.env,
          DEMO_CABINET_EMAIL: user.email,
          DEMO_CABINET_PASSWORD: user.password,
          N2_LAYOUT_PATHS: [
            ...new Set([
              path,
              path + "?service=" + fixture.s,
              pendingRoute + fixture.apt,
              pendingRoute + openId,
              "/cabinet/clients/" + fixture.c,
              "/cabinet/finances#service-discounts",
            ]),
          ].join(","),
        },
      });
      console.log(stdout.trim());
    }
    assert.deepEqual(errors, []);
    console.log(
      "Услуги: прайс, набор, паспорт и доступные действия приёма прошли проверку на 375 и 1440 в обеих темах.",
    );
  } finally {
    await browser.close();
  }
});
