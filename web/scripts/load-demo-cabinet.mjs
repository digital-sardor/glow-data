// Загружает демонстрационный кабинет из docs/demo-data/demo-cabinet.json в локальную базу и хранилище.
// Все люди, телефоны и суммы вымышлены. Только локально: облако не трогается.
//
//   npm run demo:cabinet              — создать кабинет demo@example.test (если его нет)
//   npm run demo:cabinet -- --replace — удалить прежний демо-кабинет и загрузить заново
//
// Почта и пароль берутся из DEMO_CABINET_EMAIL и DEMO_CABINET_PASSWORD в .env.local.
// Если пароля там нет, скрипт создаёт его и дописывает в .env.local, в консоль не печатает.
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scrypt } from "node:crypto";
import { appendFile, readFile } from "node:fs/promises";
import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { query } from "./local-db.mjs";
import { localStorage } from "./local-s3.mjs";

const root = new URL("../../", import.meta.url);
const data = JSON.parse(await readFile(new URL("docs/demo-data/demo-cabinet.json", root), "utf8"));
const summary = JSON.parse(await readFile(new URL("docs/demo-data/demo-summary.json", root), "utf8"));
// Учебные лица: вымышленные люди, сгенерированные нейросетью (docs/demo-data/photos/README.md).
// У каждого клиента своё лицо: пара «до» и «после». Лиц 38, клиентов 35 — без повторов.
const FACE_COUNT = 38;
const faceSet = await Promise.all(Array.from({ length: FACE_COUNT }, async (_, index) => {
  const name = `docs/demo-data/photos/face-${String(index + 1).padStart(2, "0")}`;
  return { before: await readFile(new URL(`${name}-before.webp`, root)), after: await readFile(new URL(`${name}-after.webp`, root)) };
}));
const faceOfClient = new Map(data.clients.map((client, index) => [client.id, faceSet[index % FACE_COUNT]]));
const faceBytes = photo => faceOfClient.get(photo.visit.clientId)[photo.kind === "after" ? "after" : "before"];

const email = (process.env.DEMO_CABINET_EMAIL || "demo@example.test").toLowerCase();
assert.match(email, /^[a-z\d._+-]+@example\.test$/, "Демо-кабинет живёт только на вымышленной почте в example.test.");
let password = process.env.DEMO_CABINET_PASSWORD;
if (!password) {
  password = randomBytes(12).toString("hex");
  await appendFile(new URL(".env.local", new URL("../", import.meta.url)),
    `\n# Демо-кабинет (вымышленные данные, только локально)\nDEMO_CABINET_EMAIL=${email}\nDEMO_CABINET_PASSWORD=${password}\n`);
  console.log("Пароль демо-кабинета создан и записан в web/.env.local (DEMO_CABINET_PASSWORD).");
}

const q = value => value === null || value === undefined ? "null" : `'${String(value).replace(/'/g, "''")}'`;
const derive = (secret, salt) => new Promise((resolve, reject) =>
  scrypt(secret, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, key) => error ? reject(error) : resolve(key)));

const { storage, bucket } = localStorage();
const existing = query(`select cabinet_id from glow.accounts where email = ${q(email)};`);
if (existing) {
  if (!process.argv.includes("--replace")) {
    console.log(`Кабинет ${email} уже есть. Чтобы загрузить заново, добавьте --replace.`);
    process.exit(0);
  }
  const keys = query(`select object_key from glow.photos where cabinet_id = '${existing}';`).split("\n").filter(Boolean);
  for (let index = 0; index < keys.length; index += 24)
    await Promise.all(keys.slice(index, index + 24).map(Key => storage.send(new DeleteObjectCommand({ Bucket: bucket, Key }))));
  query(`begin;
    set local session_replication_role = replica;
    delete from glow.sessions where account_id in (select id from glow.accounts where cabinet_id = '${existing}');
    ${["photos", "agreements", "stock_movements", "charges", "payments", "visits", "appointments",
      "plan_steps", "plans", "batches", "products", "services", "client_notes", "cabinet_prefs", "clients", "profiles", "accounts"]
      .map(table => `delete from glow.${table} where cabinet_id = '${existing}';`).join("\n")}
    delete from glow.cabinets where id = '${existing}';
    commit;`);
  console.log(`Прежний демо-кабинет удалён (${keys.length} фото).`);
}

// Идентификаторы: каждой записи из файла — свой uuid.
const ids = new Map();
const id = key => { if (!ids.has(key)) ids.set(key, randomUUID()); return ids.get(key); };
const methods = { "Наличные": "cash", "Карта": "card", "Перевод": "transfer" };
const stepStatus = { "сделано": "done", "записано": "booked", "согласовано": "agreed", "предложено": "proposed", "отказ": "declined" };
const planStatus = status => status.startsWith("идёт") ? "active" : status.startsWith("завершён") ? "completed" : "stopped";
const services = new Map(data.services.map(service => [service.id, service]));
const batches = new Map(data.batches.map(batch => [batch.id, batch]));
const visits = new Map(data.visits.map(visit => [visit.id, visit]));
const visitStep = new Map();
for (const plan of data.plans) for (const step of plan.steps) {
  if (step.visitId) visitStep.set(step.visitId, `${plan.id}#${step.n}`);
  if (step.appointmentId) visitStep.set(step.appointmentId, `${plan.id}#${step.n}`);
}
// Записи впереди (D-029): только запись в расписании, без визита, денег, списаний и фото.
const upcoming = data.appointments ?? [];

const sql = [];
const add = (table, columns, rows) => {
  for (let index = 0; index < rows.length; index += 500)
    sql.push(`insert into glow.${table} (${columns.join(", ")}) values\n${rows.slice(index, index + 500).map(row => `(${row.join(", ")})`).join(",\n")};`);
};

add("clients", ["id", "name", "phone", "source", "contraindications", "notes", "birthday", "tags", "contact_channel", "created_on"], data.clients.map(client =>
  [q(id(client.id)), q(client.name), q(client.phone), q(client.source), q(client.contraindications ?? ""), q(client.notes ?? ""),
    q(client.birthday ?? null), `array[${(client.tags ?? []).map(q).join(", ")}]::text[]`, q(client.contactChannel ?? ""), q(client.createdOn ?? null)]));
// Заметки клиента с закреплением (чат K, D-034).
add("client_notes", ["id", "client_id", "body", "pinned", "created_at"], (data.clientNotes ?? []).map(note =>
  [q(id(note.id)), q(id(note.clientId)), q(note.body), note.pinned ? "true" : "false", q(`${note.created} 12:00+05`)]));
add("services", ["id", "name", "price_sum", "minutes"], data.services.map(service =>
  [q(id(service.id)), q(service.name), service.price, service.minutes]));
add("products", ["id", "name", "unit"], data.preparations.map(prep => [q(id(prep.id)), q(prep.name), q(prep.unit)]));
add("batches", ["id", "product_id", "series", "expires_on", "unit_cost_sum"], data.batches.map(batch =>
  [q(id(batch.id)), q(id(batch.prepId)), q(`${batch.label} · ${batch.series}`), q(batch.expires), batch.unitCost]));
add("plans", ["id", "client_id", "name", "status"], data.plans.map(plan =>
  [q(id(plan.id)), q(id(plan.clientId)), q(plan.name), q(planStatus(plan.status))]));
add("plan_steps", ["id", "client_id", "plan_id", "service_id", "position", "window_from", "window_to", "estimate_sum", "status"],
  data.plans.flatMap(plan => plan.steps.map(step => [q(id(`${plan.id}#${step.n}`)), q(id(plan.clientId)), q(id(plan.id)),
    q(id(step.serviceId)), step.n, q(step.from), q(step.to), step.price ?? "null", q(stepStatus[step.status] ?? "proposed")])));
add("appointments", ["id", "client_id", "service_id", "plan_step_id", "scheduled_on", "scheduled_at"], data.visits.map(visit =>
  [q(id(`a:${visit.id}`)), q(id(visit.clientId)), q(id(visit.lines[0].serviceId)),
    visitStep.has(visit.id) ? q(id(visitStep.get(visit.id))) : "null", q(visit.date), q(visit.time)]));
add("appointments", ["id", "client_id", "service_id", "plan_step_id", "scheduled_on", "scheduled_at"], upcoming.map(item =>
  [q(id(`a:${item.id}`)), q(id(item.clientId)), q(id(item.serviceId)),
    visitStep.has(item.id) ? q(id(visitStep.get(item.id))) : "null", q(item.date), q(item.time)]));
add("visits", ["id", "client_id", "visited_on", "appointment_id", "request_key", "notes"], data.visits.map(visit =>
  [q(id(visit.id)), q(id(visit.clientId)), q(visit.date), q(id(`a:${visit.id}`)), q(randomUUID()), q(visit.note ?? "")]));
add("charges", ["id", "client_id", "visit_id", "service_id", "recorded_on", "amount_sum", "discount_sum", "note", "request_key"],
  data.accruals.map(accrual => {
    const visit = accrual.visitId ? visits.get(accrual.visitId) : null;
    const line = visit?.lines.find(item => item.serviceId === accrual.serviceId);
    return [q(id(accrual.id)), q(id(accrual.clientId)), accrual.visitId ? q(id(accrual.visitId)) : "null",
      accrual.serviceId ? q(id(accrual.serviceId)) : "null", q(accrual.date), accrual.amount, line?.discount ?? 0,
      q(accrual.note ?? ""), q(randomUUID())];
  }));
add("payments", ["id", "client_id", "amount_sum", "recorded_on", "method", "kind", "visit_id", "request_key", "note"],
  data.payments.map(payment => [q(id(payment.id)), q(id(payment.clientId)), payment.amount, q(payment.date),
    q(methods[payment.method] ?? "unspecified"), q(payment.type === "refund" ? "refund" : "receipt"),
    payment.visitId ? q(id(payment.visitId)) : "null", q(randomUUID()), q(payment.note ?? "")]));
add("stock_movements", ["id", "batch_id", "client_id", "visit_id", "recorded_on", "quantity_delta", "unit_cost_sum"],
  data.stockMoves.map(move => {
    const visit = move.visitId ? visits.get(move.visitId) : null;
    return [q(id(move.id)), q(id(move.batchId)), visit ? q(id(visit.clientId)) : "null", visit ? q(id(visit.id)) : "null",
      q(move.date), move.type === "out" ? -move.qty : move.qty, batches.get(move.batchId).unitCost];
  }));
add("agreements", ["id", "client_id", "created_on", "note", "window_from", "window_to", "resolved_on"], data.agreements.map(agreement =>
  [q(id(agreement.id)), q(id(agreement.clientId)), q(agreement.created), q(agreement.text), q(agreement.from), q(agreement.to),
    agreement.result === "сделано" ? q(agreement.to && agreement.to < data.meta.today ? agreement.to : agreement.created) : "null"]));

const photos = data.visits.flatMap(visit => visit.photos.map(photo => ({
  id: randomUUID(), key: randomUUID(), visit, kind: photo.type === "после" ? "after" : photo.type === "до" ? "before" : "control",
  angle: photo.angle ?? "",
})));
add("photos", ["id", "client_id", "object_key", "appointment_id", "visit_id", "kind", "angle", "content_type", "byte_size"],
  photos.map(photo => [q(photo.id), q(id(photo.visit.clientId)), q(photo.key), q(id(`a:${photo.visit.id}`)), q(id(photo.visit.id)),
    q(photo.kind), q(photo.angle), q("image/webp"), faceBytes(photo).byteLength]));

for (let index = 0; index < photos.length; index += 24)
  await Promise.all(photos.slice(index, index + 24).map(photo => storage.send(new PutObjectCommand({
    Bucket: bucket, Key: photo.key, Body: faceBytes(photo), ContentType: "image/webp",
  }))));

const salt = randomBytes(16).toString("hex");
const hash = salt + ":" + (await derive(password, salt)).toString("hex");
try {
  query(`begin;
    insert into glow.cabinets default values returning id \\gset
    insert into glow.accounts (cabinet_id, email, password_hash) values (:'id', ${q(email)}, ${q(hash)});
    insert into glow.profiles (cabinet_id, owner_name, cabinet_title) values (:'id', 'Ойдин Рашидова', 'Кабинет на Чиланзаре');
    select set_config('glow.cabinet_id', :'id', true) as cabinet \\gset
    set local role glow_app;
    ${sql.join("\n")}
    commit;`);
} catch (error) {
  await Promise.all(photos.map(photo => storage.send(new DeleteObjectCommand({ Bucket: bucket, Key: photo.key }))));
  throw error;
} finally {
  storage.destroy();
}

// Сверка с генератором: год целиком и последний месяц.
const cabinetId = query(`select cabinet_id from glow.accounts where email = ${q(email)};`);
const totals = (from, to) => {
  const [receipts, refunds, cash, revenue, costs, after, advance, debt] = query(`begin;
    select set_config('glow.cabinet_id', '${cabinetId}', true) \\g /dev/null
    set local role glow_app;
    select receipts, refunds, cash, revenue, costs, after_costs, advance, debt from glow.finance_totals('${from}', '${to}', null);
    commit;`).split("|").map(Number);
  return { receipts, refunds, cash, revenue, costs, after, advance, debt };
};
const checks = [];
const compare = (label, ours, theirs) => {
  for (const [key, expected] of Object.entries(theirs)) checks.push([label, key, ours[key], expected, ours[key] === expected]);
};
const year = summary.year;
compare("год", totals(year.from, year.to), {
  receipts: year.cashIn, refunds: year.refunds, cash: year.cash, revenue: year.revenue, costs: year.cogs,
  after: year.margin, advance: year.advancesEnd, debt: year.debtsEnd,
});
for (const month of summary.months) compare(month.full + " " + month.year, totals(month.from, month.to), {
  receipts: month.cashIn, refunds: month.refunds, cash: month.cash, revenue: month.revenue, costs: month.cogs,
  after: month.margin, advance: month.advancesEnd, debt: month.debtsEnd,
});
const failed = checks.filter(check => !check[4]);
for (const [label, key, ours, expected, ok] of checks)
  console.log(`${ok ? "✓" : "✗"} ${label} · ${key}: в базе ${ours.toLocaleString("ru-RU")}, у генератора ${expected.toLocaleString("ru-RU")}`);
console.log(`Загружено: ${data.clients.length} клиентов, ${data.visits.length} визитов, ${data.payments.length} платежей, ` +
  `${upcoming.length} записей впереди, ${data.batches.length} партий, ${photos.length} фото. Почта входа: ${email}.`);
if (failed.length) { console.error(`Расхождений: ${failed.length}`); process.exitCode = 1; }
