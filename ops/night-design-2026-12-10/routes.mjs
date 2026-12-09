// Собирает реальные адреса экранов из локальной демо-базы → routes.json.
// Запуск из корня репозитория: node --env-file=web/.env.local ops/night-design-2026-12-10/routes.mjs
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const root = new URL("../../", import.meta.url).pathname;
const q = (sql) => execFileSync("docker", ["compose", "--env-file", "infra/.env.local", "-f", "infra/compose.yaml",
  "exec", "-T", "db", "psql", "-X", "-qAt", "-U", "postgres", "-d", "glow", "-c", sql], { cwd: root, encoding: "utf8" }).trim();

const email = process.env.DEMO_CABINET_EMAIL;
const cab = q(`select cabinet_id from glow.accounts where email='${email}'`);
if (!cab) throw new Error("Нет демо-кабинета");
const W = `cabinet_id='${cab}'`;

// Клиентка с самым большим числом визитов и фото курса.
const client = q(`select c.id from glow.clients c join glow.visits v on v.client_id=c.id where c.${W} group by c.id order by count(*) desc limit 1`);
const course = q(`select ps.plan_id from glow.photos p join glow.appointments a on a.id=p.appointment_id join glow.plan_steps ps on ps.id=a.plan_step_id where p.${W} and p.client_id='${client}' and p.uploaded_at is not null group by ps.plan_id order by count(*) desc limit 1`)
  || q(`select ps.plan_id from glow.photos p join glow.visits v on v.id=p.visit_id join glow.appointments a on a.id=v.appointment_id join glow.plan_steps ps on ps.id=a.plan_step_id where p.${W} and p.uploaded_at is not null group by ps.plan_id order by count(*) desc limit 1`);
const courseClient = course ? q(`select client_id from glow.plans where id='${course}'`) : client;
const upcoming = q(`select a.id from glow.appointments a where a.${W} and a.status='booked' and a.scheduled_on > glow.business_date() and not exists (select from glow.visits v where v.appointment_id=a.id) order by a.scheduled_on, a.scheduled_at limit 1`);
const open = q(`select a.id from glow.appointments a where a.${W} and a.status='booked' and a.scheduled_on = glow.business_date() and not exists (select from glow.visits v where v.appointment_id=a.id) order by a.scheduled_at limit 1`) || upcoming;
const done = q(`select a.id from glow.appointments a join glow.visits v on v.appointment_id=a.id join glow.photos p on p.visit_id=v.id where a.${W} group by a.id, a.scheduled_on order by a.scheduled_on desc limit 1`);
const photo = q(`select id from glow.photos where ${W} and uploaded_at is not null and client_id='${client}' order by created_at desc limit 1`);
const adminCabinet = q(`select cabinet_id from admin.subscriptions order by cabinet_id limit 1`) || q(`select id from glow.cabinets order by id limit 1`);
const invoice = q(`select id from admin.payments order by id desc limit 1`);
const lead = q(`select id from admin.leads order by id desc limit 1`);

const cabinet = [
  ["today", "/cabinet"],
  ["clients", "/cabinet/clients"],
  ["client", `/cabinet/clients/${client}`],
  ["client-plan", `/cabinet/clients/${client}#plans`],
  ["client-finances", `/cabinet/clients/${client}#finances`],
  ["appointment-open", `/cabinet/appointments/${open}`],
  ["appointment-upcoming", `/cabinet/appointments/${upcoming}`],
  ["appointment-done", `/cabinet/appointments/${done}`],
  ["photo", `/cabinet/photos/${photo}`],
  ["finances", "/cabinet/finances"],
  ["analytics", "/cabinet/analytics"],
  ["growth", "/cabinet/growth"],
  ["retention", "/cabinet/retention"],
  ["stock", "/cabinet/stock"],
  ["settings", "/cabinet/settings"],
  ["settings-services", "/cabinet/settings/services"],
  ["pro", "/cabinet/pro"],
  ["medical-passport", `/medical/passport/${client}`],
  ["medical-show", `/medical/show/${courseClient}?course=${course || "other"}`],
  ["cabinet-missing", "/cabinet/nothing-here"],
];
const publicRoutes = [
  ["home", "/"],
  ["login", "/login"],
  ["register", "/register"],
  ["booking", "/booking/demo-token-0000"],
  ["review", "/review/demo-token-0000"],
  ["missing", "/nothing-here"],
];
const admin = [
  ["admin", "/admin"],
  ["admin-cabinets", "/admin/cabinets"],
  ["admin-cabinet", `/admin/cabinets/${adminCabinet}`],
  ["admin-billing", "/admin/billing"],
  ["admin-invoice", `/admin/billing/invoice/${adminCabinet}`],
  ["admin-sales", "/admin/sales"],
  ["admin-lead", lead ? `/admin/sales/leads/${lead}` : "/admin/sales"],
  ["admin-inbox", "/admin/inbox"],
  ["admin-log", "/admin/log"],
  ["admin-product", "/admin/product"],
  ["admin-search", "/admin/search?q=%D0%9A%D0%B0%D0%B1"],
  ["admin-system", "/admin/system"],
];
const adminPublic = [["admin-login", "/admin/login"], ["admin-setup", "/admin/setup"]];
const kit = [["ui-kit", "/ui-kit"], ["ui-kit-screens", "/ui-kit/screens"], ["ui-kit-admin", "/ui-kit/admin"]];

const out = { cabinetId: cab, client, upcoming, open, done, photo, course, cabinet, publicRoutes, admin, adminPublic, kit };
writeFileSync(new URL("routes.json", import.meta.url), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 1).slice(0, 1500));
