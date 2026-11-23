// Все числа ролика — из вымышленного демо-кабинета docs/demo-data/demo-cabinet.json.
// Запуск: node tools/film_data.mjs → src/data.json. Скрипт падает, если числа не сходятся с тем, что показывает приложение.
// День ролика — 19 ноября 2026 (meta.scenarioDay): утро, приём Дилнозы в 11:30, вечером — «Финансы» за 1–19 ноября.
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const root = new URL("../../../", import.meta.url);
const cab = JSON.parse(readFileSync(new URL("docs/demo-data/demo-cabinet.json", root), "utf8"));
const summary = JSON.parse(readFileSync(new URL("docs/demo-data/demo-summary.json", root), "utf8"));
const { clients, visits, payments, accruals, batches, stockMoves, services, preparations } = cab;

const DAY = cab.meta.scenarioDay; // 2026-11-19
assert.equal(DAY, "2026-11-19");
const sum = (a, f) => a.reduce((n, x) => n + f(x), 0);
const cl = Object.fromEntries(clients.map((c, i) => [c.id, { ...c, index: i }]));
const sv = Object.fromEntries(services.map((s) => [s.id, s]));
const inR = (x, a, b) => x.date >= a && x.date <= b;
const signed = (p) => (p.type === "in" ? p.amount : -p.amount);
const cashOf = (a, b) => sum(payments.filter((p) => inR(p, a, b)), signed);
const revOf = (a, b) => sum(accruals.filter((x) => inR(x, a, b)), (x) => x.amount);
const cogsOf = (a, b) => sum(visits.filter((v) => inR(v, a, b)), (v) => sum(v.batchUse, (u) => u.amount));
const balanceAt = (cid, d) => sum(payments.filter((p) => p.clientId === cid && p.date <= d), signed) - sum(accruals.filter((a) => a.clientId === cid && a.date <= d), (a) => a.amount);
const face = (cid) => `face-${String((cl[cid].index % 38) + 1).padStart(2, "0")}`; // как web/scripts/load-demo-cabinet.mjs
const pct = (a, b) => Math.round(((a - b) / b) * 100);

// ---- день 19 ноября ----
const dayVisits = visits.filter((v) => v.date === DAY).sort((a, b) => a.time.localeCompare(b.time));
const day = {
  date: DAY,
  count: dayVisits.length,
  revenue: revOf(DAY, DAY),
  rows: dayVisits.map((v) => ({ time: v.time, name: cl[v.clientId].name, service: v.lines.map((l) => sv[l.serviceId].name).join(", "), amount: v.amount })),
};
assert.equal(day.count, 7);
assert.equal(day.revenue, 5100000);

// ---- приём Дилнозы 11:30: фото, препарат, оплата из аванса ----
const dv = dayVisits.find((v) => v.clientId === "c-01");
assert.ok(dv && dv.time === "11:30");
const use = dv.batchUse[0];
const batch = batches.find((b) => b.id === use.batchId);
const prep = preparations.find((p) => p.id === batch.prepId);
const leftBefore = sum(stockMoves.filter((m) => m.batchId === batch.id && m.date < DAY), (m) => (m.type === "in" ? m.qty : -m.qty));
const leftAfter = leftBefore - use.qty;
const advBefore = balanceAt("c-01", "2026-11-18");
const advAfter = balanceAt("c-01", DAY);
const hero = {
  name: cl["c-01"].name, time: dv.time, service: sv[dv.lines[0].serviceId].name, amount: dv.amount,
  prep: prep.name, unit: prep.unit, batch: batch.label, series: batch.series, leftBefore, leftAfter,
  advBefore, advAfter, paidFromAdvance: advBefore - advAfter, face: face("c-01"),
};
assert.equal(hero.paidFromAdvance, hero.amount);
assert.deepEqual([leftBefore, leftAfter], [5, 4]);
assert.deepEqual([advBefore, advAfter], [2000000, 1000000]);

// ---- «до и после»: Феруза, мезотерапия 18:00 (на её фото разница видна сразу) ----
const fv = dayVisits.find((v) => v.clientId === "c-06");
assert.ok(fv && fv.photos.length === 2);
const ba = { name: cl["c-06"].name, first: cl["c-06"].firstName, service: sv[fv.lines[0].serviceId].name, time: fv.time, face: face("c-06") };
assert.equal(ba.face, "face-06");

// ---- «Финансы» вечером 19 ноября: 1–19 ноября против 1–19 октября ----
const N = ["2026-11-01", DAY], O = ["2026-10-01", "2026-10-19"];
const days = (from) => Array.from({ length: 19 }, (_, i) => `${from}${String(i + 1).padStart(2, "0")}`);
const cum = (f, prefix) => { let s = 0; return days(prefix).map((d) => (s += f(d, d))); };
const fin = {
  cash: cashOf(...N), cashPrev: cashOf(...O),
  revenue: revOf(...N), revenuePrev: revOf(...O),
  margin: revOf(...N) - cogsOf(...N), marginPrev: revOf(...O) - cogsOf(...O),
  cashCum: cum(cashOf, "2026-11-"), cashCumPrev: cum(cashOf, "2026-10-"),
  revCum: cum(revOf, "2026-11-"), marginCum: cum((a, b) => revOf(a, b) - cogsOf(a, b), "2026-11-"),
};
fin.cashDiff = fin.cash - fin.cashPrev;
fin.cashPct = pct(fin.cash, fin.cashPrev);
fin.revenuePct = pct(fin.revenue, fin.revenuePrev);
fin.marginPct = pct(fin.margin, fin.marginPrev);
let adv = 0, debt = 0;
const debtors = [], holders = [];
for (const c of clients) {
  const b = balanceAt(c.id, DAY);
  if (b > 0) { adv += b; holders.push({ name: c.name, sum: b }); }
  if (b < 0) { debt -= b; debtors.push({ name: c.name, sum: -b }); }
}
debtors.sort((a, b) => b.sum - a.sum);
holders.sort((a, b) => b.sum - a.sum);
Object.assign(fin, { advances: adv, debts: debt, debtors, holders });
// сверка с приложением: summary.cur — нарастающий итог ноября по дням
assert.equal(fin.cash, summary.cur.days[18].cumCash);
assert.equal(fin.revenue, summary.cur.days[18].cumRevenue);
assert.equal(fin.cashPrev, summary.prev.days[18].cumCash);
assert.deepEqual([fin.cash, fin.cashPrev, fin.revenue, fin.revenuePrev], [30550000, 23550000, 33300000, 26200000]);

// ---- 12 месяцев: поступления (касса) по месяцам, ноябрь — по 19-е ----
const months = summary.months.map((m) => ({ label: m.label, full: m.full, cash: m.key === "2026-11" ? fin.cash : m.cash }));
summary.months.slice(0, 11).forEach((m, i) => assert.equal(cashOf(m.from, m.to), m.cash, m.key));
const year = { cash: sum(months, (m) => m.cash), from: "2025-12-01", to: DAY };
const dec = months[0], oct = months[10];
assert.ok(oct.cash / dec.cash > 2, "октябрь больше чем вдвое");

// ---- услуги за 12 месяцев по выручке, по 19 ноября ----
const svc = services.map((s) => ({ id: s.id, name: s.name, sum: sum(accruals.filter((a) => a.serviceId === s.id && inR(a, year.from, DAY)), (a) => a.amount) }))
  .sort((a, b) => b.sum - a.sum);
const svcTotal = sum(svc, (s) => s.sum);
assert.equal(svcTotal, revOf(year.from, DAY));

// ---- «Кому написать» — как сейчас на экране «Сегодня» (summary.today.agreements) ----
const remind = summary.today.agreements.map((a) => ({ name: a.client, text: a.text, from: a.from, to: a.to, overdue: a.overdue }));
assert.equal(remind.length, 8);
assert.equal(remind.filter((r) => r.overdue).length, 5);

const out = { day, hero, ba, fin, months, year, dec, oct, svc, svcTotal, remind };
writeFileSync(new URL("../src/data.json", import.meta.url), JSON.stringify(out, null, 1));
const f = (n) => n.toLocaleString("ru-RU");
console.log(`День ${DAY}: ${day.count} приёмов, ${f(day.revenue)} сум`);
console.log(`Касса 1–19.11: ${f(fin.cash)} против ${f(fin.cashPrev)} (+${f(fin.cashDiff)}, +${fin.cashPct} %); выручка ${f(fin.revenue)} (+${fin.revenuePct} %); остаток ${f(fin.margin)} (+${fin.marginPct} %)`);
console.log(`Авансы ${f(adv)}, долги ${f(debt)}: ${debtors.map((d) => d.name + " " + f(d.sum)).join(", ")}`);
console.log(`12 месяцев: ${f(year.cash)}; декабрь ${f(dec.cash)}, октябрь ${f(oct.cash)}`);
console.log(`Услуги: ${svc.map((s) => s.name + " " + f(s.sum)).join("; ")}`);
console.log(`Героиня: ${hero.name}, ${hero.prep} партия ${hero.batch} ${leftBefore}→${leftAfter}, аванс ${f(advBefore)}→${f(advAfter)}, ${hero.face}; до/после: ${ba.name}, ${ba.face}`);
