import assert from "node:assert/strict";
import { randomBytes, createHash, randomUUID } from "node:crypto";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { chromium } from "playwright";
import { localPanel, maintenance } from "../scripts/admin-local.mjs";

const root = maintenance(), panel = localPanel();
const token = () => randomBytes(32).toString("hex");
const hash = value => createHash("sha256").update(value).digest("hex");
const address = "aa-" + randomUUID() + "@example.test", password = token(), invite = token();
const baseURL = process.env.ADMIN_TEST_BASE || "http://localhost:3000";
assert.ok(["localhost","127.0.0.1"].includes(new URL(baseURL).hostname));
let browser;
try {
  const [acl] = await panel`select current_user as role,
    has_schema_privilege(current_user,'glow','usage') as clinical,
    has_table_privilege(current_user,'admin.owners','select') as credentials,
    has_function_privilege(current_user,'admin.issue_setup(text,text)','execute') as mint`;
  assert.deepEqual(acl, { role: "glow_admin", clinical: false, credentials: false, mint: false });
  for (const name of ["clients","photos","visits","medical_health","medical_face_maps","client_notes"]) {
    await assert.rejects(panel`select 1 from ${panel("glow."+name)} limit 0`, { code: "42501" });
  }
  await root`select admin.issue_setup(${address},${hash(invite)})`;
  browser = await chromium.launch({ channel: "chrome" });
  await withTestCabinet("aa-auth", async user => {
    const cabinet=await browser.newContext({ baseURL, viewport: { width: 375, height: 812 } });
    try {
      const tab=await cabinet.newPage();
      await tab.goto("/login");
      await tab.getByLabel("Почта", { exact:true }).fill(user.email);
      await tab.getByLabel("Пароль", { exact:true }).fill(user.password);
      await tab.getByRole("button",{name:"Войти",exact:true}).click();
      await tab.waitForURL("**/cabinet");
      await tab.goto("/admin");
      await tab.waitForURL("**/admin/login");
    } finally { await cabinet.close(); }
  });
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
  const logged = await root`select action from admin.journal where target=${address} or actor=${address} order by id`;
  assert.deepEqual(logged.map(x=>x.action),["owner.invite","owner.password","owner.logout","owner.login"]);
  console.log("Вход владельца, одноразовость, выход, журнал, 5 попыток и границы роли проверены.");
} finally {
  await browser?.close();
  await root`delete from admin.owners where email=${address}`;
  await Promise.all([panel.end(),root.end()]);
}
