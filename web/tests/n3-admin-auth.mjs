import assert from "node:assert/strict";
import { randomBytes, createHash, randomUUID } from "node:crypto";
import { isolatedPanel } from "./n3-admin-fresh-install.mjs";
import { chromium } from "playwright";



const token = () => randomBytes(32).toString("hex");
const hash = value => createHash("sha256").update(value).digest("hex");
const address = "aa-" + randomUUID() + "@example.test", password = token(), invite = token();
await isolatedPanel(async ({owner:panel,fixture,start})=>{
  const baseURL=await start();
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const [acl] = await panel`select current_user as role,
      has_schema_privilege(current_user,'glow','usage') as clinical,
      has_table_privilege(current_user,'admin.owners','select') as credentials,
      has_function_privilege(current_user,'admin.issue_setup(text,text)','execute') as mint`;
    assert.deepEqual(acl, { role: "glow_admin", clinical: false, credentials: false, mint: false });
    for (const name of ["clients","photos","visits","medical_health","medical_face_maps","client_notes"]) {
      await assert.rejects(panel`select 1 from ${panel("glow."+name)} limit 0`, { code: "42501" });
    }
    fixture("select admin.issue_setup('"+address+"','"+hash(invite)+"')");
    const cabinet=await browser.newContext({ baseURL, viewport: { width: 375, height: 812 } });
    try {
      const tab=await cabinet.newPage();
      await tab.goto("/register");
      await tab.getByLabel("Почта", { exact:true }).fill("doctor@example.test");
      await tab.getByLabel("Пароль", { exact:true }).fill(token());
      await tab.getByRole("button",{name:"Создать кабинет",exact:true}).click();
      await tab.waitForURL("**/welcome");
      await tab.goto("/admin");
      await tab.waitForURL("**/admin/login");
    } finally { await cabinet.close(); }
    const context = await browser.newContext({ baseURL, viewport: { width: 375, height: 812 } });
    const page = await context.newPage();
    await page.goto("/admin");
    await page.waitForURL("**/admin/login");
    await page.goto("/admin/setup#" + invite);
    await page.getByLabel("Новый пароль").fill(password);
    await page.getByRole("button", { name: "Сохранить пароль и войти" }).click();
    await page.waitForURL("**/admin");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth<=innerWidth),true);
    const session = (await context.cookies()).find(c => c.name==="glow_owner_session");
    assert.ok(session?.httpOnly && session.path==="/admin");
    const [again] = await panel`select admin.setup(${hash(invite)},${hash(password)},${hash(token())}) ok`;
    assert.equal(again.ok,false);
    await page.goto("/cabinet");
    await page.waitForURL(/\/login(?:\?|$)/);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin");
    await page.getByRole("button", { name: "Выйти", exact: true }).filter({visible:true}).first().click();
    await page.waitForURL("**/admin/login");
    assert.equal((await panel.begin(async tx => {
      await tx`select set_config('admin.session_digest',${hash(session.value)},true)`;
      return tx`select admin.identity() as actor`;
    }))[0].actor,null);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByLabel("Почта владельца").fill(address);
    await page.getByLabel("Пароль", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Войти", exact: true }).click();
    await page.waitForURL("**/admin");
    for (let i=0; i<5; i++) assert.equal((await panel`select admin.sign_in(${address},${hash(token())},${hash(token())}) s`)[0].s,"invalid");
    assert.equal((await panel`select admin.sign_in(${address},${hash(password)},${hash(token())}) s`)[0].s,"limited");
    const logged = fixture("select action from admin.journal where target='"+address+"' or actor='"+address+"' order by id");
    assert.deepEqual(logged.split("\n"),["owner.invite","owner.password","owner.logout","owner.login"]);
    const expired = hash(token());
    fixture(`insert into admin.sessions(digest,owner_id,expires_at)
      select '${expired}',id,now()-interval '2 days' from admin.owners where email='${address}'`);
    fixture(`insert into admin.login_attempts(source,address,started_at,attempts)
      values ('192.0.2.1','${address}',now(),5),('192.0.2.3','stale@example.test',now()-interval '8 days',5)`);
    assert.equal((await panel`select admin.sign_in(${address},${hash(password)},${hash(token())},null,'192.0.2.1') s`)[0].s,"limited");
    assert.equal((await panel`select admin.sign_in(${address},${hash(password)},${hash(token())},null,'192.0.2.2') s`)[0].s,"ok");
    assert.equal(fixture(`select count(*) from admin.sessions where digest='${expired}'`), "0");
    assert.equal(fixture("select count(*) from admin.login_attempts where source='192.0.2.3'"), "0");
    console.log("Вход владельца, одноразовость, выход, журнал, 5 попыток и границы роли проверены.");
  } finally { await browser.close(); }
});
