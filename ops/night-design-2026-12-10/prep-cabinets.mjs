// Готовит два вымышленных кабинета для съёмки состояний: пустой и «длинные данные».
// Учётки (тестовые значения) дописываются в web/.env.local, в чат и git не попадают.
// Запуск из корня: node --env-file=web/.env.local ops/night-design-2026-12-10/prep-cabinets.mjs
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { chromium } from "../../web/node_modules/playwright/index.mjs";

const root = new URL("../../", import.meta.url).pathname;
const base = process.env.BASE || "http://127.0.0.1:3000";
const q = (sql) => execFileSync("docker", ["compose", "--env-file", "infra/.env.local", "-f", "infra/compose.yaml",
  "exec", "-T", "db", "psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "glow"], { cwd: root, input: sql, encoding: "utf8" }).trim();

async function ensure(kind, name) {
  const keyE = `NIGHT_${kind}_EMAIL`, keyP = `NIGHT_${kind}_PASSWORD`;
  let email = process.env[keyE], password = process.env[keyP];
  if (email && q(`select count(*) from glow.accounts where email='${email}';`) === "1") return email;
  email = `night-${kind.toLowerCase()}-${randomBytes(3).toString("hex")}@example.test`;
  password = randomBytes(12).toString("base64url");
  const browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage();
  await page.goto(base + "/register", { waitUntil: "networkidle" });
  await page.getByLabel("Почта").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Создать кабинет", exact: true }).click();
  await page.waitForURL("**/welcome", { timeout: 60000 });
  await page.getByLabel("Ваше имя").fill(name);
  await page.getByRole("button", { name: "Открыть кабинет" }).click();
  await page.waitForURL("**/cabinet", { timeout: 60000 });
  await browser.close();
  appendFileSync(root + "web/.env.local", `\n# Ночь 10.12: вымышленный кабинет для съёмки состояний (${kind})\n${keyE}=${email}\n${keyP}=${password}\n`);
  return email;
}

await ensure("EMPTY", "Нигора");
const long = await ensure("LONG", "Гульчехра Абдурахмановна Нурмухаммедова-Исмаилходжаева");
const cab = q(`select cabinet_id from glow.accounts where email='${long}';`);
if (q(`select count(*) from glow.clients where cabinet_id='${cab}';`) === "0") {
  q(`begin;
  select set_config('glow.cabinet_id', '${cab}', true);
  set local role glow_app;
  do $$
  declare c1 uuid; c2 uuid; c3 uuid; s1 uuid; s2 uuid; p1 uuid; b1 uuid; today date := glow.business_date();
  begin
    insert into glow.clients (name, phone) values ('Мухаббат Абдурахмановна Нурмухаммедова-Исмаилходжаева', '+998 90 000 00 01') returning id into c1;
    insert into glow.clients (name, phone) values ('Ё', '+998 90 000 00 02') returning id into c2;
    insert into glow.clients (name, phone) values ('Анна-Мария Константинопольская-Верещагина (дочь Светланы, по рекомендации)', '+998 90 000 00 03') returning id into c3;
    insert into glow.services (name, price_sum) values ('Комплексная биоревитализация лица, шеи и зоны декольте с последующим восстанавливающим уходом', 999999000) returning id into s1;
    insert into glow.services (name, price_sum) values ('Чистка', 150000) returning id into s2;
    insert into glow.products (name, unit) values ('Гиалуроновый филлер повышенной плотности для глубоких морщин и контурной пластики', 'шприц') returning id into p1;
    insert into glow.batches (product_id, series, expires_on, unit_cost_sum) values (p1, 'FILL-2610-141-LONGSERIES-0099887766', today + 20, 987654321) returning id into b1;
    perform glow.move_stock(b1, today - 3, 3);
    insert into glow.appointments (client_id, service_id, scheduled_on, scheduled_at) values (c1, s1, today, '09:30');
    insert into glow.appointments (client_id, service_id, scheduled_on, scheduled_at) values (c3, s2, today, '11:00');
    insert into glow.appointments (client_id, service_id, scheduled_on, scheduled_at) values (c2, s2, today + 1, '12:00');
  end $$;
  commit;`);
}
console.log("ok");
