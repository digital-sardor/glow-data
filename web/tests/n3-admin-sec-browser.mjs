import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { isAdminFormOrigin } from "../lib/admin-origin.ts";
import { isolatedPanel } from "./n3-admin-fresh-install.mjs";
import { withAdminBrowser } from "./n3-admin-browser-fixture.mjs";

const origin = "http://127.0.0.1:39001";
const host = new URL(origin).host;
assert.equal(isAdminFormOrigin(origin, host, "same-origin"), true);
assert.equal(isAdminFormOrigin("https://glow.example.test", "GLOW.EXAMPLE.TEST", null), true);
for (const invalid of [null, "null", "https://elsewhere.example.test", "http://127.0.0.1:39002", origin + "/admin"])
  assert.equal(isAdminFormOrigin(invalid, host, null), false);
for (const fetchSite of ["same-site", "cross-site", "none"])
  assert.equal(isAdminFormOrigin(origin, host, fetchSite), false);
assert.equal(isAdminFormOrigin(origin, null, null), false);

await isolatedPanel(async fixture => {
  const base = new URL(await fixture.start());
  const cabinet = randomUUID();
  const client = randomUUID();
  const mark = "Учебная клиентка SEC 69354";
  const cabinetTitle = "<em>Учебная студия SEC</em>";
  const message = "<strong>Учебное сообщение SEC</strong>";
  fixture.fixture(`
    insert into glow.cabinets(id) values ('${cabinet}');
    insert into glow.accounts(cabinet_id,email,password_hash) values ('${cabinet}','browser-sec@example.test','disabled');
    insert into glow.profiles(cabinet_id,owner_name,cabinet_title) values ('${cabinet}','Учебный косметолог','${cabinetTitle}');
    insert into glow.clients(id,cabinet_id,name) values ('${client}','${cabinet}','${mark}');
    insert into glow.developer_feedback(id,cabinet_id,body) values (gen_random_uuid(),'${cabinet}','${message}');
  `);
  await withAdminBrowser(async ({ context, email }) => {
    const browser = await context(375);
    const page = await browser.newPage();
    const paths = ["/admin", "/admin/cabinets", "/admin/cabinets/" + cabinet, "/admin/sales",
      "/admin/billing", "/admin/billing/invoice/" + cabinet, "/admin/inbox", "/admin/product",
      "/admin/system", "/admin/log", "/admin/search?q=" + encodeURIComponent(mark)];
    for (const path of paths) {
      const response = await page.goto(path);
      assert.ok(response?.ok(), path);
      // Search may echo the query in its own input. The other pages have no reason to contain it.
      if (!path.startsWith("/admin/search")) assert.ok(!(await response.text()).includes(mark), path);
      assert.ok(!(await response.text()).includes(client), path);
    }
    await page.getByText("Совпадений нет", { exact: true }).waitFor();
    await page.goto("/admin/cabinets");
    await page.getByText(cabinetTitle, { exact: true }).filter({ visible: true }).first().waitFor();
    assert.equal(await page.locator("em").filter({ hasText: "Учебная студия SEC" }).count(), 0);
    await page.setViewportSize({ width: 1440, height: 900 });
    const visits = page.getByRole("columnheader", { name: "Приёмы · 30 дн.", exact: true });
    await visits.getByRole("button").click();
    assert.equal(await visits.getAttribute("aria-sort"), "descending");
    await page.getByRole("searchbox", { name: "Поиск", exact: true }).fill(mark);
    await page.getByText(/^0 кабинетов по запросу/).waitFor();
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/admin/inbox");
    await page.getByText(message, { exact: true }).filter({ visible: true }).waitFor();
    assert.equal(await page.locator("strong").filter({ hasText: "Учебное сообщение SEC" }).count(), 0);
    await page.goto("/admin/cabinets/" + client);
    await page.getByRole("heading", { name: "Такой страницы в панели нет" }).waitFor();

    await page.goto("/admin/billing?new=1&cabinet=" + cabinet);
    page.on("dialog", dialog => dialog.accept());
    const amount = page.getByLabel("Сумма, сум", { exact: true });
    const save = page.getByRole("button", { name: "Записать оплату", exact: true });
    await amount.fill("1000000001");
    await save.click();
    await page.getByText("Сумма одной оплаты должна быть не больше 1 000 000 000 сум.").waitFor();
    await amount.fill("190000");
    await save.click();
    await page.getByText("Сохранено", { exact: true }).waitFor();
    assert.equal(fixture.fixture("select count(*) from admin.payments"), "1");

    const exported = await browser.request.get("/admin/log/export");
    assert.ok(exported.ok());
    assert.equal(exported.headers()["cache-control"], "private, no-store");
    assert.ok(!(await exported.text()).includes(mark));
    assert.ok(!(await exported.text()).includes(client));

    const selected=await browser.request.get("/admin/log/export?kind=changes&section=payments&verb=insert");
    assert.ok(selected.ok());
    const lines=(await selected.text()).trim().split(/\r?\n/).slice(1);
    assert.equal(lines.length,1);
    assert.ok(lines.every(line=>line.includes('"payments.insert"')));
    const noMatch=await browser.request.get("/admin/log/export?section=payments&from=2099-01-01");
    assert.equal((await noMatch.text()).trim().split(/\r?\n/).length,1);
    const session = (await browser.cookies()).find(row => row.name === "glow_owner_session");
    assert.equal(session.sameSite, "Strict");
    const hash = createHash("sha256").update(session.value).digest("hex");
    fixture.fixture(`update admin.sessions set expires_at=now()-interval '1 second' where digest='${hash}'`);
    await page.goto("/admin");
    await page.waitForURL("**/admin/login");
    const expired = await browser.request.get("/admin/log/export", { maxRedirects: 0 });
    assert.equal(expired.status(), 307);
    assert.equal(expired.headers().location, "/admin/login");

    await browser.clearCookies();
    const anonymous = await browser.request.get("/admin/log/export", { maxRedirects: 0 });
    assert.equal(anonymous.status(), 307);

    const unrecognized = randomBytes(32).toString("hex");
    await browser.addCookies([{ ...session, value: unrecognized }]);
    await page.goto("/admin/product");
    await page.waitForURL("**/admin/login");
    assert.equal(fixture.fixture(`select count(*) from admin.owners where email='${email}'`), "1");
    await browser.close();
  }, { ...fixture, base });
});
console.log("Chrome 375 и 1440 px: содержимое панели, поиск, сортировка, выгрузка и завершившиеся сессии. Политика источника форм прошла.");
