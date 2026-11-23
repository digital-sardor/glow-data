// Сверка демо-кабинета с генератором без перезагрузки: итоги года и каждого месяца (8 сумм) из glow.finance_totals
// против docs/demo-data/demo-summary.json. Ничего не пишет. Запуск: npm run demo:check
import { readFile } from "node:fs/promises";
import { query } from "./local-db.mjs";

const root = new URL("../../", import.meta.url);
const summary = JSON.parse(await readFile(new URL("docs/demo-data/demo-summary.json", root), "utf8"));
const email = (process.env.DEMO_CABINET_EMAIL || "demo@example.test").toLowerCase().replace(/'/g, "");
const cabinetId = query(`select cabinet_id from glow.accounts where email = '${email}';`);
if (!cabinetId) { console.error("Демо-кабинета нет: npm run demo:cabinet"); process.exit(1); }
const totals = (from, to) => {
  const [receipts, refunds, cash, revenue, costs, after, advance, debt] = query(`begin;
    select set_config('glow.cabinet_id', '${cabinetId}', true) \\g /dev/null
    set local role glow_app;
    select receipts, refunds, cash, revenue, costs, after_costs, advance, debt from glow.finance_totals('${from}', '${to}', null);
    commit;`).split("|").map(Number);
  return { receipts, refunds, cash, revenue, costs, after, advance, debt };
};
const checks = [];
const compare = (label, ours, theirs) => { for (const [key, expected] of Object.entries(theirs)) checks.push([label, key, ours[key], expected]); };
const pick = row => ({ receipts: row.cashIn, refunds: row.refunds, cash: row.cash, revenue: row.revenue, costs: row.cogs,
  after: row.margin, advance: row.advancesEnd, debt: row.debtsEnd });
compare("год", totals(summary.year.from, summary.year.to), pick(summary.year));
for (const month of summary.months) compare(`${month.full} ${month.year}`, totals(month.from, month.to), pick(month));
const failed = checks.filter(([, , ours, expected]) => ours !== expected);
for (const [label, key, ours, expected] of failed) console.log(`✗ ${label} · ${key}: в базе ${ours}, у генератора ${expected}`);
console.log(`Совпало ${checks.length - failed.length} из ${checks.length}.`);
if (failed.length) process.exitCode = 1;
