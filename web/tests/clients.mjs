// Блок «Клиенты» (чат K, D-034): виды, сегменты, фильтры, поиск, метки, заметки и изоляция новых данных.
// Часть 1 — на демо-кабинете (если он загружен): счётчики сегментов и видов сверяются с базой независимым расчётом.
// Часть 2 — на двух свежих тестовых кабинетах: новые поля, метки нескольким, заметки, чужой кабинет их не видит.
import assert from "node:assert/strict";
import { openTestPage, authenticate, base, browserForTest, checkMobile, cleanCabinet, credentials, mobileContext, query } from "./local.mjs";
import { withDemoCabinet } from "./helpers/n2-layout-fixture.mjs";

const browser = await browserForTest();
const users = [credentials("clients-a"), credentials("clients-b")];
const errors = [];
const days = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** Независимый расчёт статуса по сырым данным базы — повторяет правило из lib/clients.ts словами, а не кодом. */
function expectedStatus(row, today) {
  const visits = Number(row.visits);
  const interval = visits >= 2 ? Math.round(days(row.first, row.last) / (visits - 1)) : null;
  const rhythm = Math.max(14, interval ?? 45);
  const since = row.last ? days(row.last, today) : null;
  if (row.course === "t") return "course";
  // «Новый» (D-043): первый визит в последние 30 дней или визитов ещё не было.
  if (visits === 0 || days(row.first, today) <= 29) return "new";
  if (row.booked === "t") return "regular";
  if (since > Math.max(120, rhythm * 3)) return "lost";
  if (since >= rhythm + Math.max(7, Math.round(rhythm / 4))) return "due";
  return "regular";
}

try {
  /* ---------- 1. Демо-кабинет: сегменты, сводка и виды против базы ---------- */
  await withDemoCabinet("clients", async (user, demo) => {
    const today = query("select glow.business_date();");
    const rows = query(`select c.id, c.name,
        (select count(*) from glow.visits v where v.client_id = c.id),
        (select min(visited_on) from glow.visits v where v.client_id = c.id),
        (select max(visited_on) from glow.visits v where v.client_id = c.id),
        exists (select from glow.plans p join glow.plan_steps s on s.plan_id = p.id where p.client_id = c.id and p.status = 'active'
          group by p.id having count(*) filter (where s.status = 'done') < count(*) filter (where s.status <> 'declined')),
        exists (select from glow.appointments a where a.client_id = c.id and a.scheduled_on >= glow.business_date()
          and not exists (select from glow.visits x where x.appointment_id = a.id)),
        (select coalesce(sum(case when kind = 'receipt' then amount_sum else -amount_sum end), 0) from glow.payments p where p.client_id = c.id)
          - (select coalesce(sum(amount_sum), 0) from glow.charges k where k.client_id = c.id),
        c.birthday, array_to_string(c.tags, ','),
        exists (select from glow.visits x where x.client_id = c.id
          and exists (select from glow.photos p where p.visit_id = x.id and p.kind = 'before' and p.uploaded_at is not null)
          and exists (select from glow.photos p where p.visit_id = x.id and p.kind = 'after' and p.uploaded_at is not null))
      from glow.clients c where c.cabinet_id = '${demo}' order by c.name;`).split("\n").map(line => {
      const [id, name, visits, first, last, course, booked, balance, birthday, tags, pair] = line.split("|");
      return { id, name, visits, first, last, course, booked, balance: Number(balance), birthday, tags: tags ? tags.split(",") : [], pair };
    });
    const birthdayIn = birthday => {
      if (!birthday) return null;
      const year = Number(today.slice(0, 4));
      const at = y => `${y}-${birthday.slice(5) === "02-29" && y % 4 ? "02-28" : birthday.slice(5)}`;
      const d = days(today, at(year));
      return d >= 0 ? d : days(today, at(year + 1));
    };
    const statuses = rows.map(row => expectedStatus(row, today));
    const expected = {
      all: rows.length,
      new: rows.filter(r => r.first && days(r.first, today) <= 29).length, course: statuses.filter(s => s === "course").length,
      regular: statuses.filter(s => s === "regular").length, due: statuses.filter(s => s === "due").length,
      lost: statuses.filter(s => s === "lost").length,
      debt: rows.filter(r => r.balance < 0).length, advance: rows.filter(r => r.balance > 0).length,
      booked: rows.filter(r => r.booked === "t").length,
      birthday: rows.filter(r => { const d = birthdayIn(r.birthday); return d !== null && d <= 14; }).length,
    };
    assert.equal(rows.length, 35, "в демо-кабинете 35 клиентов");
    assert.equal(statuses.filter(s => s === "new").length + expected.course + expected.regular + expected.due + expected.lost, rows.length, "каждый клиент ровно в одном статусе");

    const context = await browser.newContext({ baseURL: base.href, viewport: { width: 1440, height: 900 }, locale: "ru-RU", timezoneId: "Asia/Tashkent" });
    const page = await context.newPage();
    page.on("pageerror", error => errors.push(error.message));
    await authenticate(page, user, false);
    await page.evaluate(() => localStorage.removeItem("glow.clients.view"));
    await openTestPage(page, "/cabinet/clients");
    const region = page.getByRole("region", { name: "Все клиенты" });
    await region.getByRole("listitem").first().waitFor();

    // Счётчики сегментов. Пустой сегмент не показывается (кроме «Все»).
    for (const [seg, count] of Object.entries(expected)) {
      const chip = page.locator(`.cl-segments .chip[data-seg="${seg}"]`);
      if (count === 0 && seg !== "all") assert.equal(await chip.count(), 0, `сегмент ${seg} пустой и скрыт`);
      else assert.equal(await chip.locator(".count").innerText(), String(count), `сегмент ${seg}`);
    }
    // Сегмент на деле: «Должники» — ровно клиенты с долгом.
    await page.locator('.cl-segments .chip[data-seg="debt"]').click();
    assert.equal(await region.getByRole("listitem").count(), expected.debt, "в сегменте «Должники» те же клиенты");
    const debtors = rows.filter(r => r.balance < 0).sort((a, b) => a.balance - b.balance);
    assert.equal(await region.getByRole("listitem").first().getByRole("link").getAttribute("aria-label"), debtors[0].name, "самый большой долг — первым");
    assert.match(page.url(), /seg=debt/, "сегмент хранится в адресе");
    await page.locator('.cl-segments .chip[data-seg="all"]').click();

    // Сводка: «Всего клиентов».
    assert.equal(await page.locator(".cl-pulse-tile").first().locator(".cl-pulse-value").innerText(), String(rows.length));

    // Сверяем обе 30-дневные группы с исходными датами, независимо от SQL сводки.
    const visitsByAge = query(`select client_id,visited_on from glow.visits where cabinet_id='${demo}'`)
      .split("\n").map(line=>line.split("|"));
    const cards=page.locator(".cl-pulse-tile");
    for(const start of [0,30]){
      const visiting=new Set(visitsByAge.filter(([,day])=>days(day,today)>=start && days(day,today)<start+30).map(([id])=>id));
      const fresh=rows.filter(row=>row.first && days(row.first,today)>=start && days(row.first,today)<start+30).length;
      const returning=rows.filter(row=>row.first && days(row.first,today)>=start+30 && visiting.has(row.id)).length;
      for(const [index,n] of [[1,fresh],[2,returning]]){
        const text=await cards.nth(index).locator(start?".cl-pulse-note":".cl-pulse-value").textContent();
        assert.equal(text.trim(),start?"до этого "+n:String(n));
      }
    }
    const avg=query(`select round(sum(k.amount_sum)::numeric/count(distinct v.id)) from glow.visits v
      join glow.charges k on k.visit_id=v.id where v.cabinet_id='${demo}' and v.visited_on between glow.business_date()-29 and glow.business_date()`);
    assert.equal((await cards.nth(3).locator(".fit-full").textContent()).replace(/\D/g,""),avg);

    // Поиск: латиница, цифры телефона, метка.
    const search = page.getByLabel("Поиск клиента");
    await search.fill("Dilnoza");
    await region.getByRole("link", { name: "Дилноза Юсупова", exact: true }).waitFor();
    await region.getByRole("listitem").nth(1).waitFor({ state: "detached" });
    assert.equal(await region.getByRole("listitem").count(), 1, "латиницей находится одна Дилноза");
    await search.fill("555-01-01");
    await region.getByRole("link", { name: "Дилноза Юсупова", exact: true }).waitFor();
    const tag = "Чувствительная кожа";
    await search.fill("чувствительная");
    await page.waitForTimeout(150);
    assert.equal(await region.getByRole("listitem").count(), rows.filter(r => r.tags.includes(tag)).length, "поиск по метке");
    await search.fill("");

    // Фильтр по метке через лист «Фильтры».
    await page.getByRole("button", { name: "Фильтры" }).click();
    const sheet = page.getByRole("dialog", { name: "Фильтры" });
    await sheet.getByRole("button", { name: tag, exact: true }).click();
    await sheet.getByRole("button", { name: /^Показать/ }).click();
    await page.waitForTimeout(250);
    assert.equal(await region.getByRole("listitem").count(), rows.filter(r => r.tags.includes(tag)).length, "фильтр по метке");
    assert.match(decodeURIComponent(page.url().replace(/\+/g, " ")), new RegExp(`tag=${tag}`), "фильтр хранится в адресе");
    await page.getByRole("button", { name: "Сбросить всё" }).click();

    // Виды: таблица, доска, галерея — и выбор вида помнится на устройстве.
    await page.locator(".cl-views").getByRole("button", { name: "Таблица" }).click();
    assert.equal(await page.locator("table.cl-table tbody tr:not(.cl-tr-group)").count(), rows.length, "таблица: все клиенты");
    await page.locator(".cl-views").getByRole("button", { name: "Доска" }).click();
    assert.equal(await page.locator(".cl-lane").count(), 5, "доска: пять статусов");
    assert.equal(await page.locator(".cl-bcard").count(), rows.length, "доска: все клиенты по колонкам");
    for (const status of ["new", "course", "regular", "due", "lost"])
      assert.equal(await page.locator(`.cl-lane[data-status="${status}"] .cl-bcard`).count(), statuses.filter(s => s === status).length, `доска: ${status}`);
    await page.locator(".cl-views").getByRole("button", { name: "До и после" }).click();
    assert.equal(await page.locator(".cl-gcard").count(), rows.filter(r => r.pair === "t").length, "галерея: клиенты с парой фото");
    await openTestPage(page, "/cabinet/clients");
    await page.locator(".cl-gcard").first().waitFor();
    assert.equal(await page.locator(".cl-views [aria-pressed=true]").innerText(), "До и после", "вид запомнился на устройстве");
    await page.locator(".cl-views").getByRole("button", { name: "Карточки" }).click();

    // Быстрый просмотр справа на ноутбуке: первое нажатие показывает, второе открывает карточку.
    await region.getByRole("link", { name: "Дилноза Юсупова", exact: true }).click();
    const peek = page.getByRole("complementary", { name: "Клиент: Дилноза Юсупова" });
    await peek.getByText("Противопоказания.").waitFor();
    await peek.getByRole("link", { name: "Открыть карточку" }).click();
    await page.getByRole("heading", { name: "Дилноза Юсупова", exact: true }).waitFor();
    await page.getByRole("region", { name: "Главные числа клиента" }).or(page.locator(".cl-numbers")).first().waitFor();
    await page.getByText("Курс биоревитализации: сделано 3 из 4", { exact: false }).waitFor();
    await page.getByRole("tab", { name: /История/ }).click();
    await page.locator(".cl-tl-chips").getByRole("button", { name: /Деньги/ }).click();
    assert.ok(await page.locator(".cl-tl-item[data-kind=money]:visible").count() > 0, "в ленте видны деньги");
    assert.equal(await page.locator(".cl-tl-item[data-kind=visit]:visible").count(), 0, "приёмы скрыты фильтром");
    await page.getByRole("tab", { name: /Фото/ }).click();
    const curtain = page.locator(".cl-ba-range:visible").first();
    await curtain.fill("20");
    assert.equal(await curtain.getAttribute("aria-valuetext"), "До — 20%", "шторка двигается");
    await context.close();
    console.log(`PASS: демо-кабинет — ${Object.entries(expected).map(([k, v]) => `${k} ${v}`).join(", ")}; виды, поиск, фильтр, просмотр, лента, шторка.`);
  });

  /* ---------- 2. Свежий кабинет: новые поля, метки нескольким, заметки ---------- */
  const context = await mobileContext(browser);
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", error => errors.push(error.message));
  await authenticate(page, users[0]);
  await page.getByRole("link", { name: "Клиенты", exact: true }).click();
  await page.getByRole("link", { name: "Новый клиент" }).click();
  await page.getByLabel("Имя клиента").fill("Севара Вымышленная");
  await page.getByLabel("Телефон", { exact: true }).fill("+998 90 555-77-01");
  await page.getByText("Ещё о клиенте: противопоказания, день рождения, метки, заметки").click();
  await page.getByLabel("День рождения").fill("1990-12-01");
  await page.getByLabel("Как удобнее связаться").selectOption("whatsapp");
  await page.getByRole("combobox", { name: "Метки" }).fill("VIP");
  await page.getByRole("combobox", { name: "Метки" }).press("Enter");
  await page.getByRole("combobox", { name: "Метки" }).fill("Утро, без игл");
  await page.getByRole("combobox", { name: "Метки" }).press("Enter");
  await page.getByRole("button", { name: "Добавить клиента" }).click();
  await page.getByRole("heading", { name: "Севара Вымышленная", exact: true }).waitFor();
  const clientA = page.url().split("/").pop().split(/[?#]/)[0];
  assert.equal(query(`select array_to_string(tags, '|') || ';' || birthday || ';' || contact_channel from glow.clients where id = '${clientA}';`),
    "VIP|Утро без игл;1990-12-01;whatsapp", "метки, день рождения и способ связи сохранены (запятая внутри метки убрана)");
  await page.locator(".cl-card-meta").getByText("VIP", { exact: true }).waitFor();
  const contacts = page.locator("#profile");
  if (!await contacts.getByRole("link", { name: "WhatsApp" }).isVisible()) {
    await contacts.locator(":scope > summary").click();
  }
  await contacts.getByRole("link", { name: "WhatsApp" }).waitFor();
  assert.equal(await contacts.getByRole("link", { name: "WhatsApp" }).getAttribute("href"), "https://wa.me/998905557701");

  // Заметка с закреплением.
  if (!await page.getByLabel("Текст заметки").isVisible()) {
    await page.locator("#notes summary").filter({ hasText: /^Заметка$/ }).click();
  }
  await page.getByLabel("Текст заметки").fill("Вымышленная заметка: любит вечернее время");
  await page.getByLabel("Закрепить сверху").check();
  await page.getByRole("button", { name: "Сохранить заметку" }).click();
  await page.locator(".cl-notes li[data-pinned]").filter({ hasText: "любит вечернее время" }).waitFor();
  await page.getByRole("button", { name: "Открепить" }).click();
  await page.locator(".cl-notes li:not([data-pinned])").filter({ hasText: "любит вечернее время" }).waitFor();
  assert.equal(query(`select pinned from glow.client_notes where client_id = '${clientA}';`), "f");
  await checkMobile(page, "clients-card-440");

  // Второй клиент и метка обоим через «Выбрать».
  await page.getByRole("link", { name: "Клиенты", exact: true }).click();
  await page.getByRole("link", { name: "Новый клиент" }).click();
  await page.getByLabel("Имя клиента").fill("Мадина Вымышленная");
  await page.getByRole("button", { name: "Добавить клиента" }).click();
  await page.getByRole("heading", { name: "Мадина Вымышленная", exact: true }).waitFor();
  await page.getByRole("link", { name: "Клиенты", exact: true }).click();
  const region = page.getByRole("region", { name: "Все клиенты" });
  await page.getByLabel("Поиск клиента").fill("Sevara");
  await region.getByRole("link", { name: "Севара Вымышленная", exact: true }).waitFor();
  await page.getByLabel("Поиск клиента").fill("");
  await page.getByRole("button", { name: "Выбрать несколько" }).click();
  await region.getByRole("link", { name: "Севара Вымышленная", exact: true }).click();
  await region.getByRole("link", { name: "Мадина Вымышленная", exact: true }).click();
  await page.getByRole("region", { name: "Действия с выбранными" }).getByText(/^Выбрано 2 из /).waitFor();
  await page.getByRole("region", { name: "Действия с выбранными" }).getByRole("button", { name: "Метка" }).click();
  const tagSheet = page.getByRole("dialog", { name: /Метка для 2 клиентов/ });
  await tagSheet.getByLabel("Метка", { exact: true }).fill("Курс весной");
  await tagSheet.getByRole("button", { name: "Поставить метку" }).click();
  await page.waitForFunction(() => !document.querySelector(".sheet-layer"));
  await page.waitForTimeout(300);
  assert.equal(query(`select count(*) from glow.clients c join glow.accounts a on a.cabinet_id = c.cabinet_id
    where a.email = '${users[0].email}' and 'Курс весной' = any(c.tags);`), "2", "метка поставлена обоим");
  await openTestPage(page, "/cabinet/clients?tag=" + encodeURIComponent("Курс весной"));
  await region.getByRole("link", { name: "Мадина Вымышленная", exact: true }).waitFor();
  assert.equal(await region.getByRole("listitem").count(), 2, "фильтр по метке из адреса");
  await checkMobile(page, "clients-list-440");

  /* ---------- 3. Изоляция новых данных ---------- */
  const other = await (await mobileContext(browser)).newPage();
  other.on("pageerror", error => errors.push(error.message));
  await authenticate(other, users[1]);
  // Своя клиентка второго кабинета: пустая база показывает одно пустое состояние без фильтров (Чистовик, V-011),
  // а здесь проверяется именно лист фильтров — в нём не должно быть меток первого кабинета.
  query(`begin; select set_config('glow.cabinet_id', (select cabinet_id::text from glow.accounts where email = '${users[1].email}'), true) \\g /dev/null
    set local role glow_app; insert into glow.clients (name) values ('Своя клиентка Б'); commit;`);
  const missing = await openTestPage(other, `/cabinet/clients/${clientA}`);
  assert.equal(missing.status(), 404, "чужая карточка — не найдено");
  await openTestPage(other, "/cabinet/clients");
  assert.equal(await other.getByText("Севара Вымышленная").count(), 0, "чужого клиента нет в списке");
  await other.getByRole("button", { name: /Фильтры/ }).click();
  assert.equal(await other.getByRole("dialog", { name: "Фильтры" }).getByText("Курс весной").count(), 0, "чужих меток нет в фильтрах");
  const cabinetA = query(`select cabinet_id from glow.accounts where email = '${users[0].email}';`);
  const cabinetB = query(`select cabinet_id from glow.accounts where email = '${users[1].email}';`);
  const asCabinet = (cabinetId, sql) => query(`begin; select set_config('glow.cabinet_id', '${cabinetId}', true) \\g /dev/null
    set local role glow_app; ${sql} commit;`);
  assert.equal(asCabinet(cabinetB, "select count(*) from glow.client_notes;"), "0", "заметки чужого кабинета не видны");
  assert.equal(asCabinet(cabinetA, "select count(*) from glow.client_notes;"), "1", "свои заметки видны");
  assert.equal(query("set role glow_app; select count(*) from glow.client_notes;"), "0", "без кабинета заметки не видны");
  assert.throws(() => asCabinet(cabinetB, `insert into glow.client_notes (client_id, body) values ('${clientA}', 'чужая');`),
    "в чужого клиента заметку не записать");
  assert.equal(asCabinet(cabinetB, `update glow.clients set tags = '{x}' where id = '${clientA}' returning id;`), "", "чужие метки не поменять");

  // WebKit: при переходе, пока страница догружает данные, отладочная панель dev-сервера сама пишет ошибку
  // «__nextjs_original-stack-frames … access control checks». Это шум инструмента, а не ошибка приложения (чат D).
  assert.deepEqual(errors.filter(message => !message.includes("__nextjs_original-stack-frames")), []);
  console.log("PASS: новые поля, метки и способ связи, заметка с закреплением, метка двум клиентам, фильтр из адреса, изоляция заметок и меток.");
} finally {
  await browser.close();
  for (const user of users) await cleanCabinet(user.email);
}
