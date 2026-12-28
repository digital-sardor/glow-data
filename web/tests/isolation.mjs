// End-to-end regression for the local Docker stack. All fixture IDs belong to this run.
import assert from "node:assert/strict";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { base, browserForTest, cleanCabinet, credentials, mobileContext, query, logout } from "./local.mjs";
import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";

assert.equal(process.env.PHOTO_ENDPOINT, "http://127.0.0.1:54332");
const storage = new S3Client({
  endpoint: process.env.PHOTO_ENDPOINT, region: process.env.PHOTO_REGION, forcePathStyle: true,
  credentials: { accessKeyId: process.env.PHOTO_ACCESS_KEY, secretAccessKey: process.env.PHOTO_SECRET_KEY },
});
const bucket = process.env.PHOTO_BUCKET;
assert.equal(bucket, "demo-photos");
const image = await sharp({ create: { width: 640, height: 480, channels: 3, background: "#629aaf" } }).png().toBuffer();

const browser = await browserForTest();
const guests = [];
const anonymous = await browser.newContext({ baseURL: base.href });
async function submit(page, email, password, button) {
  await page.getByLabel("Почта").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  await page.getByRole("button", { name: button, exact: true }).click();
}
const empty = "Не найдено";
try {
  const guest = await anonymous.newPage();
  await guest.goto("/");
  await guest.getByRole("link", { name: "Открыть кабинет" }).waitFor();
  await guest.getByRole("link", { name: "Создать кабинет" }).waitFor();
  await guest.goto("/cabinet");
  await guest.waitForURL("**/login");
  for (const letter of ["a", "b"]) {
    const context = await mobileContext(browser);
    const page = await context.newPage();
    const { email, password } = credentials(letter);
    const ids = Object.fromEntries(["clients","visits","payments","photos","object"].map(k => [k, randomUUID()]));
    const record = { context, page, email, password, ids, name: "Тестовый клиент " + letter.toUpperCase() };
    guests.push(record);
    await page.goto("/register");
    await submit(page, email, password, "Создать кабинет");
    await page.waitForURL("**/welcome");
    await page.getByLabel("Ваше имя").fill("Косметолог " + letter.toUpperCase());
    await page.getByLabel("Название кабинета").fill("Кабинет " + letter.toUpperCase());
    await page.getByRole("button", { name: "Открыть кабинет" }).click();
    await page.waitForURL("**/cabinet");
    await page.goto("/");
    assert.equal(new URL(page.url()).pathname, "/cabinet", "главная ведёт вошедшего пользователя в кабинет");
    await page.getByRole("link", { name: "Клиенты", exact: true }).click();
    await page.getByText("Пока никого.", { exact: true }).waitFor();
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
    await logout(page);
    for (let attempt = 0; attempt < 3; attempt++) {
      await submit(page, email, randomUUID(), "Войти");
      await page.getByRole("alert").filter({ hasText: "Не удалось войти"}).waitFor();
    }
    await submit(page, email, password, "Войти");
    await page.waitForURL("**/cabinet");
    await page.getByRole("link", { name: "Клиенты", exact: true }).click();
    await page.getByRole("link", { name: owner.name, exact: true }).waitFor();
    const rows = page.getByRole("region", { name: "Все клиенты" }).getByRole("listitem");
    assert.equal(await rows.count(), 1, "В списке клиентов только свой клиент");
    assert.ok((await rows.first().textContent()).includes(owner.name));
    // Профиль (имя и название кабинета) — только свой: чужое имя нигде на странице не видно.
    const mine = "Косметолог " + email.slice(5, 6).toUpperCase(), theirs = "Косметолог " + other.email.slice(5, 6).toUpperCase();
    await page.getByRole("button", { name: "Профиль и настройки" }).filter({ visible: true }).first().click();
    await page.getByRole("dialog", { name: "Профиль" }).getByText(mine, { exact: true }).waitFor();
    assert.equal(await page.getByText(theirs).count(), 0, "чужое имя профиля не видно");
    await page.keyboard.press("Escape");
    assert.equal(query(`set role glow_app; select count(*) from glow.profiles;`), "0", "без кабинета в сессии профили не видны");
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
    await page.goto(`/cabinet/photos/${ids.photos}`, {waitUntil:"networkidle"});
    const direct=await page.locator(".pv-slide img:visible").first().getAttribute("src");
    const signed=new URL(direct,base);
    assert.equal(signed.pathname,"/api/records/photos/"+ids.photos);
    assert.ok(signed.searchParams.has("signature"));
    const directPhoto=await context.request.get(signed.href,{maxRedirects:0});
    assert.equal(directPhoto.status(),200,"Просмотр без 307");
    assert.match(directPhoto.headers()["cache-control"],/no-store/);
    assert.equal((await other.context.request.get(signed.href)).status(),404);
    assert.equal((await anonymous.request.get(signed.href)).status(),404);
    signed.searchParams.set("expires","1000000000");
    assert.equal((await context.request.get(signed.href)).status(),404);
    const unsignedThumb = `/api/records/photos/${ids.photos}?size=thumb`;
    const parallel = await Promise.all([context.request.get(unsignedThumb), context.request.get(unsignedThumb)]);
    assert.deepEqual(parallel.map(r => r.status()), [200, 200]);
    assert.deepEqual(await parallel[0].body(), await parallel[1].body());
    await page.goto(`/cabinet/clients/${ids.clients}#photos`);
    const listPhoto = page.getByRole("region", { name: "Все фото" }).locator("img[src]");
    await listPhoto.scrollIntoViewIfNeeded();
    const source = await listPhoto.getAttribute("src");
    assert.equal(source, `/api/records/photos/${ids.photos}?size=thumb`);
    await listPhoto.evaluate(img => img.decode());
    assert.equal(await listPhoto.evaluate(img => img.naturalWidth), 320);
    const tile = await context.request.get(source, { maxRedirects: 0 });
    assert.equal(tile.status(), 307);
    const thumbnail = tile.headers().location;
    const reduced = await context.request.get(thumbnail);
    assert.equal(reduced.headers()["content-type"], "image/webp");
    assert.match(reduced.headers()["cache-control"], /no-store/);
    const metadata = await sharp(await reduced.body()).metadata();
    assert.deepEqual([metadata.width, metadata.height], [320, 240]);
    const preview = query(`select thumb_hash from glow.photos where id='${ids.photos}'`);
    assert.match(preview, /^[A-Za-z0-9+/]{16,64}={0,2}$/);
    assert.equal((await other.context.request.get(thumbnail)).status(), 404);
    assert.equal((await anonymous.request.get(thumbnail)).status(), 404);
    const originalVariant = new URL(thumbnail,base);
    originalVariant.searchParams.delete("size");
    assert.equal((await context.request.get(originalVariant.href)).status(), 404);
    const thumbnailPath = `/api/records/photos/${ids.photos}?size=thumb`;
    for (const contentType of ["image/png", "application/octet-stream"]) {
      await storage.send(new PutObjectCommand({ Bucket: bucket, Key: ids.object, Body: Buffer.from("invalid preview"), ContentType: contentType }));
      const stored = await context.request.get(thumbnailPath);
      assert.equal(stored.status(), 200, "миниатюра читается отдельно от оригинала");
      assert.deepEqual(await stored.body(), await reduced.body());
    }
    const bad = randomUUID(), badKey = randomUUID();
    query(`insert into glow.photos(cabinet_id,client_id,id,object_key)
      select cabinet_id,client_id,'${bad}','${badKey}' from glow.photos where id='${ids.photos}'`);
    const badPath = `/api/records/photos/${bad}?size=thumb`;
    await storage.send(new PutObjectCommand({ Bucket: bucket, Key: badKey,
      Body: Buffer.from("not a decodable PNG"), ContentType: "image/png" }));
    assert.equal((await context.request.get(badPath)).status(), 404);
    await storage.send(new PutObjectCommand({ Bucket: bucket, Key: badKey, Body: image, ContentType: "image/png" }));
    assert.equal((await context.request.get(badPath)).status(), 404, "битая миниатюра уже помечена");
    const failedAt = query(`select thumbnail_failed_at from glow.photos where id='${bad}'`);
    assert.ok(failedAt);
    assert.equal((await context.request.get(badPath)).status(), 404);
    assert.equal(query(`select thumbnail_failed_at from glow.photos where id='${bad}'`), failedAt);
    await page.reload();
    await page.getByText("Снимок недоступен", { exact: true }).first().waitFor();
    const fresh = await Promise.all(["/api/records/photos/"+ids.photos,source].map(async url=>{
      const reply=await context.request.get(url,{maxRedirects:0});
      assert.equal(reply.status(),307);
      const path=reply.headers().location;
      assert.equal((await context.request.get(path)).status(),200);
      return path;
    }));
    const priorCookies = await context.storageState();
    await logout(page);
    const oldSession = await browser.newContext({ baseURL: base.href, storageState: priorCookies });
    assert.equal((await oldSession.request.get(shortLink)).status(), 404);
    assert.equal((await oldSession.request.get(thumbnail)).status(), 404);
    for (const path of fresh) {
      assert.equal((await oldSession.request.get(path)).status(),404);
      assert.ok(Number(new URL(path,base).searchParams.get("expires"))>Date.now()/1000,"Проверка должна завершиться до истечения ссылки");
    }
    await oldSession.close();
    // Log back in so the reverse-direction checks use an authenticated foreign cabinet.
    await submit(page, email, password, "Войти");
    await page.waitForURL("**/cabinet");
  }
  console.log("PASS: registration, login, logout, mobile layout, both cabinet lists, four direct URLs in both directions, own profile name only, private photo bytes and session-bound links.");
} finally {
  await browser.close();
  for (const { email, ids } of guests) {
    await storage.send(new DeleteObjectCommand({ Bucket: bucket, Key: ids.object }));
    await cleanCabinet(email);
  }
  storage.destroy();
}
