import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { isolatedPanel } from "./n3-admin-fresh-install.mjs";
import { withAdminBrowser } from "./n3-admin-browser-fixture.mjs";

await isolatedPanel(async (fixture) => {
  const base = new URL(await fixture.start());
  await withAdminBrowser(
    async ({ context, report }) => {
      const ctx = await context(Number(process.env.TEST_DESKTOP_WIDTH || 1440));
      let p = await ctx.newPage();
      async function visit(path) {
        // Обычный переход идёт через меню. Прямую ссылку открываем отдельно,
        // чтобы dev-перезагрузка старой вкладки WebKit не прервала новый документ.
        const nav = p.locator(".adm-rail").getByRole("link").and(p.locator('a[href="'+path+'"]'));
        if (await nav.count()) {
          await nav.click();
          await p.waitForURL(url => url.pathname+url.search===path);
        } else {
          const previous=p;
          p=await ctx.newPage();
          await p.goto(path);
          await previous.close();
        }
      }
      const click = (scope, text) => scope.getByRole("button", { name: text, exact: true }).click();
      const form = (name) => p.getByRole("form", { name, exact: true });
      async function save(name) {
        const f = form(name);
        await click(f, name);
        await f.getByText("Сохранено", { exact: true }).waitFor();
      }
      let confirmed = 0;
      let cancelNext = false;
      let confirmation = "";
      ctx.on("dialog", async (dialog) => {
        confirmation = dialog.message();
        if (cancelNext) {
          cancelNext = false;
          await dialog.dismiss();
          return;
        }
        confirmed++;
        await dialog.accept();
      });
      await visit("/admin/sales?lead=new");
      await p.getByLabel("Имя лида").fill("Учебный специалист");
      await p.getByLabel("Контакт", { exact: true }).fill("@example_training");
      await p.getByLabel("Источник", { exact: true }).fill("Рекомендация");
      await p.getByLabel("Дата действия").fill("2031-05-14");
      await save("Добавить лида");
      const nextLead = form("Добавить лида");
      assert.equal(await nextLead.getByLabel("Дата действия").inputValue(), "");
      assert.equal(await nextLead.locator(".date-caption:visible").count(), 0, "после создания старой даты на новой форме нет");
      const [lead] = (await report("sales")).leads;
      await visit("/admin/sales?lead=" + lead.id);
      await p.getByLabel("Стадия", { exact: true }).selectOption("demo");
      await save("Сохранить лида");
      await p.getByRole("link", { name: "Пригласить лида" }).click();
      await save("Создать приглашение");
      const [invite] = (await report("sales")).invitations;
      assert.equal(invite.lead_id, lead.id);
      assert.equal(await p.getByLabel("Код приглашения").inputValue(), invite.code);
      const address = "specialist@example.test";
      await fixture.app`select glow.panel_register(${address},'fixture-disabled-login',${invite.code})`;
      const sales = await report("sales");
      const cab = sales.leads[0].cabinet_id;
      assert.ok(cab);
      assert.equal(sales.invitations[0].used_by, cab);
      await p
        .getByRole("navigation", { name: "Панель сервиса", exact: true })
        .getByRole("link", { name: "Кабинеты", exact: true })
        .click();
      await p.waitForURL("**/admin/cabinets");
      await p.getByRole("searchbox").fill(address);
      await click(p, "Сохранить набор");
      await p.getByLabel("Название набора").fill("Наш показ");
      await click(form("Записать набор"), "Записать набор");
      await p.getByRole("dialog").waitFor({ state: "hidden" });
      await p.reload();
      const sets = p.getByRole("group", { name: "Наборы", exact: true });
      await sets.locator("summary").filter({ hasText: /^Ещё \d+/ }).click();
      await sets.getByRole("button", { name: /Наш показ/ }).click();
      assert.equal(await sets.getByRole("button", { name: /Наш показ/, pressed: true }).count(), 1);
      assert.equal(await p.locator(".dt-table tbody tr").count(), 1);
      await visit("/admin/billing");
      await p.getByRole("link", { name: "Деньги и тарифы", exact: true }).click();
      await p.getByText("Pro · Цена не задана", { exact: true }).click();
      const tariff = form("Сохранить тариф Pro");
      await tariff.getByLabel("Цена за период, сум").fill("180000");
      await save("Сохранить тариф Pro");
      assert.equal((await report("payments")).tariffs.find((t) => t.tier === "pro").price_sum, 180000);
      await visit("/admin/billing?cabinet=" + cab);
      await p.getByLabel("Сумма, сум").fill("180000");
      cancelNext = true;
      await click(form("Записать оплату"), "Записать оплату");
      assert.ok(confirmation.includes(address), "При подтверждении оплаты виден нужный кабинет");
      assert.match(confirmation, /180\s*000 сум/);
      assert.equal((await report("payments")).payments.length, 0);
      await save("Записать оплату");
      assert.equal((await report("payments")).payments.length, 1);
      await form("Записать оплату").getByRole("button", { name: "Внести ещё одну оплату" }).waitFor();
      await visit("/admin/billing?cabinet=" + cab + "&renew=1");
      const renewal = form("Оплачено и продлить");
      assert.ok((await renewal.innerText()).includes(address), "Виден адрес кабинета перед продлением");
      assert.equal(await renewal.locator('[name="cabinet_id"]').inputValue(), cab);
      await renewal.getByRole("combobox", { name: "Версия", exact: true }).selectOption("pro");
      await renewal.getByRole("combobox", { name: "Период продления", exact: true }).selectOption("standard");
      await renewal.getByLabel("Разовая скидка, %").fill("25");
      assert.equal(await renewal.getByLabel("Сумма, сум").inputValue(), "135000");
      assert.ok(await renewal.getByLabel("Промокод").isDisabled());
      await renewal.locator(".renewal-preview").getByText(/135\s*000 сум/).waitFor();
      await renewal.locator(".renewal-preview").getByText(/Доступ до/).waitFor();
      if (process.env.EDGE_SHOTS) await p.locator("#payment").screenshot({ path: process.env.EDGE_SHOTS + "/renewal.png", animations:"disabled" });
      await renewal.getByRole("combobox", { name: "Версия", exact: true }).selectOption("basic");
      assert.equal(await renewal.getByRole("combobox", { name: "Период продления", exact: true }).inputValue(), "");
      await renewal.getByLabel("Оплачено до").waitFor();
      await visit("/admin/cabinets/" + cab);
      await p.getByText("Изменить подписку", { exact: true }).click();
      await p.getByLabel("Версия", { exact: true }).selectOption("pro");
      await p.getByLabel("Статус подписки").selectOption("active");
      await p.getByLabel("Оплачено до", { exact: true }).fill("2030-12-01");
      await p.getByLabel("Индивидуальная цена за период").fill("180000");
      await save("Сохранить подписку");
      assert.equal((await report("cabinet", cab)).price_sum, 180000);
      await click(form("Заблокировать вход"), "Заблокировать вход");
      await p.getByRole("button", { name: "Разблокировать вход" }).waitFor();
      assert.equal((await report("cabinet", cab)).blocked, true);
      await click(form("Разблокировать вход"), "Разблокировать вход");
      await form("Заблокировать вход").waitFor();
      await fixture.app.begin(async (tx) => {
        await tx`select set_config('glow.cabinet_id',${cab},true)`;
        await tx`insert into glow.developer_feedback(cabinet_id,id,body) values(${cab},${randomUUID()},'Учебный вопрос об оплате')`;
      });
      await visit("/admin/inbox?cabinet=" + cab);
      assert.equal(await p.locator(".inbox-detail .inbox-content").innerText(), "Учебный вопрос об оплате");
      const reply = form("Сохранить разбор");
      await reply.getByLabel("Статус сообщения").selectOption("resolved");
      await reply.getByLabel("Внутренняя заметка").fill("Ответили");
      await click(reply, "Сохранить разбор");
      await p.getByText("Решённые · 1", { exact: true }).click();
      await p.locator(".inbox-detail:visible").getByText("Учебный вопрос об оплате", { exact: true }).waitFor();
      const [resolved] = (await report("messages")).inbox;
      assert.equal(resolved.status, "resolved");
      assert.equal(resolved.note, "Ответили");
      await visit("/admin/inbox?view=news&edit=new");
      await p.getByLabel("Заголовок").fill("Учебная новость");
      await p.getByLabel("Текст новости").fill("Открыта новая форма");
      await save("Сохранить новость");
      const [draft] = (await report("messages")).news;
      assert.equal(draft.published, false);
      await visit("/admin/inbox?view=news&edit=" + draft.id);
      await p.getByLabel("Публикация", { exact: true }).selectOption("true");
      await save("Сохранить новость");
      assert.equal((await report("messages")).news[0].published, true);
      await visit("/admin/inbox?view=announcement");
      await p.getByLabel("Текст объявления").fill("Учебное объявление");
      await save("Сохранить объявление");
      assert.equal((await report("messages")).announcement, "Учебное объявление");
      await visit("/admin/system?feature=services&cabinet=" + cab);
      await p.getByLabel("Доступность", { exact: true }).selectOption("false");
      await save("Сохранить правило");
      const sys = await report("system");
      assert.equal(sys.flags[0].enabled, false);
      assert.equal(sys.flags[0].cabinet_id, cab);
      await p.getByLabel("Версию меняет сам косметолог").selectOption("false");
      await save("Сохранить режимы");
      assert.equal((await report("system")).settings.self_tier, false);
      await visit("/admin/billing");
      await p.getByRole("region", { name: "Последние оплаты" }).getByText("Исправить", { exact: true }).click();
      await click(form("Внести обратную запись"), "Внести обратную запись");
      await p
        .getByText(/Обратная запись/, { exact: false })
        .first()
        .waitFor();
      assert.equal(
        (await report("payments")).payments.reduce((n, x) => n + x.amount_sum, 0),
        0,
      );
      await visit("/admin/product");
      await p.getByRole("link", { name: "Активация и удержание", exact: true }).click();
      await p.getByRole("table", { name: "Удержание по неделям регистрации" }).waitFor();
      assert.equal((await report("product")).cabinets, 1);
      await visit("/admin/log");
      await p.getByRole("heading", { name: "Журнал", exact: true }).waitFor();
      await p.locator(".feed-text").filter({ hasText: /180/ }).first().waitFor();
      const journal = await report("journal");
      for (const action of [
        "leads.update",
        "invitations.insert",
        "payments.insert",
        "subscriptions.update",
        "blocks.update",
        "inbox_states.insert",
        "news.update",
        "settings.update",
        "flags.insert",
      ])
        assert.ok(
          journal.some((r) => r.actor === "Сардор" && r.action === action),
          action,
        );
      assert.ok(confirmed >= 9);
      await ctx.close();
    },
    { ...fixture, base },
  );
});
console.log(
  "Неделя владельца прошла в отдельной базе, включая оплату, исправление, блокировку, новости, флажки и журнал.",
);
