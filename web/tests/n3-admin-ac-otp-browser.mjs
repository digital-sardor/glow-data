import assert from "node:assert/strict";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { isolatedPanel } from "./n3-admin-fresh-install.mjs";
import { withAdminBrowser } from "./n3-admin-browser-fixture.mjs";

function otp(secret, offset = 0) {
  const bytes = Buffer.alloc(8);
  bytes.writeBigInt64BE(BigInt(Math.floor(Date.now() / 30000) + offset));
  const mac = createHmac("sha1", secret).update(bytes).digest();
  return String((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1000000).padStart(6, "0");
}
function decodeBase32(key) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let available = 0;
  const values = [];
  for (const letter of key) {
    bits = (bits << 5) | alphabet.indexOf(letter);
    available += 5;
    if (available >= 8) {
      available -= 8;
      values.push((bits >>> available) & 255);
    }
  }
  return Buffer.from(values);
}
await isolatedPanel(async fixture => {
  const base = new URL(await fixture.start());
  await withAdminBrowser(async ({ context, report, email }) => {
    const configured = await context(375);
    const page = await configured.newPage();
    const password = randomUUID();
    const hash = createHash("sha256").update(password).digest("hex");
    fixture.fixture("update admin.owners set password_hash=admin_crypto.crypt('" + hash +
      "',admin_crypto.gen_salt('bf',4)) where email='" + email + "'");
    await page.goto("/admin/system?view=settings#security");
    await page.getByRole("button", { name: "Настроить приложение" }).click();
    const key = decodeBase32(await page.locator(".adm-otp-key").innerText());
    await page.getByLabel("Пароль владельца").fill(password);
    await page.getByLabel("Шестизначный код").fill(otp(key));
    await page.getByRole("button", { name: "Подтвердить включение" }).click();
    await page.getByText("Второй шаг включён", { exact: true }).waitFor();
    assert.equal((await report("security")).otp_enabled, true);
    const visitor = await context(375);
    await visitor.clearCookies();
    const login = await visitor.newPage();
    await login.goto("/admin/login");
    await login.getByLabel("Почта владельца").fill(email);
    await login.getByLabel("Пароль", { exact: true }).fill(password);
    await login.getByRole("button", { name: "Войти", exact: true }).click();
    await login.getByText(/Введите шестизначный код/).waitFor();
    await login.getByLabel("Код аутентификатора").fill(otp(key, 1));
    await login.getByRole("button", { name: "Войти", exact: true }).click();
    await login.waitForURL("**/admin");
    assert.equal((await report("security")).sessions.length, 2);
    await page.locator("summary").filter({ hasText: "Активные сессии" }).click();
    page.on("dialog", dialog => dialog.accept());
    await page.getByRole("button", { name: "Выйти везде", exact: true }).click();
    await page.waitForURL("**/admin/login");
    await login.goto("/admin");
    await login.waitForURL("**/admin/login");
    await visitor.close();
    await configured.close();
  }, { ...fixture, base });
});
console.log("В Chrome на 375 px включён второй шаг, проверены вход с кодом и завершение всех сессий.");
