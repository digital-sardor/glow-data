import assert from "node:assert/strict";
import { isolatedPanel } from "./n3-admin-fresh-install.mjs";
import { withAdminBrowser } from "./n3-admin-browser-fixture.mjs";

await isolatedPanel(async fixture => {
  const base = new URL(await fixture.start());
  const cabinetId = "abd00000-0000-4000-8000-000000000001";
  const leadId = "abd00000-0000-4000-8000-000000000002";
  fixture.fixture(`
    insert into glow.cabinets(id) values ('${cabinetId}');
    insert into glow.accounts(cabinet_id,email,password_hash) values ('${cabinetId}', 'mob@example.test', 'disabled');
    insert into glow.profiles(cabinet_id,owner_name,cabinet_title)
      values ('${cabinetId}', 'Лола Каримова', 'Учебная студия');
    insert into admin.subscriptions(cabinet_id,tier,status,paid_until,agreed_price_sum)
      values ('${cabinetId}', 'pro', 'active', glow.business_date()-4, 190000);
    insert into admin.leads(id,name,contact,stage,due_on,next_action,cabinet_id)
      values ('${leadId}', 'Лола с кабинетом', '@mob_training', 'demo', glow.business_date()-3, 'Договориться о показе', '${cabinetId}');
    insert into admin.leads(id,name,contact,stage,due_on)
      values (gen_random_uuid(),'Встреча на неделе','@mob_next','demo',glow.business_date()+1);
    insert into glow.developer_feedback (id,cabinet_id,body) values
      (gen_random_uuid(),'${cabinetId}', 'Повторная просьба об обучении'),
      (gen_random_uuid(),'${cabinetId}', 'Повторная просьба об обучении'),
      (gen_random_uuid(),'${cabinetId}', 'Другой вопрос о тарифе');
  `);
  await withAdminBrowser(async ({ context, report }) => {
    const phone = await context(Number(process.env.TEST_PHONE_WIDTH || 375));
    const page = await phone.newPage();
    const visit = async path => {
      const response = await page.goto(path);
      assert.ok(response?.ok(), path);
      await page.locator("h1").waitFor();
    };
    const top = node => node.evaluate(el => el.getBoundingClientRect().top);
    await visit("/admin");
    const tasks = page.getByRole("heading", { name: "Дела", exact: true });
    assert.ok(await top(tasks) < await top(page.getByText("Утренняя сводка", { exact: true })));
    assert.ok(await top(tasks) < await top(page.getByLabel("Сервис сейчас")));

    await visit("/admin/cabinets");
    const card = page.locator(".dt-card:visible").filter({ hasText: "Учебная студия" });
    const choice = page.getByRole("checkbox", { name: "Выбрать: Учебная студия" });
    assert.match(await card.innerText(), /Лола Каримова/);
    assert.match(await card.innerText(), /190\s000 сум/);
    assert.equal(await choice.count(), 0);
    await page.getByRole("button", { name: "Выбрать", exact: true }).click();
    await choice.check();
    await page.getByText("Выбрано 1", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Готово", exact: true }).click();
    assert.equal(await choice.count(), 0);
    await page.getByRole("button", { name: "Выбрать", exact: true }).click();
    assert.equal(await choice.isChecked(), false);

    await card.click();
    await page.waitForURL("**/admin/cabinets/" + cabinetId);
    assert.match(await page.locator(".adm-card-actions .banner").innerText(), /Долг 190\s000 сум · просрочено 4 дн\./);
    assert.match(await page.getByRole("link", { name: "Внести оплату" }).getAttribute("href"), new RegExp(cabinetId));
    await page.getByRole("link", { name: "Написать", exact: true }).click();
    await page.waitForURL(url => url.hash === "#outreach");
    await page.getByRole("heading", { name: "Что написать" }).waitFor();
    await page.getByRole("button", { name: "Записать касание", exact: true }).click();
    await page.getByLabel("О чём договорились").waitFor();
    assert.equal(await page.getByRole("heading", { name: "Оплаты", exact: true }).count(), 0);

    await visit("/admin/sales");
    const demoCards = page.getByRole("listitem", { name: "Показ: 2" }).locator(".board-card");
    assert.match(await demoCards.first().innerText(), /Лола с кабинетом/);
    const stagePositions = await page.getByRole("list", { name: "Лиды по статусам" }).locator(".board-col").evaluateAll(
      columns => columns.map(column => column.getBoundingClientRect().top));
    assert.equal(new Set(stagePositions).size, stagePositions.length);

    await visit("/admin/sales/leads/" + leadId);
    assert.match(await page.getByRole("link", { name: "Внести оплату" }).getAttribute("href"), new RegExp(cabinetId));
    const form = page.getByRole("form", { name: "Сохранить лида" });
    assert.ok(await top(form.getByRole("heading", { name: "Следующий шаг" })) < await top(form.getByRole("heading", { name: "Данные", exact: true })));
    const save = form.getByRole("button", { name: "Сохранить", exact: true });
    const beforeScroll = await save.boundingBox();
    assert.ok(beforeScroll.y + beforeScroll.height <= 812 - 56);
    await form.getByLabel("Следующее действие").fill("Позвонить после показа");
    await save.click();
    await form.getByText("Сохранено", { exact: true }).waitFor();
    assert.equal((await report("lead", leadId)).next_action, "Позвонить после показа");

    await visit("/admin/system");
    await page.getByText("Есть проблема", { exact: true }).waitFor();
    const limits = page.getByRole("heading", { name: "Лимиты бесплатных планов" });
    assert.equal(await limits.count(), 0);
    await page.locator("summary").filter({ hasText: "Лимиты и технические данные" }).click();
    await limits.waitFor();
    await page.getByText("Не отмечено", { exact: true }).filter({ visible: true }).waitFor();

    await visit("/admin/inbox");
    const grouped = page.locator(".adm-inbox-mobile > li").filter({ hasText: "Повторов · 2" });
    await grouped.locator(":scope > details > summary").click();
    assert.equal(await grouped.locator(".disclosure-body summary:visible").filter({ hasText: "Ответить" }).count(), 2);
    await grouped.locator(".disclosure-body summary:visible").filter({ hasText: "Ответить" }).first().click();
    const reply = page.getByRole("form", { name: "Сохранить разбор" });
    await reply.getByLabel("Статус сообщения").selectOption("resolved");
    await reply.getByRole("button", { name: "Сохранить разбор" }).click();
    await page.getByText("Решённые · 1", { exact: true }).waitFor();
    assert.equal((await report("messages")).inbox.filter(message => message.status === "resolved").length, 1);

    await visit("/admin/cabinets/" + cabinetId + "?edit=pro");
    const subscription = page.getByRole("form", { name: "Сохранить подписку" });
    if (!await subscription.isVisible()) await page.getByText("Изменить подписку", { exact: true }).click();
    await subscription.getByLabel("Статус подписки").selectOption("trial");
    const today = fixture.fixture("select glow.business_date()");
    await subscription.getByLabel("Пробный до").fill(today);
    page.on("dialog", dialog => dialog.accept());
    await subscription.getByRole("button", { name: "Сохранить подписку" }).click();
    await subscription.getByText("Сохранено", { exact: true }).waitFor();
    const nextDay = fixture.fixture("select glow.business_date()+7");
    await subscription.getByLabel("Пробный до").fill(nextDay);
    await subscription.getByRole("button", { name: "Сохранить подписку" }).click();
    await subscription.getByText("Сохранено", { exact: true }).waitFor();
    assert.equal((await report("cabinet",cabinetId)).trial_until,nextDay,"Срок второго сохранения должен попасть в базу");
    await visit("/admin/log");
    await page.getByText(/Сардор продлил пробный срок кабинету «Учебная студия» до/).waitFor();
    await phone.close();

    const desktop = await context(1440);
    const desk = await desktop.newPage();
    await desk.goto("/admin");
    assert.ok(await top(desk.getByRole("heading", { name: "Дела", exact: true })) > await top(desk.getByLabel("Сервис сейчас")));
    await desk.goto("/admin/cabinets");
    await desk.getByRole("checkbox", { name: "Выбрать все на странице" }).waitFor();
    await desk.goto("/admin/inbox");
    assert.equal(await desk.locator(".adm-inbox-mobile:visible").count(), 0);
    await desktop.close();
  }, { ...fixture, base });
});
console.log("MOB: порядок обзора и продаж, выбор кабинетов, быстрые действия, сохранение лида, система, сообщения и журнал.");
