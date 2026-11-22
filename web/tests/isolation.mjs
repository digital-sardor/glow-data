// End-to-end regression for the local Docker stack. All fixture IDs belong to this run.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";

const root = fileURLToPath(new URL("../../", import.meta.url));
const base = new URL(process.env.TEST_BASE_URL || "http://127.0.0.1:3000");
assert.ok(["127.0.0.1", "localhost"].includes(base.hostname));
assert.equal(process.env.PHOTO_ENDPOINT, "http://127.0.0.1:54332");
const storage = new S3Client({
  endpoint: process.env.PHOTO_ENDPOINT, region: process.env.PHOTO_REGION, forcePathStyle: true,
  credentials: { accessKeyId: process.env.PHOTO_ACCESS_KEY, secretAccessKey: process.env.PHOTO_SECRET_KEY },
});
const bucket = process.env.PHOTO_BUCKET;
assert.equal(bucket, "demo-photos");
const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZusAAAAASUVORK5CYII=", "base64");

function query(input) {
  return execFileSync("docker", ["compose", "--env-file", "infra/.env.local", "-f", "infra/compose.yaml",
    "exec", "-T", "db", "psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "glow"],
    { cwd: root, input, encoding: "utf8" }).trim();
}
const browser = await chromium.launch({ channel: "chrome" });
const guests = [];
const anonymous = await browser.newContext({ baseURL: base.href });
const run = randomUUID();
async function submit(page, email, password, button) {
  await page.getByLabel("Почта").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  await page.getByRole("button", { name: button, exact: true }).click();
}
const empty = "Не найдено";
try {
  const guest = await anonymous.newPage();
  await guest.goto("/cabinet");
  await guest.waitForURL("**/login");
  for (const letter of ["a", "b"]) {
    const context = await browser.newContext({ baseURL: base.href, viewport: { width: 440, height: 956 }, isMobile: true });
    const page = await context.newPage();
    const email = `test-${letter}-${run}@example.test`;
    const password = randomBytes(24).toString("hex");
    const ids = Object.fromEntries(["clients","visits","payments","photos","object"].map(k => [k, randomUUID()]));
    const record = { context, page, email, password, ids, name: "Тестовый клиент " + letter.toUpperCase() };
    guests.push(record);
    await page.goto("/register");
    await submit(page, email, password, "Создать кабинет");
    await page.waitForURL("**/cabinet");
    assert.match(await page.locator("main").innerText(), /Клиентов пока нет/);
    const cabinet = query(`select cabinet_id from glow.accounts where email='${email}';`);
    assert.match(cabinet, /^[a-f0-9-]{36}$/);
    query(`begin;
      insert into glow.clients values ('${ids.clients}','${cabinet}','${record.name}');
      insert into glow.visits values ('${ids.visits}','${cabinet}','${ids.clients}','2026-11-19');
      insert into glow.payments values ('${ids.payments}','${cabinet}','${ids.clients}',1000000);
      insert into glow.photos values ('${ids.photos}','${cabinet}','${ids.clients}','${ids.object}');
      commit;`);
    await storage.send(new PutObjectCommand({ Bucket: bucket, Key: ids.object, Body: image, ContentType: "image/png" }));
  }
  await guest.goto("/register");
  await submit(guest, guests[0].email, guests[0].password, "Создать кабинет");
  await guest.getByRole("alert").filter({ hasText: "Не удалось создать кабинет" }).waitFor();
  await guest.goto("/cabinet");
  await guest.waitForURL("**/login");

  for (const owner of guests) {
    const { page, context, ids, email, password } = owner;
    const other = guests.find(p => p !== owner);
    await page.getByRole("button", { name: "Выйти" }).click();
    await page.waitForURL("**/login");
    await submit(page, email, randomUUID(), "Войти");
    await page.getByRole("alert").filter({ hasText: "Не удалось войти"}).waitFor();
    await submit(page, email, password, "Войти");
    await page.waitForURL("**/cabinet");
    assert.equal(await page.getByRole("listitem").allTextContents().then(a => a.join()), owner.name);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    for (const kind of ["clients","visits","payments","photos"]) {
      const path = `/api/records/${kind}/${ids[kind]}`;
      const yes = await context.request.get(path);
      assert.equal(yes.status(), 200, kind);
      if (kind === "photos") assert.deepEqual(await yes.body(), image);
      else assert.equal((await yes.json()).id, ids[kind]);
      for (const visitor of [other.context, anonymous]) {
        const denied = await visitor.request.get(path, { maxRedirects: 0 });
        assert.equal(denied.status(), 404, kind);
        assert.equal((await denied.json()).error, empty);
      }
    }
    const photo = await context.request.get("/api/records/photos/" + ids.photos, { maxRedirects: 0 });
    const shortLink = photo.headers().location;
    assert.equal(photo.status(), 307);
    assert.ok(Number(new URL(shortLink, base).searchParams.get("expires")) <= Math.ceil(Date.now()/1000)+60);
    assert.equal((await other.context.request.get(shortLink)).status(), 404);
    assert.equal((await anonymous.request.get(shortLink)).status(), 404);
    const priorCookies = await context.storageState();
    await page.getByRole("button", { name: "Выйти" }).click();
    await page.waitForURL("**/login");
    const oldSession = await browser.newContext({ baseURL: base.href, storageState: priorCookies });
    assert.equal((await oldSession.request.get(shortLink)).status(), 404);
    await oldSession.close();
    // Log back in so the reverse-direction checks use an authenticated foreign cabinet.
    await submit(page, email, password, "Войти");
    await page.waitForURL("**/cabinet");
  }
  console.log("PASS: registration, login, logout, mobile layout, both cabinet lists, four direct URLs in both directions, private photo bytes and session-bound links.");
} finally {
  await browser.close();
  for (const { email, ids } of guests) {
    await storage.send(new DeleteObjectCommand({ Bucket: bucket, Key: ids.object }));
    query(`begin;
      set local session_replication_role = replica;
      delete from glow.photos where id='${ids.photos}';
      delete from glow.payments where id='${ids.payments}';
      delete from glow.visits where id='${ids.visits}';
      delete from glow.clients where id='${ids.clients}';
      delete from glow.auth_attempts where email='${email}';
      delete from glow.sessions where account_id in (select id from glow.accounts where email='${email}');
      with removed as (delete from glow.accounts where email='${email}' returning cabinet_id)
        delete from glow.cabinets where id in (select cabinet_id from removed);
      commit;`);
  }
  storage.destroy();
}
