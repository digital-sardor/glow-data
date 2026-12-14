// Загружает демонстрационный кабинет из docs/demo-data/demo-cabinet.json в локальную базу и хранилище.
// Все люди, телефоны и суммы вымышлены. Только локально: облако не трогается.
//
//   npm run demo:cabinet              — создать кабинет demo@example.test (если его нет)
//   npm run demo:cabinet -- --replace — удалить прежний демо-кабинет и загрузить заново
//
// Почта и пароль берутся из DEMO_CABINET_EMAIL и DEMO_CABINET_PASSWORD в .env.local.
// Если пароля там нет, скрипт создаёт его и дописывает в .env.local, в консоль не печатает.
import { randomBytes, randomUUID, scrypt } from "node:crypto";
import { appendFile, readFile } from "node:fs/promises";
import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { query } from "./local-db.mjs";
import { makeThumbnail } from "../lib/photo-thumbnail.ts";
import { localStorage } from "./local-s3.mjs";
import { checkDemoCabinet, demoSnapshot, demoEmail, q, requireDemoSchema, root } from "./demo-cabinet-data.mjs";

const email = demoEmail();
requireDemoSchema();
const asOf = process.env.DEMO_TARGET === "cloud" ? "" : query("select glow.business_date()::text");
const { data } = demoSnapshot(asOf);
const useThumbnails = process.env.DEMO_TARGET !== "cloud";
const existing = query(`select cabinet_id from glow.accounts where email = ${q(email)};`);
if (existing && useThumbnails === false && process.argv.includes("--replace")) {
  throw new Error("Облачный демо-кабинет заменять нельзя.");
}
if (existing && !process.argv.includes("--replace")) {
  console.log("Демо-кабинет уже есть. Чтобы загрузить заново, добавьте --replace.");
  process.exit(0);
}

// Учебные лица: вымышленные люди, сгенерированные нейросетью (docs/demo-data/photos/README.md).
// У каждого клиента своё лицо: пара «до» и «после». Лиц 38, клиентов 35 — без повторов.
const FACE_COUNT = 38;
const faceSet = await Promise.all(Array.from({ length: FACE_COUNT }, async (_, index) => {
  const name = `docs/demo-data/photos/face-${String(index + 1).padStart(2, "0")}`;
  return { before: await readFile(new URL(`${name}-before.webp`, root)), after: await readFile(new URL(`${name}-after.webp`, root)) };
}));
const faceOfClient = new Map(data.clients.map((client, index) => [client.id, faceSet[index % FACE_COUNT]]));
const faceBytes = photo => faceOfClient.get(photo.visit.clientId)[photo.kind === "after" ? "after" : "before"];

let password = process.env.DEMO_CABINET_PASSWORD;
if (!password) {
  password = randomBytes(12).toString("hex");
  await appendFile(new URL(".env.local", new URL("../", import.meta.url)),
    `\n# Демо-кабинет (вымышленные данные, только локально)\nDEMO_CABINET_EMAIL=${email}\nDEMO_CABINET_PASSWORD=${password}\n`);
  console.log("Пароль демо-кабинета создан и записан в web/.env.local (DEMO_CABINET_PASSWORD).");
}

const derive = (secret, salt) => new Promise((resolve, reject) =>
  scrypt(secret, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, key) => error ? reject(error) : resolve(key)));

// Старая база и фотографии остаются доступны до успешной загрузки новых.
const previousKeys = existing
  ? query(`select object_key from glow.photos where cabinet_id = ${q(existing)} union all select thumbnail_key from glow.photos where cabinet_id = ${q(existing)}`).split("\n").filter(Boolean)
  : [];
const replaceCabinet = existing ? `
    set local session_replication_role = replica;
    delete from glow.sessions where account_id in (select id from glow.accounts where cabinet_id = ${q(existing)});
    delete from glow.auth_attempts where email = ${q(email)};
    select format('delete from %I.%I where cabinet_id = %L', n.nspname, t.relname, ${q(existing)})
      from pg_class t join pg_namespace n on n.oid = t.relnamespace
      join pg_attribute a on a.attrelid = t.oid and a.attname = 'cabinet_id' and not a.attisdropped
      where n.nspname = 'glow' and t.relkind in ('r','p') and not t.relispartition
    \\gexec
    set local session_replication_role = origin;
    delete from glow.cabinets where id = ${q(existing)};
` : "";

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
const { servicePassports, workingWeek, exceptions, expenses, rentRule, goal, contacts } = data.night2;
const bookingDates = new Map(contacts.filter(c => c.appointmentId).map(c => [c.appointmentId, q(c.date + " 13:00+05")]));
const createdAt = appointment => bookingDates.get(appointment.id) ?? "default";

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
add("appointments", ["id", "client_id", "service_id", "plan_step_id", "scheduled_on", "scheduled_at", "duration_minutes", "created_at"], data.visits.map(visit =>
  [q(id(`a:${visit.id}`)), q(id(visit.clientId)), q(id(visit.lines[0].serviceId)),
    visitStep.has(visit.id) ? q(id(visitStep.get(visit.id))) : "null", q(visit.date), q(visit.time), services.get(visit.lines[0].serviceId).minutes, createdAt(visit)]));
add("appointments", ["id", "client_id", "service_id", "plan_step_id", "scheduled_on", "scheduled_at", "duration_minutes", "created_at"], upcoming.map(item =>
  [q(id(`a:${item.id}`)), q(id(item.clientId)), q(id(item.serviceId)),
    visitStep.has(item.id) ? q(id(visitStep.get(item.id))) : "null", q(item.date), q(item.time), services.get(item.serviceId).minutes, createdAt(item)]));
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
add("stock_movements", ["id", "batch_id", "client_id", "visit_id", "recorded_on", "quantity_delta", "unit_cost_sum", "in_thousandths", "posted_sum"],
  data.stockMoves.map(move => {
    const visit = move.visitId ? visits.get(move.visitId) : null;
    const sign = move.type === "out" ? -1 : 1;
    const fractional = !Number.isInteger(move.qty);
    const quantity = fractional ? Math.round(move.qty * 1000) : move.qty;
    return [q(id(move.id)), q(id(move.batchId)), visit ? q(id(visit.clientId)) : "null", visit ? q(id(visit.id)) : "null",
      q(move.date), sign * quantity, batches.get(move.batchId).unitCost, fractional, fractional ? sign * move.amount : "null"];
  }));
add("agreements", ["id", "client_id", "created_on", "note", "window_from", "window_to", "resolved_on"], data.agreements.map(agreement =>
  [q(id(agreement.id)), q(id(agreement.clientId)), q(agreement.created), q(agreement.text), q(agreement.from), q(agreement.to),
    agreement.result === "сделано" ? q(agreement.to && agreement.to < data.meta.today ? agreement.to : agreement.created) : "null"]));

add("service_passports", ["service_id", "repeat_from_days", "repeat_to_days", "course_count", "interval_days", "buffer_minutes",
  "control_days", "before_note", "after_note", "course_price_sum", "product_id", "norm_milli"],
  servicePassports.map(p => [q(id(p.serviceId)), p.repeat?.[0] ?? "null", p.repeat?.[1] ?? "null",
    p.course?.[0] ?? "null", p.course?.[1] ?? "null", p.buffer, p.control ?? "null", q(p.before ?? ""), q(p.after),
    p.coursePrice ?? "null", p.productId ? q(id(p.productId)) : "null", p.norm ?? "null"]));
add("schedule_week", ["weekday", "starts_at", "ends_at"], workingWeek.map(w => [w.weekday, q(w.start), q(w.end)]));
add("schedule_exceptions", ["starts_on", "ends_on", "kind", "starts_at", "ends_at"],
  exceptions.map(e => [q(e.date), q(e.date), q(e.kind), q(e.start), q(e.end)]));
const rentRuleId = q(randomUUID());
add("expense_rules", ["id", "category", "amount_sum", "fixed", "cadence", "starts_on"],
  [[rentRuleId, q(rentRule.category), rentRule.amount, rentRule.fixed, q(rentRule.cadence), q(rentRule.starts)]]);
add("expenses", ["recorded_on", "category", "amount_sum", "fixed", "rule_id"],
  expenses.map(e => [q(e.date), q(e.category), e.amount, e.fixed, e.fixed ? rentRuleId : "null"]));
add("profit_goals", ["month", "target_sum"], [[q(goal.month + "-01"), goal.amount]]);
add("retention_touches", ["id", "client_id", "template_key", "channel", "sent_at", "answered_at"],
  contacts.map(c => [q(id(c.id)), q(id(c.clientId)), q(c.reason), q(c.channel), q(`${c.date} 12:00+05`),
    c.appointmentId ? q(`${c.date} 12:45+05`) : "null"]));
add("retention_outcomes", ["client_id", "touch_id", "appointment_id"],
  contacts.filter(c => c.appointmentId).map(c => [q(id(c.clientId)), q(id(c.id)), q(id(`a:${c.appointmentId}`))]));

const photos = data.visits.flatMap(visit => visit.photos.map(photo => ({
  id: randomUUID(), key: randomUUID(), thumbKey: randomUUID(), visit,
  kind: photo.type === "после" ? "after" : photo.type === "до" ? "before" : "control", angle: photo.angle ?? "",
})));
const small = new Map();
if (useThumbnails) {
  for (const bytes of new Set(photos.map(faceBytes))) {
    const value = await makeThumbnail(bytes, "image/webp");
    if (!value) throw new Error("Учебное фото не удалось обработать.");
    small.set(bytes, value);
  }
}
add("photos", ["id", "client_id", "object_key", "appointment_id", "visit_id", "kind", "angle", "content_type", "byte_size",
  ...(useThumbnails ? ["thumbnail_key", "thumbnail_prepared_at", "thumb_hash"] : [])],
  photos.map(photo => [q(photo.id), q(id(photo.visit.clientId)), q(photo.key), q(id(`a:${photo.visit.id}`)), q(id(photo.visit.id)),
    q(photo.kind), q(photo.angle), q("image/webp"), faceBytes(photo).byteLength,
    ...(useThumbnails ? [q(photo.thumbKey), "now()", q(small.get(faceBytes(photo)).hash)] : [])]));

const salt = randomBytes(16).toString("hex");
const hash = salt + ":" + (await derive(password, salt)).toString("hex");
const { storage, bucket } = localStorage();

async function removePhotos(keys) {
  let failures = 0;
  for (let index = 0; index < keys.length; index += 24) {
    const results = await Promise.allSettled(keys.slice(index, index + 24).map(Key =>
      storage.send(new DeleteObjectCommand({ Bucket: bucket, Key }))));
    failures += results.filter(result => result.status === "rejected").length;
  }
  if (failures) console.error(`Не смог удалить ${failures} объектов из локального хранилища.`);
  return failures;
}

let loaded = false;
try {
  for (let index = 0; index < photos.length; index += 24) {
    const results = await Promise.allSettled(photos.slice(index, index + 24).flatMap(photo => {
      const bytes = faceBytes(photo);
      const objects = [{ Key: photo.key, Body: bytes }];
      if (useThumbnails) objects.push({ Key: photo.thumbKey, Body: small.get(bytes).thumbnail });
      return objects.map(object => storage.send(new PutObjectCommand({
        ...object, Bucket: bucket, ContentType: "image/webp",
      })));
    }));
    const failed = results.find(result => result.status === "rejected");
    if (failed) throw failed.reason;
  }

  if (process.env.DEMO_TARGET === "cloud") {
    // В облаке нет psql: кабинет и вход создаются служебным запросом, данные — ролью приложения.
    if (existing) throw new Error("В облаке демо-кабинет уже есть: замена через --replace там не поддержана.");
    const cabinetId = query(`with c as (insert into glow.cabinets default values returning id),
      a as (insert into glow.accounts (cabinet_id, email, password_hash) select id, ${q(email)}, ${q(hash)} from c),
      p as (insert into glow.profiles (cabinet_id, owner_name, cabinet_title) select id, 'Ойдин Рашидова', 'Кабинет на Чиланзаре' from c)
      select id from c;`);
    if (!/^[0-9a-f-]{36}$/.test(cabinetId)) throw new Error("Не удалось создать облачный демо-кабинет");
    query(`begin;
      select set_config('glow.cabinet_id', ${q(cabinetId)}, true) \\g /dev/null
      set local role glow_app;
      ${sql.join("\n")}
      commit;`);
  } else
  query(`begin;
    select pg_advisory_xact_lock(hashtextextended(${q("demo:" + email)}, 0)) \\g /dev/null
    ${replaceCabinet}
    insert into glow.cabinets (demo_as_of) values (${q(asOf)}) returning id \\gset
    insert into glow.accounts (cabinet_id, email, password_hash) values (:'id', ${q(email)}, ${q(hash)});
    insert into glow.profiles (cabinet_id, owner_name, cabinet_title) values (:'id', 'Ойдин Рашидова', 'Кабинет на Чиланзаре');
    select set_config('glow.cabinet_id', :'id', true) as cabinet \\gset
    set local role glow_app;
    ${sql.join("\n")}
    commit;`);
  loaded = true;
  if (await removePhotos(previousKeys)) process.exitCode = 1;
} finally {
  if (!loaded) await removePhotos(photos.flatMap(photo => useThumbnails ? [photo.key, photo.thumbKey] : [photo.key]));
  storage.destroy();
}
checkDemoCabinet(email);
console.log(`Загружено: ${data.clients.length} клиентов, ${data.visits.length} визитов, ${data.payments.length} платежей, ` +
  `${upcoming.length} записей впереди, ${data.batches.length} партий, ${photos.length} фото.`);
