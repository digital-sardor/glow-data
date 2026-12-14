import assert from "node:assert/strict";
import { serviceComparison, shareLabels, paymentColumns } from "../lib/report-series.ts";
import { visitSummary } from "../lib/visit-summary.ts";

assert.deepEqual(paymentColumns({ cash: 500, card: -700 }, 50, ["cash", "card"]), { up: 500, down: 750, net: -250 });
assert.deepEqual(paymentColumns({ cash: 500, card: -700 }, -50, ["card"]), { up: 50, down: 700, net: -650 });
const amounts = items => Object.entries(items).map(([name, value]) => ({ name, amount: String(value) }));
assert.deepEqual(serviceComparison(amounts({ A: 80, B: -40 }), amounts({ A: 20, C: 90 })), [
  { label: "C", now: 0, before: 90 },
  { label: "A", now: 80, before: 20 },
  { label: "B", now: -40, before: 0 },
]);
const now = amounts({ A: 92, B: 10, C: 11, D: 7, E: 25, F: 35, G: 1 });
const then = amounts({ A: 15, B: 5, C: 7, D: 31, E: 5, F: 1, H: 99 });
for (const ratio of [1, 31/28, 1/7, 5/3]) {
  const rows = serviceComparison(now, then, ratio);
  assert.equal(rows.length, 6);
  assert.equal(rows.reduce((n, row) => n + row.now, 0), 181);
  assert.equal(rows.reduce((n, row) => n + row.before, 0), Math.round(163 * ratio));
}
assert.equal(serviceComparison([], then)[0].now, 0);
assert.equal(serviceComparison(now, null)[0].before, null);
assert.deepEqual(shareLabels([1,1,1]), [34,33,33]);
assert.deepEqual(shareLabels([0,0]), [0,0]);
for (let i = 1; i < 100; i++) assert.equal(shareLabels([i, 7, i*3, 13]).reduce((a,b) => a+b), 100);

assert.deepEqual(visitSummary(2000000, 0, 1000000, 0), { fromAdvance: 1000000, advanceAfter: 1000000, debtAfter: 0 });
assert.deepEqual(visitSummary(0, 250000, 500000, 600000), { fromAdvance: 0, advanceAfter: 0, debtAfter: 150000 });
assert.deepEqual(visitSummary(0, 250000, 500000, 850000), { fromAdvance: 0, advanceAfter: 100000, debtAfter: 0 });
assert.deepEqual(visitSummary(500000, 0, 500000, 700000), { fromAdvance: 0, advanceAfter: 700000, debtAfter: 0 });
assert.deepEqual(visitSummary(500000, 0, 600000, 300000), { fromAdvance: 300000, advanceAfter: 200000, debtAfter: 0 });
console.log("PASS: аванс, переплата и долг, отрицательные начисления, отсутствующие услуги, пересчёт периодов и доли.");
