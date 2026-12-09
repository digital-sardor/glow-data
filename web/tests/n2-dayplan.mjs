import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { authenticate, base, browserForTest } from "./local.mjs";

await withTestCabinet("dayplan-stats", async (user) => {
  await user.inCabinet(async (sql) => {
    const [client] = await sql`insert into glow.clients(name) values('Учебная Алия') returning id`;
    const [service] =
      await sql`insert into glow.services(name,price_sum) values('Учебный курс',1000000) returning id`;
    async function visit(day, time) {
      const [a] = await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
        values(${client.id},${service.id},${day},${time}) returning id`;
      await sql`select glow.close_appointment(${a.id},gen_random_uuid(),${day},${service.id},1000000,0,null,0,0,'cash',0,'')`;
    }
    await visit("2025-09-10", "12:00");
    await sql`select glow.record_payment(${client.id},'2025-11-01',2000000,'transfer','receipt',gen_random_uuid())`;
    await visit("2025-11-19", "10:00");
    await visit("2025-11-19", "14:00");
    const [stats] = await sql`select * from glow.dayplan_visit_stats('2025-11-01','2025-11-30')`;
    assert.deepEqual(
      [stats.visits, stats.clients, stats.returners, stats.prepaid, stats.priced, Number(stats.average_check)],
      [2, 1, 1, 1, 2, 1000000],
    );
    const [empty] = await sql`select * from glow.dayplan_visit_stats('2025-08-01','2025-08-31')`;
    assert.deepEqual([empty.clients, empty.prepaid, empty.average_check], [0, 0, null]);
  });
});

const preview = process.env.N2_DAYPLAN_PREVIEW === "1";
// «Ваша неделя», Пульс и Советник выключены по порогу оценки экрана (K, круг 6). Их приёмка — N2_DAYPLAN_INSIGHTS=1
// после включения ключей weekSummary, pulse и advisor.
const insights = preview && process.env.N2_DAYPLAN_INSIGHTS === "1";
const shots = process.env.N2_DAYPLAN_SHOTS;
await withTestCabinet("dayplan", async (user) => {
  const fixture = await user.inCabinet(async (sql) => {
    const [clock] = await sql`select glow.business_date()::text as day`;
    const [client, tomorrow, debt, muted] = await sql`insert into glow.clients(name,phone,contraindications)
      values('Учебная Дилноза','','Учебная пометка'),('Учебная Малика','+998000000001',''),
      ('Учебная Лола','+998000000002',''),('Без напоминаний','','') returning id`;
    await sql`update glow.clients set contact_channel='telegram' where id=${tomorrow.id}`;
    const [s] =
      await sql`insert into glow.services(name,price_sum,minutes) values('Учебная процедура',800000,60) returning id`;
    const [product] = await sql`insert into glow.products(name,unit) values('Учебный раствор','мл') returning id`;
    const [batch] = await sql`insert into glow.batches(product_id,series,expires_on,unit_cost_sum)
      values(${product.id},'Учебная партия',glow.business_date()-1,500000) returning id`;
    await sql`select glow.move_stock(${batch.id},glow.business_date()-10,1)`;
    await sql`insert into glow.service_passports(service_id,product_id,norm_milli) values(${s.id},${product.id},300)`;
    await sql`insert into glow.retention_preferences(client_id,do_not_contact) values(${muted.id},true)`;
    const [visit] = await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
      values(${debt.id},${s.id},glow.business_date()+3,'00:00') returning id`;
    await sql`select glow.close_appointment(${visit.id},gen_random_uuid(),glow.business_date(),${s.id},800000,0,null,0,500000,'cash',0,'')`;
    const [now] = await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
      values(${client.id},${s.id},glow.business_date(),date_trunc('minute',now() at time zone 'Asia/Tashkent')::time) returning id`;
    const [next] = await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
      values(${tomorrow.id},${s.id},glow.business_date()+1,'11:00'),(${muted.id},${s.id},glow.business_date()+1,'09:00') returning id`;
    await sql`insert into glow.agreements(client_id,note,window_from,window_to)
      values(${tomorrow.id},'Проверить будущий срок',glow.business_date()+3,glow.business_date()+5)`;
    return { early: visit.id, date: clock.day, now: now.id, next: next.id, tomorrow: tomorrow.id, service: s.id, debt: debt.id };
  });
  await withTestCabinet("dayplan-other", async (other) => {
    const count = await other.inCabinet(
      (sql) => sql`select count(*)::int as n from glow.appointments where id=${fixture.next}`,
    );
    assert.equal(count[0].n, 0);
    await assert.rejects(
      other.inCabinet(
        (sql) => sql`insert into glow.dayplan_reminders(client_id,appointment_id,scheduled_on,scheduled_at)
      values(${fixture.tomorrow},${fixture.next},glow.business_date()+1,'11:00')`,
      ),
      { code: "23503" },
    );
  });

  const browser = await browserForTest();
  try {
    const context = await browser.newContext({
      baseURL: base.href,
      viewport: { width: 375, height: 812 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    async function settleTheme(theme) {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.evaluate((t) => {
        localStorage.setItem("glow-theme", t);
        document.documentElement.dataset.theme = t;
      }, theme);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        await Promise.allSettled(
          document
            .getAnimations()
            .filter((a) => a.playState === "running" && Number.isFinite(a.effect?.getComputedTiming().endTime))
            .map((a) => a.finished),
        );
      });
      const heading = page.locator("#day-advisor h3").first();
      if (await heading.count()) {
        await page.waitForFunction((t) => {
          const title = document.querySelector("#day-advisor h3");
          const themeInk = getComputedStyle(document.documentElement).getPropertyValue("--ink").trim();
          const reference = document.createElement("span");
          reference.style.color = themeInk;
          document.body.append(reference);
          const expected = getComputedStyle(reference).color;
          reference.remove();
          return (
            document.documentElement.dataset.theme === t && title && getComputedStyle(title).color === expected
          );
        }, theme);
        console.log(`Советник, ${theme}: заголовок ${await heading.evaluate((h) => getComputedStyle(h).color)}.`);
      }
    }
    async function viewportShot(target, name) {
      await target.evaluate((el) => {
        document.activeElement?.blur();
        el.scrollIntoView({ block: "center", behavior: "instant" });
      });
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      await page.screenshot({ path: join(shots, name + ".png") });
    }
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await authenticate(page, user, false);
    // Чистовик (A-003): записи дня раскрыты, а не свёрнуты в строку; то же число — в описании блока.
    assert.match(await page.locator("#day-bookings").innerText(), /Завершено 1 из 2/);
    assert.equal(await page.locator("#day-bookings details").count(), 0, "записи дня не свёрнуты");
    assert.match(await page.getByText("Долги клиентов дня", {exact:true}).locator("..").innerText(), /300\s000/);
    assert.match(await page.locator("#agreements").innerText(), /Сейчас писать некому · скоро 1/);
    assert.equal(await page.locator(".nav-list").getByRole("link", {name:"Сегодня",exact:true}).locator(".count").textContent(), "2");
    const plan = page.locator("#day-plan"),
      close = page.locator("#day-close");
    // «Закрыть день» на «Сегодня» свёрнут в одну кнопку «Проверить день · N из M» (K, 24.11): раскрыть перед проверками.
    const openDayClose = async () => {
      const summary = close.locator(".dayplan-close:not([open]) > summary");
      if (await summary.count()) await summary.click();
    };
    if (preview) {
      await plan.waitFor();
      await close.waitFor();
    }
    if (await plan.count()) {
      assert.match(await plan.innerText(), /Учебная пометка/);
      const openPlan = plan.locator("details > summary");
      if (await openPlan.count()) await openPlan.click();
      if (preview) assert.match(await plan.innerText(), /Учебный раствор/);
      if (await page.locator("#day-counter").count()) {
        assert.match(await page.locator("#day-counter").innerText(), /800\s000/);
        assert.match(await page.locator("#day-counter").innerText(), /1\s600\s000/);
      }
      assert.equal((await plan.locator('a[href="/cabinet/appointments/' + fixture.now + '"]').count()) >= 1, true);
      if (preview) {
        assert.match(await plan.innerText(), /300\s000/);
        const buy = plan.locator(".action-item").filter({ hasText: "Купить" });
        assert.match(await buy.innerText(), /по прошлому приходу/);
        const [cost] = await user.inCabinet(
          (sql) =>
            sql`select case when extract(isodow from glow.business_date())=7 then 150000 else 450000 end as amount`,
        );
        assert.match((await buy.innerText()).replace(/\s/g, ""), new RegExp(String(cost.amount) + "сум"));
      }
    }
    const bell = page.locator(".dayplan-notifications > a"),
      week = page.locator("#day-week");
    if (preview) await bell.waitFor();
    if (insights) await week.waitFor();
    if (await week.count()) {
      assert.match(await week.locator(".fit-full").first().textContent(), /800\s000/);
      await week.locator("#day-milestones summary").click();
      await week.getByText("Первый клиент на приёме", { exact: true }).waitFor();
    }
    if (await bell.count()) {
      await bell.click();
      const sheet = page.getByRole("dialog", { name: "Уведомления" });
      await sheet.getByText("Завтра запись").waitFor();
      assert.equal(await sheet.getByText(/Без напоминаний/).count(), 0);
      if (shots) {
        await mkdir(shots, { recursive: true });
        for (const width of [375, 1440])
          for (const theme of ["light", "dark"]) {
            await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
            await settleTheme(theme);
            await sheet.screenshot({ path: join(shots, `notices-${width}-${theme}.png`) });
          }
      }
      await sheet.getByRole("button", { name: "Отметить показанные прочитанными" }).click();
      await page.waitForFunction(
        () =>
          document.querySelector(".dayplan-notifications > a")?.getAttribute("aria-label") ===
          "Уведомления, новых: 0",
      );
      await page.reload();
      await sheet.waitFor();
      assert.ok((await sheet.getByText("Прочитано", { exact: true }).count()) > 0);
      if (await close.count()) {
        await sheet.getByRole("link", { name: "К напоминанию" }).first().click();
        await page
          .waitForFunction((id) => document.getElementById("reminder-" + id)?.open, fixture.next, {
            timeout: 12000,
          })
          .catch(async (err) => {
            const result = await page.evaluate(
              (id) => ({
                path: location.pathname + location.search,
                hash: location.hash,
                ready: document.readyState,
                visible: !!document.getElementById("reminder-" + id),
                open: document.getElementById("reminder-" + id)?.open,
                heading: document.querySelector("h1")?.textContent,
              }),
              fixture.next,
            );
            throw new Error("Переход из уведомления: " + JSON.stringify(result), { cause: err });
          });
      } else {
        assert.match(
          await sheet.getByRole("link", { name: "К записи" }).first().getAttribute("href"),
          /appointments/,
        );
      }
      await page.goto("/cabinet");
    }
    if (await close.count()) {
      // «Закрыть день» на «Сегодня» свёрнут в одну кнопку «Проверить день · N из M» (K, 24.11).
      await openDayClose();
      assert.match(await close.innerText(), /Незакрытые приёмы · 1/);
      assert.equal(await close.getByText("Без напоминаний", { exact: true }).count(), 0);
      if (shots) {
        await mkdir(shots, { recursive: true });
        for (const width of [375, 1440])
          for (const theme of ["light", "dark"]) {
            await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
            await settleTheme(theme);
            await page.evaluate(
              () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
            );
            const spill = await page.evaluate(() =>
              document.documentElement.scrollWidth <= innerWidth
                ? []
                : [...document.querySelectorAll("body *")]
                    .filter((e) => e.getBoundingClientRect().right > innerWidth + 1)
                    .slice(0, 10)
                    .map((e) => [e.tagName, e.className, Math.round(e.getBoundingClientRect().right)]),
            );
            assert.deepEqual(spill, [], `Ширина ${width}, тема ${theme}`);
            if (await plan.count()) await plan.screenshot({ path: join(shots, `plan-${width}-${theme}.png`) });
            if (await week.count()) await week.screenshot({ path: join(shots, `week-${width}-${theme}.png`) });
            await close.screenshot({ path: join(shots, `close-${width}-${theme}.png`) });
            if (width === 375 && (await plan.count())) {
              await viewportShot(plan.locator(".now-card"), "now-mobile-" + theme);
              await viewportShot(plan.locator(".action-item").first(), "actions-top-mobile-" + theme);
              await viewportShot(plan.locator(".action-item").last(), "actions-bottom-mobile-" + theme);
              await viewportShot(close.locator("#reminder-" + fixture.next), "close-reminder-mobile-" + theme);
            }
          }
      }
      if (process.env.N2_DAYPLAN_LAYOUT === "1") {
        execFileSync(process.execPath, ["tests/n2-layout.mjs"], {
          stdio: "inherit",
          env: {
            ...process.env,
            DEMO_CABINET_EMAIL: user.email,
            DEMO_CABINET_PASSWORD: user.password,
            N2_LAYOUT_PATHS:
              process.env.N2_LAYOUT_PATHS ||
              "/cabinet,/cabinet/analytics?p=12m,/cabinet?open=notifications#day-notifications,/cabinet?open=cash#day-cash,/cabinet?open=milestones#day-milestones",
            N2_LAYOUT_SCOPE: ".dayplan",
          },
        });
      }
      const form = close.locator("#day-cash");
      async function countCash(counted) {
        await openDayClose();
        if (!(await form.evaluate((el) => el.open))) await form.locator("summary").click();
        await form.getByLabel("Наличные на начало дня").fill("0");
        await form.getByLabel("Наличные при пересчёте").fill(String(counted));
        await form.getByRole("button", { name: "Сохранить сверку" }).click();
        await page.waitForFunction(() => !document.querySelector('#day-cash form[aria-busy="true"]'));
        await page.waitForFunction(
          (n) =>
            document
              .querySelector("#day-cash")
              ?.textContent?.replace(/\s/g, "")
              .includes("пересчёте" + n),
          String(counted),
        );
      }
      await countCash(490000);
      await page.reload();
      await openDayClose();
      assert.match(await form.locator("summary").innerText(), /Расхождение −10\s000/);
      assert.equal(await close.locator(".dayplan-close-count").innerText(), "0 из 3");
      await countCash(500000);
      assert.equal(await close.locator(".dayplan-close-count").innerText(), "1 из 3");
      assert.match(await form.locator("summary").innerText(), /Наличные сошлись/);
      const reminder = page.locator("#reminder-" + fixture.next);
      await openDayClose();
      if (!(await reminder.evaluate((el) => el.open))) await reminder.locator("summary").click();
      assert.match(
        await reminder.getByText("Открыть черновик").getAttribute("href"),
        /^(https:\/\/t.me\/|https:\/\/wa.me\/)/,
      );
      await reminder.getByRole("button", { name: "Напоминание обработано" }).click();
      await reminder.waitFor({ state: "detached" });
      await page.reload();
      assert.equal(await reminder.count(), 0);
      await user.inCabinet(async (sql) => {
        await sql`update glow.appointments set scheduled_at='11:30' where id=${fixture.next}`;
        await sql`select glow.close_appointment(${fixture.now},gen_random_uuid(),glow.business_date(),${fixture.service},800000,0,null,0,0,'cash',0,'')`;
      });
      await page.reload();
      await openDayClose();
      await reminder.waitFor();
      await reminder.locator("summary").click();
      await reminder.getByRole("button", { name: "Напоминание обработано" }).click();
      await close.getByText("Всё закрыто. Вечер ваш.").waitFor();
      await user.inCabinet(
        (sql) =>
          sql`select glow.record_payment(${fixture.debt},glow.business_date(),300000,'cash','receipt',gen_random_uuid())`,
      );
      await page.reload();
      assert.equal(await close.getByText("Всё закрыто. Вечер ваш.").count(), 0);
      const [r] = await user.inCabinet(
        (sql) => sql`select (select count(*) from glow.dayplan_reminders)::int as reminders,
        (select count(*) from glow.cash_checks)::int as checks,(select count(*) from glow.payments)::int as payments`,
      );
      assert.deepEqual([r.reminders, r.checks, r.payments], [2, 2, 2]);
      await page.goto("/cabinet/appointments/" + fixture.early);
      await page.getByText(/Позже в погашение долга.*300\s000/).waitFor();
      assert.match(await page.getByTestId("received-now").innerText(), /500\s000.*наличн/i);
      assert.equal(await page.getByTestId("from-advance").count(), 0);
      await page.goto("/cabinet");
    }
    const planVisible = (await plan.count()) > 0;
    await page.goto("/cabinet/analytics");
    // «Аналитика» сама переходит на сохранённый период (?p=…): дождаться, иначе следующий goto прерывается (K, круг 8).
    await page.waitForLoadState("networkidle");
    const pulse = page.locator("#cabinet-pulse"),
      advisor = page.locator("#day-advisor");
    if (insights) {
      await pulse.waitFor();
      await advisor.waitFor();
    }
    if (await pulse.count()) {
      for (const title of ["Вернулись", "Загрузка часов", "С предоплатой", "Долги", "Средний чек"]) {
        await pulse.getByText(title, { exact: true }).waitFor();
      }
      if (shots)
        for (const width of [375, 1440])
          for (const theme of ["light", "dark"]) {
            await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
            await settleTheme(theme);
            if (width === 375 && (await advisor.locator("article").count())) {
              await viewportShot(advisor.locator("article").last(), "advisor-action-mobile-" + theme);
            }
            await pulse.screenshot({ path: join(shots, `pulse-${width}-${theme}.png`) });
            if (await advisor.count())
              await advisor.screenshot({ path: join(shots, `advisor-${width}-${theme}.png`) });
          }
    }
    const otherDate = await user.inCabinet((sql) => sql`select (glow.business_date()+1)::text as tomorrow`);
    await page.goto("/cabinet?day=" + otherDate[0].tomorrow);
    assert.equal(new URL(page.url()).pathname, "/cabinet");
    assert.equal(await close.count(), 0);
    if (insights) {
      await user.inCabinet(async (sql) => {
        await sql`insert into glow.visits(client_id,visited_on) values(${fixture.debt},(glow.business_date()-interval '1 year')::date)`;
        await sql`with added as (
          insert into glow.clients(name) select 'Учебная клиентка '||n from generate_series(1,98) n returning id
        ) insert into glow.visits(client_id,visited_on) select id,glow.business_date() from added`;
      });
      await page.goto("/cabinet#day-milestones");
      await week.getByText("Клиентов побывало в кабинете · 100", { exact: true }).waitFor();
      await week.getByText("Год с первого приёма", { exact: true }).waitFor();
      await withTestCabinet("dayplan-receipts", async (other) => {
        const [r] = await other.inCabinet(
          (sql) => sql`select (select count(*) from glow.dayplan_reads)::int as seen,
          (select count(*) from glow.dayplan_reminders)::int as reminders`,
        );
        assert.deepEqual([r.seen, r.reminders], [0, 0]);
      });
      await page.goto("/cabinet/analytics?p=12m");
      await page.getByRole("button", { name: "Профиль и настройки", exact: true }).click();
      await page
        .getByRole("dialog", { name: "Профиль", exact: true })
        .getByRole("link", { name: "Уведомления" })
        .click();
      await page.getByRole("dialog", { name: "Уведомления", exact: true }).waitFor();
      await user.inCabinet(
        (sql) => sql`insert into glow.cabinet_prefs(key,value) values('cabinet-tier','basic')
        on conflict(cabinet_id,key) do update set value='basic'`,
      );
      await page.goto("/cabinet");
      await close.waitFor();
      assert.equal(await plan.count(), 0);
      assert.equal(await bell.count(), 0);
      assert.equal(await week.count(), 0);
      await page.locator('section[aria-label="План дня — в Pro"]').waitFor();
    }
    assert.deepEqual(errors, []);
    console.log(
      `План дня: изоляция проверена; рабочие экраны — ${planVisible ? "видны" : "скрыты реестром"}. Проверка пройдена.`,
    );
  } finally {
    await browser.close();
  }
});
