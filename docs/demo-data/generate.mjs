// Демонстрационный кабинет Glow Data. Все люди, телефоны и суммы вымышлены.
// Запуск: node docs/demo-data/generate.mjs
// Зерно фиксировано: повторный запуск даёт тот же файл demo-cabinet.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { aggregate } from './aggregate.mjs';
import { addNight2Data } from './night2-data.mjs';

const SEED = 20261123;
const START = '2025-12-01';
const END = '2026-11-30';
const TODAY = '2026-11-19'; // день сценария приёмки из PRODUCT.md (по нему строится полный сценарий)
const CUT = '2026-11-23'; // «сегодня» демо-кабинета (D-029): всё позже — только записи, без денег и списаний

// ---------- случайность с зерном ----------
let s = SEED >>> 0;
const rnd = () => {
  s = (s + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (a) => a[Math.floor(rnd() * a.length)];
const weighted = (pairs) => {
  const sum = pairs.reduce((n, p) => n + p[1], 0);
  let r = rnd() * sum;
  for (const [v, w] of pairs) { if ((r -= w) <= 0) return v; }
  return pairs[pairs.length - 1][0];
};

// ---------- даты ----------
const D = (iso) => new Date(iso + 'T00:00:00Z');
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (isoDate, n) => { const d = D(isoDate); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const dow = (isoDate) => D(isoDate).getUTCDay(); // 0 — воскресенье

// ---------- справочники ----------
const services = [
  { id: 's-biorev', name: 'Биоревитализация', price: 1200000, coursePrice: 1000000, minutes: 60, prep: 'p-ha' },
  { id: 's-botox', name: 'Ботулинотерапия', price: 1800000, minutes: 45, prep: 'p-btx' },
  { id: 's-lips', name: 'Контурная пластика губ', price: 2600000, minutes: 60, prep: 'p-fill' },
  { id: 's-meso', name: 'Мезотерапия', price: 800000, coursePrice: 700000, minutes: 45, prep: 'p-meso' },
  { id: 's-peel', name: 'Пилинг', price: 450000, minutes: 40, prep: 'p-peel' },
  { id: 's-clean', name: 'Чистка лица', price: 350000, minutes: 75, prep: null },
  { id: 's-consult', name: 'Консультация', price: 150000, minutes: 30, prep: null },
];
const preparations = [
  { id: 'p-ha', name: 'Ревиталь HA 2 мл', unit: 'шприц', batchSize: 5, unitCost: [400000, 500000] },
  { id: 'p-btx', name: 'Ботулотоксин 100 ед.', unit: 'флакон', batchSize: 5, unitCost: [650000, 700000] },
  { id: 'p-fill', name: 'Филлер губ 1 мл', unit: 'шприц', batchSize: 4, unitCost: [900000, 1000000] },
  { id: 'p-meso', name: 'Мезококтейль 5 мл', unit: 'ампула', batchSize: 10, unitCost: [180000, 200000] },
  { id: 'p-peel', name: 'Пилинг-состав 30 мл', unit: 'флакон', batchSize: 6, unitCost: [60000, 70000] },
];
const svc = Object.fromEntries(services.map((x) => [x.id, x]));
const prep = Object.fromEntries(preparations.map((x) => [x.id, x]));

const firstNames = ['Нигора', 'Севара', 'Мадина', 'Гулноза', 'Феруза', 'Зарина', 'Камила', 'Шахноза', 'Малика', 'Азиза',
  'Лола', 'Нодира', 'Умида', 'Дурдона', 'Сабина', 'Барно', 'Ирода', 'Мунира', 'Наргиза', 'Райхон',
  'Ситора', 'Юлдуз', 'Хилола', 'Чарос', 'Элина', 'Диёра', 'Мохира', 'Озода', 'Комила', 'Анора',
  'Васила', 'Гавхар', 'Жасмина', 'Лайло', 'Ширин'];
const lastNames = ['Каримова', 'Юсупова', 'Рахимова', 'Абдуллаева', 'Турсунова', 'Исмаилова', 'Назарова', 'Хасанова', 'Мирзаева', 'Алиева',
  'Саидова', 'Ганиева', 'Умарова', 'Садыкова', 'Ташпулатова', 'Эргашева', 'Холматова', 'Бабаева'];
const sources = [['Instagram', 5], ['Рекомендация', 4], ['Telegram', 2], ['2GIS', 1]];
const methods = [['Наличные', 5], ['Карта', 3], ['Перевод', 2]];

// ---------- журналы ----------
const clients = [];
const visits = [];
const payments = [];
const accruals = [];
const batches = [];
const stockMoves = [];
const agreements = [];
const plans = [];
let seq = { v: 0, pay: 0, acc: 0, b: 0, m: 0, ag: 0, pl: 0 };
const nid = (k, p) => `${p}-${String(++seq[k]).padStart(4, '0')}`;

const addClient = (first, last, firstSeen, extra = {}) => {
  const n = clients.length + 1;
  const c = {
    id: `c-${String(n).padStart(2, '0')}`, firstName: first, lastName: last, name: `${first} ${last}`,
    phone: `+998 90 555-01-${String(n).padStart(2, '0')}`, // заведомо вымышленный диапазон
    source: weighted(sources), firstSeen, contraindications: '', notes: '', ...extra,
  };
  clients.push(c);
  return c;
};

const balance = (clientId, upTo = '9999') => {
  let b = 0;
  for (const p of payments) if (p.clientId === clientId && p.date <= upTo) b += p.type === 'in' ? p.amount : -p.amount;
  for (const a of accruals) if (a.clientId === clientId && a.date <= upTo) b -= a.amount;
  return b;
};
const pay = (clientId, date, amount, method, visitId = null, type = 'in', note = '') => {
  const p = { id: nid('pay', 'pay'), clientId, date, amount, method, type, visitId, note, key: `k-${seq.pay}` };
  payments.push(p);
  return p;
};
const accrue = (clientId, date, amount, visitId, serviceId, kind = 'service', note = '') => {
  accruals.push({ id: nid('acc', 'acc'), clientId, date, amount, visitId, serviceId, kind, note });
};

// ---------- склад ----------
const stockLeft = (batchId) => stockMoves.reduce((n, m) => (m.batchId !== batchId ? n : n + (m.type === 'in' ? m.qty : -m.qty)), 0);
const buyBatch = (prepId, date, qty, total, label = null) => {
  const count = batches.filter((b) => b.prepId === prepId).length;
  const b = {
    id: nid('b', 'b'), prepId, label: label ?? String.fromCharCode(65 + count),
    series: `${prepId.slice(2).toUpperCase()}-${date.slice(2, 4)}${date.slice(5, 7)}-${String(100 + seq.b)}`,
    received: date, expires: addDays(date, 365 + Math.floor(rnd() * 180)), qty, total, unitCost: total / qty,
  };
  batches.push(b);
  stockMoves.push({ id: nid('m', 'm'), batchId: b.id, date, type: 'in', qty, amount: total, visitId: null });
  return b;
};
const consume = (prepId, date, visitId, forceBatch = null) => {
  let b = forceBatch ?? batches.find((x) => x.prepId === prepId && x.received <= date && stockLeft(x.id) > 0);
  if (!b) {
    const p = prep[prepId];
    const price = date < '2026-06-01' ? p.unitCost[0] : p.unitCost[1];
    b = buyBatch(prepId, addDays(date, -(2 + Math.floor(rnd() * 5))), p.batchSize, p.batchSize * price);
  }
  stockMoves.push({ id: nid('m', 'm'), batchId: b.id, date, type: 'out', qty: 1, amount: b.unitCost, visitId });
  return b;
};

// ---------- визит ----------
const slots = ['10:00', '10:30', '11:30', '12:30', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00'];
const slotWeights = [3, 4, 6, 5, 4, 6, 7, 8, 9, 5];
const taken = new Map();
const freeSlot = (date, wanted = null) => {
  const used = taken.get(date) ?? new Set();
  taken.set(date, used);
  let t = wanted;
  for (let i = 0; !t || used.has(t); i++) {
    t = weighted(slots.map((x, k) => [x, slotWeights[k]]));
    if (i > 40) { t = slots.find((x) => !used.has(x)) ?? null; break; }
  }
  if (t) used.add(t);
  return t;
};
const dayFull = (date) => (taken.get(date)?.size ?? 0) >= slots.length;

const closeVisit = ({ client, date, time, serviceId, price, discount = 0, forceBatch = null, note = '', photos = true }) => {
  const sv = svc[serviceId];
  const amount = (price ?? sv.price) - discount;
  const v = {
    id: nid("v", "v"), clientId: client.id, date, time: freeSlot(date, time ?? null), status: 'закрыт',
    lines: [{ serviceId, price: price ?? sv.price, discount }], amount,
    batchUse: [], photos: [], note, key: `vk-${seq.v}`,
  };
  if (sv.prep) {
    const b = consume(sv.prep, date, v.id, forceBatch);
    v.batchUse.push({ batchId: b.id, qty: 1, amount: b.unitCost });
  }
  if (photos && sv.prep) v.photos = [{ type: 'до', angle: 'анфас' }, { type: 'после', angle: 'анфас' }];
  visits.push(v);
  accrue(client.id, date, amount, v.id, serviceId);
  return v;
};

// ================= 1. Контрольный пример: Дилноза =================
const dilnoza = addClient('Дилноза', 'Юсупова', '2026-09-01', {
  source: 'Рекомендация', notes: 'Курс из 4 процедур. Чувствительная кожа, после процедуры — без солнца 3 дня.',
  contraindications: 'Аллергия на лидокаин',
});
const batchA = buyBatch('p-ha', '2026-08-25', 5, 2000000, 'A');
const batchB = buyBatch('p-ha', '2026-11-10', 5, 2500000, 'B');
pay(dilnoza.id, '2026-09-01', 4000000, 'Перевод', null, 'in', 'Аванс за курс из 4 процедур');
const dv1 = closeVisit({ client: dilnoza, date: '2026-09-10', time: '11:30', serviceId: 's-biorev', price: 1000000, forceBatch: batchA, note: 'Процедура 1 курса' });
const dv2 = closeVisit({ client: dilnoza, date: '2026-10-08', time: '11:30', serviceId: 's-biorev', price: 1000000, forceBatch: batchA, note: 'Процедура 2 курса' });
const dv3 = closeVisit({ client: dilnoza, date: '2026-11-19', time: '11:30', serviceId: 's-biorev', price: 1000000, forceBatch: batchB, note: 'Процедура 3 курса. Перенос с 05.11.' });
accrue(dilnoza.id, '2026-11-26', 600000, null, 's-biorev', 'adjustment', 'Пересчёт 3 × 200 000: курс прерван, сделанное по разовой цене');
pay(dilnoza.id, '2026-11-26', 400000, 'Перевод', null, 'refund', 'Возврат остатка аванса');
plans.push({
  id: nid('pl', 'pl'), clientId: dilnoza.id, name: 'Курс биоревитализации', status: 'прерван 26.11',
  steps: [
    { n: 1, serviceId: 's-biorev', from: '2026-09-08', to: '2026-09-12', price: 1000000, status: 'сделано', visitId: dv1.id },
    { n: 2, serviceId: 's-biorev', from: '2026-10-06', to: '2026-10-10', price: 1000000, status: 'сделано', visitId: dv2.id },
    { n: 3, serviceId: 's-biorev', from: '2026-11-03', to: '2026-11-19', price: 1000000, status: 'сделано', visitId: dv3.id, moved: 'Перенос с 05.11 на 19.11' },
    { n: 4, serviceId: 's-biorev', from: '2026-12-10', to: '2026-12-17', price: 1000000, status: 'отказ', statusOnToday: 'согласовано', visitId: null },
  ],
});
agreements.push({ id: nid('ag', 'ag'), clientId: dilnoza.id, created: '2026-11-19', text: 'Написать о четвёртой процедуре', from: '2026-12-10', to: '2026-12-17', windowLabel: 'через 3–4 недели', result: 'ждёт' });
agreements.push({ id: nid('ag', 'ag'), clientId: dilnoza.id, created: '2026-11-05', text: 'Подтвердить перенос на 19 ноября', from: '2026-11-17', to: '2026-11-18', windowLabel: 'за день до визита', result: 'сделано' });

// три шприца партии A — другим клиентам, по разовой цене
const others = [
  [addClient('Нигора', 'Каримова', '2025-12-03'), '2026-09-17'],
  [addClient('Севара', 'Рахимова', '2025-12-05'), '2026-10-02'],
  [addClient('Мадина', 'Абдуллаева', '2025-12-09'), '2026-10-24'],
];
const scripted = [];
for (const [c, date] of others) scripted.push({ c, date, serviceId: 's-biorev', forceBatch: batchA, payNow: 'all' });

// ================= 2. Второй пример: оплата частями =================
const nigora = others[0][0];
scripted.push({ c: nigora, date: '2026-11-10', time: '16:00', serviceId: 's-meso', payNow: 500000, method: 'Наличные', later: { days: 7, method: 'Перевод' }, tag: 'example2' });

// ================= 3. Прочие заданные события =================
const used = new Set(clients.map((c) => c.firstName));
const moreClients = [];
for (const f of firstNames) {
  if (used.has(f)) continue;
  moreClients.push([f, lastNames[moreClients.length % lastNames.length]]);
}
// стартовая база: 9 клиентов уже ходят в декабре
for (let i = 0; i < 6; i++) { const [f, l] = moreClients.shift(); addClient(f, l, addDays(START, i * 2)); }

// курс мезотерапии с авансом (4 × 700 000)
const courseClients = [];
const startCourse = (client, startDate, done) => {
  pay(client.id, startDate, 2800000, weighted(methods), null, 'in', 'Аванс за курс мезотерапии, 4 процедуры');
  const steps = [];
  for (let k = 0; k < 4; k++) {
    let date = addDays(startDate, 3 + k * 14);
    while (dow(date) === 0) date = addDays(date, 1);
    const isDone = k < done && date <= END;
    if (isDone) scripted.push({ c: client, date, serviceId: 's-meso', price: 700000, payNow: 0, planStep: [steps, k] });
    steps.push({ n: k + 1, serviceId: 's-meso', from: addDays(date, -2), to: addDays(date, 3), price: 700000, status: isDone ? 'сделано' : (k === done ? 'согласовано' : 'предложено'), visitId: null });
  }
  plans.push({ id: nid('pl', 'pl'), clientId: client.id, name: 'Курс мезотерапии', status: done >= 4 ? 'завершён' : 'идёт', steps });
  courseClients.push(client);
};
startCourse(clients[4], '2026-02-09', 4);
startCourse(clients[6], '2026-05-18', 4);
startCourse(clients[7], '2026-09-21', 4);
startCourse(clients[8], '2026-10-26', 2); // идёт: аванс 1 400 000 на конец периода
startCourse(clients[5], '2026-11-16', 1); // идёт: аванс 2 100 000

// день сценария: плотное расписание на 19.11
scripted.push({ c: others[1][0], date: TODAY, time: '10:00', serviceId: 's-clean', payNow: 'all' });
scripted.push({ c: clients[9], date: TODAY, time: '14:00', serviceId: 's-peel', payNow: 'all' });
scripted.push({ c: others[2][0], date: TODAY, time: '16:00', serviceId: 's-botox', payNow: 'all' });

// отменённый аванс с полным возвратом
pay(clients[9].id, '2026-06-08', 1500000, 'Карта', null, 'in', 'Аванс за контурную пластику');
pay(clients[9].id, '2026-06-22', 1500000, 'Карта', null, 'refund', 'Отмена записи, возврат аванса');

// ================= 4. Поток обычных визитов =================
const monthTarget = { '2025-12': 30, '2026-01': 22, '2026-02': 26, '2026-03': 31, '2026-04': 33, '2026-05': 35, '2026-06': 30, '2026-07': 27, '2026-08': 32, '2026-09': 38, '2026-10': 42, '2026-11': 44 };
const serviceMix = [['s-botox', 20], ['s-lips', 9], ['s-meso', 14], ['s-peel', 22], ['s-clean', 24], ['s-consult', 11]];
const lastVisit = new Map();
const pending = []; // доплаты по долгам

const runScripted = (date) => {
  for (const e of scripted.filter((x) => x.date === date)) {
    const v = closeVisit({ client: e.c, date, time: e.time, serviceId: e.serviceId, price: e.price, forceBatch: e.forceBatch });
    lastVisit.set(e.c.id, date);
    if (e.planStep) e.planStep[0][e.planStep[1]].visitId = v.id;
    if (e.payNow === 'all') pay(e.c.id, date, v.amount, weighted(methods), v.id);
    else if (e.payNow > 0) pay(e.c.id, date, e.payNow, e.method, v.id);
    if (e.later) pending.push({ clientId: e.c.id, date: addDays(date, e.later.days), amount: v.amount - e.payNow, method: e.later.method, visitId: v.id });
  }
};

for (let date = START; date <= END; date = addDays(date, 1)) {
  for (const p of pending.filter((x) => x.date === date)) pay(p.clientId, date, p.amount, p.method, p.visitId, 'in', 'Доплата за визит');
  runScripted(date);
  if (dow(date) === 0) continue;
  const target = monthTarget[date.slice(0, 7)] / 26;
  let n = Math.floor(target) + (rnd() < target % 1 ? 1 : 0);
  if (dow(date) === 6) n += rnd() < 0.5 ? 1 : 0;
  if (dow(date) === 1 && rnd() < 0.4) n -= 1;
  for (let i = 0; i < n && !dayFull(date); i++) {
    // клиент: новый или вернувшийся
    let client;
    const newChance = clients.length < 36 && moreClients.length ? 0.085 : 0;
    if (rnd() < newChance) { const [f, l] = moreClients.shift(); client = addClient(f, l, date); }
    else {
      const pool = clients.filter((c) => c.id !== dilnoza.id && c.firstSeen <= date && (lastVisit.get(c.id) ?? '0') < addDays(date, -9));
      if (!pool.length) continue;
      client = pick(pool);
    }
    const isNew = !lastVisit.has(client.id);
    const serviceId = isNew && rnd() < 0.45 ? 's-consult' : weighted(serviceMix);
    const sv = svc[serviceId];
    const discount = rnd() < 0.07 ? Math.round((sv.price * 0.1) / 50000) * 50000 : 0;
    const v = closeVisit({ client, date, serviceId, discount });
    lastVisit.set(client.id, date);
    // оплата
    const bal = balance(client.id, date) + v.amount; // баланс до начисления этого визита
    const due = Math.max(0, v.amount - Math.max(0, bal));
    if (due > 0) {
      const r = rnd();
      if (r < 0.1 && v.amount >= 450000) {
        const now = Math.max(50000, Math.round((due * (0.5 + rnd() * 0.2)) / 50000) * 50000);
        pay(client.id, date, now, weighted(methods), v.id);
        if (now < due) pending.push({ clientId: client.id, date: addDays(date, 5 + Math.floor(rnd() * 9)), amount: due - now, method: weighted(methods), visitId: v.id });
      } else if (r < 0.125 && v.amount >= 350000) {
        pending.push({ clientId: client.id, date: addDays(date, 10 + Math.floor(rnd() * 30)), amount: due, method: weighted(methods), visitId: v.id });
      } else pay(client.id, date, due, weighted(methods), v.id);
    }
    // договорённость о следующем шаге
    if (sv.prep && rnd() < 0.42) {
      const gap = serviceId === 's-botox' ? 120 : serviceId === 's-lips' ? 180 : 28;
      const from = addDays(date, gap - 4);
      const to = addDays(date, gap + 4);
      const text = serviceId === 's-botox' ? 'Написать о коррекции' : serviceId === 's-lips' ? 'Напомнить о контрольном осмотре' : 'Написать о следующей процедуре';
      const recent = to >= addDays(TODAY, -21);
      const result = to < TODAY ? (recent && rnd() < 0.45 ? 'просрочено' : 'сделано') : 'ждёт';
      agreements.push({ id: nid('ag', 'ag'), clientId: client.id, created: date, text, from, to, windowLabel: gap < 60 ? 'через 3–4 недели' : gap < 150 ? 'через 4 месяца' : 'через полгода', result });
    }
  }
}
visits.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

// ================= 6. Проверки по docs/domain.md =================
const fails = [];
const eq = (label, got, want) => { if (got !== want) fails.push(`${label}: получено ${got}, ожидалось ${want}`); };
const sum = (arr, f) => arr.reduce((n, x) => n + f(x), 0);
const cashOf = (cid, from = '0', to = '9') => sum(payments.filter((p) => p.clientId === cid && p.date >= from && p.date <= to), (p) => (p.type === 'in' ? p.amount : -p.amount));
const revOf = (cid, from = '0', to = '9') => sum(accruals.filter((a) => a.clientId === cid && a.date >= from && a.date <= to), (a) => a.amount);
const cogsOf = (cid, from = '0', to = '9') => sum(visits.filter((v) => v.clientId === cid && v.date >= from && v.date <= to), (v) => sum(v.batchUse, (u) => u.amount));

// по клиентке
eq('Дилноза: касса', cashOf(dilnoza.id), 3600000);
eq('Дилноза: выручка', revOf(dilnoza.id), 3600000);
eq('Дилноза: обязательство', balance(dilnoza.id), 0);
eq('Дилноза: себестоимость', cogsOf(dilnoza.id), 1300000);
eq('Дилноза: остаток после затрат', revOf(dilnoza.id) - cogsOf(dilnoza.id), 2300000);
eq('Дилноза: аванс утром 19.11', balance(dilnoza.id, '2026-11-18'), 2000000);
eq('Дилноза: аванс после приёма 19.11', balance(dilnoza.id, '2026-11-19'), 1000000);
// по месяцам
const months = [['2026-09', 4000000, 1000000, 400000, 3000000], ['2026-10', 0, 1000000, 400000, 2000000], ['2026-11', -400000, 1600000, 500000, 0]];
for (const [m, cash, rev, cogs, liab] of months) {
  eq(`Дилноза ${m}: касса`, cashOf(dilnoza.id, m + '-01', m + '-31'), cash);
  eq(`Дилноза ${m}: выручка`, revOf(dilnoza.id, m + '-01', m + '-31'), rev);
  eq(`Дилноза ${m}: себестоимость`, cogsOf(dilnoza.id, m + '-01', m + '-31'), cogs);
  eq(`Дилноза ${m}: обязательство на конец`, balance(dilnoza.id, m + '-31'), liab);
}
// склад контрольного примера
const outQty = (b) => sum(stockMoves.filter((m) => m.batchId === b.id && m.type === 'out'), (m) => m.qty);
const outSum = (b) => sum(stockMoves.filter((m) => m.batchId === b.id && m.type === 'out'), (m) => m.amount);
eq('Партия A: списано шт.', outQty(batchA), 5); eq('Партия A: списано сум', outSum(batchA), 2000000); eq('Партия A: остаток', stockLeft(batchA.id), 0);
eq('Партия B: списано шт.', outQty(batchB), 1); eq('Партия B: списано сум', outSum(batchB), 500000); eq('Партия B: остаток шт.', stockLeft(batchB.id), 4);
eq('Партия B: остаток сум', batchB.total - outSum(batchB), 2000000);
eq('Ревиталь: закупки = списано + остаток', batchA.total + batchB.total, outSum(batchA) + outSum(batchB) + 2000000);
// второй пример
const ex2 = visits.find((v) => v.clientId === nigora.id && v.date === '2026-11-10');
eq('Пример 2: сумма визита', ex2?.amount, 800000);
eq('Пример 2: оплата в день визита', sum(payments.filter((p) => p.visitId === ex2?.id && p.date === '2026-11-10'), (p) => p.amount), 500000);
eq('Пример 2: доплата через неделю', sum(payments.filter((p) => p.visitId === ex2?.id && p.date === '2026-11-17'), (p) => p.amount), 300000);
// весь кабинет
const cash = sum(payments, (p) => (p.type === 'in' ? p.amount : -p.amount));
const revenue = sum(accruals, (a) => a.amount);
const balances = clients.map((c) => balance(c.id));
const liabilities = sum(balances.filter((b) => b > 0), (b) => b);
const debts = -sum(balances.filter((b) => b < 0), (b) => b);
eq('Кабинет: касса = выручка + обязательства − долги', cash, revenue + liabilities - debts);
for (const p of preparations) {
  const bs = batches.filter((b) => b.prepId === p.id);
  const bought = sum(bs, (b) => b.total), written = sum(bs, (b) => outSum(b)), left = sum(bs, (b) => stockLeft(b.id) * b.unitCost);
  eq(`Склад ${p.name}: закупки = списано + остаток`, bought, written + left);
  for (const b of bs) if (stockLeft(b.id) < 0) fails.push(`Партия ${b.series}: отрицательный остаток`);
}
for (const x of [...payments, ...accruals, ...stockMoves]) if (!Number.isInteger(x.amount)) fails.push(`Нецелая сумма в ${x.id}`);
const ids = [...clients, ...visits, ...payments, ...accruals, ...batches, ...stockMoves].map((x) => x.id);
eq('Уникальные номера записей', new Set(ids).size, ids.length);

// ================= 7. Обрезка по «сегодня» (D-029) =================
// Полный сценарий выше проверен по docs/domain.md целиком (с пересчётом и возвратом Дилнозы 26.11).
// В выгрузку кабинета идёт только то, что уже случилось к CUT. Визиты позже CUT — записи без закрытия:
// без начислений, платежей, списаний и фото. Корректировка и возврат Дилнозы 26.11 — тоже будущее и уходят.
const past = (x) => x.date <= CUT;
const cutVisits = visits.filter(past);
const upcoming = visits.filter((v) => !past(v)).map((v) => ({ id: v.id.replace(/^v-/, 'a-'), visitOf: v.id, clientId: v.clientId, date: v.date, time: v.time, serviceId: v.lines[0].serviceId }));
const cutBatches = batches.filter((b) => b.received <= CUT);
const cutPlans = plans.map((plan) => {
  const steps = plan.steps.map((st) => {
    const future = st.visitId && !cutVisits.some((v) => v.id === st.visitId);
    const status = st.statusOnToday ?? (future ? 'записано' : st.status);
    const { statusOnToday, ...rest } = st;
    return { ...rest, status, visitId: future ? null : st.visitId, appointmentId: future ? st.visitId.replace(/^v-/, 'a-') : null };
  });
  const allDone = steps.every((st) => st.status === 'сделано' || st.status === 'отказ');
  return { ...plan, status: plan.status.startsWith('завершён') && allDone ? plan.status : (plan.status.startsWith('завершён') || plan.status.startsWith('прерван') ? 'идёт' : plan.status), steps };
});
const cabinet = {
  meta: {
    title: 'Демонстрационный кабинет Glow Data', note: 'Все люди, телефоны, процедуры и суммы вымышлены. Суммы в сумах, целые числа.',
    seed: SEED, period: { from: START, to: END }, today: CUT, scenarioDay: TODAY, generated: 'node docs/demo-data/generate.mjs',
    cut: `Данные обрезаны по ${CUT}: позже — только записи без закрытия (D-029).`,
  },
  services, preparations, clients: clients.filter((c) => c.firstSeen <= CUT || upcoming.some((a) => a.clientId === c.id)),
  visits: cutVisits, appointments: upcoming,
  payments: payments.filter(past), accruals: accruals.filter(past),
  batches: cutBatches, stockMoves: stockMoves.filter(past), agreements: agreements.filter((a) => a.created <= CUT), plans: cutPlans,
};

// ================= 7б. Поля клиента для блока «Клиенты» (чат K, D-034) =================
// Отдельный генератор случайных чисел от номера клиента: основной поток rnd() не сдвигается,
// поэтому визиты, деньги и склад остаются прежними. Все даты, метки и заметки вымышлены.
{
  const local = (key) => { let h = 2166136261; for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const tagPool = ['VIP', 'Чувствительная кожа', 'Приводит подруг', 'Любит утро', 'Опаздывает', 'Только наличные', 'Боится игл'];
  const channels = [['telegram', 5], ['whatsapp', 2], ['phone', 2], ['', 1]];
  const noteBank = [
    'Предпочитает время после 17:00, днём работает.', 'Просила напоминать за день — забывает о записи.',
    'После пилинга лёгкое покраснение 2 дня, это её норма.', 'Хочет к лету курс на шею и декольте.',
    'Пришла по рекомендации подруги, обещала привести сестру.', 'Не любит холодный гель, греть заранее.',
  ];
  const pickBy = (pairs, r) => { const sum = pairs.reduce((n, p) => n + p[1], 0); let x = r * sum; for (const [v, w] of pairs) if ((x -= w) <= 0) return v; return pairs[0][0]; };
  cabinet.clientNotes = [];
  cabinet.clients.forEach((c, index) => {
    const r = (salt) => local(c.id + ':' + salt);
    // День рождения: у четырёх клиентов — в ближайшие две недели после «сегодня», у остальных — равномерно по году.
    const year = 1984 + Math.floor(r('y') * 18);
    const soon = [2, 5, 11, 17].includes(index);
    const base = soon ? addDays(CUT, 1 + Math.floor(r('d') * 13)) : addDays('2026-01-01', Math.floor(r('d') * 365));
    const birthday = r('b') < 0.12 && !soon ? null : `${year}${base.slice(4)}`;
    const tags = tagPool.filter((_, k) => r('t' + k) < (k === 0 ? 0.12 : 0.16));
    c.birthday = birthday && birthday.endsWith('-02-29') ? birthday.replace('-02-29', '-02-28') : birthday;
    c.tags = tags; c.contactChannel = pickBy(channels, r('c')); c.createdOn = c.firstSeen <= CUT ? c.firstSeen : CUT;
    if (r('n') < 0.4) {
      const first = Math.floor(r('n1') * noteBank.length);
      cabinet.clientNotes.push({ id: `cn-${c.id}-1`, clientId: c.id, body: noteBank[first], pinned: r('p') < 0.5, created: addDays(c.createdOn, 3) });
    }
  });
  const dil = cabinet.clients.find((c) => c.id === dilnoza.id);
  Object.assign(dil, { birthday: '1991-12-02', tags: ['Чувствительная кожа', 'Приводит подруг'], contactChannel: 'telegram' });
  cabinet.clientNotes = cabinet.clientNotes.filter((n) => n.clientId !== dil.id);
  cabinet.clientNotes.push(
    { id: 'cn-c-01-1', clientId: dil.id, body: 'После процедуры — без солнца 3 дня. Напомнить про SPF.', pinned: true, created: '2026-09-10' },
    { id: 'cn-c-01-2', clientId: dil.id, body: 'Перенесла 05.11 на 19.11: командировка. Спрашивала про вечерние окна.', pinned: false, created: '2026-11-05' },
  );
}

cabinet.night2 = addNight2Data(cabinet);

// ================= 8. Проверки обрезанной выгрузки =================
{
  const c = cabinet;
  const bal = (cid) => sum(c.payments.filter((p) => p.clientId === cid), (p) => (p.type === 'in' ? p.amount : -p.amount)) - sum(c.accruals.filter((a) => a.clientId === cid), (a) => a.amount);
  const cashC = sum(c.payments, (p) => (p.type === 'in' ? p.amount : -p.amount));
  const revC = sum(c.accruals, (a) => a.amount);
  const bs = c.clients.map((x) => bal(x.id));
  eq('Обрезка: касса = выручка + обязательства − долги', cashC, revC + sum(bs.filter((b) => b > 0), (b) => b) + sum(bs.filter((b) => b < 0), (b) => b));
  eq('Обрезка: Дилноза — касса к 23.11', sum(c.payments.filter((p) => p.clientId === dilnoza.id), (p) => (p.type === 'in' ? p.amount : -p.amount)), 4000000);
  eq('Обрезка: Дилноза — выручка к 23.11', sum(c.accruals.filter((a) => a.clientId === dilnoza.id), (a) => a.amount), 3000000);
  eq('Обрезка: Дилноза — аванс на 23.11', bal(dilnoza.id), 1000000);
  for (const x of [...c.payments, ...c.accruals, ...c.stockMoves]) if (x.date > CUT) fails.push(`Обрезка: ${x.id} позже ${CUT}`);
  for (const v of c.visits) for (const u of v.batchUse) if (!c.stockMoves.some((m) => m.visitId === v.id && m.batchId === u.batchId)) fails.push(`Обрезка: у визита ${v.id} нет списания`);
  const known = new Set([...c.visits.map((v) => v.id)]);
  for (const x of [...c.payments, ...c.accruals, ...c.stockMoves]) if (x.visitId && !known.has(x.visitId)) fails.push(`Обрезка: ${x.id} ссылается на будущий визит`);
  const cids = new Set(c.clients.map((x) => x.id));
  for (const x of [...c.visits, ...c.appointments, ...c.payments, ...c.accruals, ...c.agreements, ...c.plans]) if (!cids.has(x.clientId)) fails.push(`Обрезка: ${x.id} без клиента`);
  for (const p of preparations) {
    const pbs = c.batches.filter((b) => b.prepId === p.id);
    for (const b of pbs) {
      const left = sum(c.stockMoves.filter((m) => m.batchId === b.id), (m) => Math.round(m.qty * 1000) * (m.type === 'in' ? 1 : -1));
      if (left < 0) fails.push(`Обрезка: партия ${b.series} ушла в минус`);
    }
  }
}

const fmt = (n) => n.toLocaleString('ru-RU').replace(/ /g, ' ');
const here = dirname(fileURLToPath(import.meta.url));
if (fails.length) { console.error('ПРОВЕРКИ НЕ ПРОШЛИ:\n' + fails.join('\n')); process.exit(1); }
const agg = aggregate(cabinet);
const outputs = [['demo-cabinet.json', cabinet], ['demo-summary.json', agg]];
for (const [name, value] of outputs) {
  const path = join(here, name);
  const content = JSON.stringify(value, null, 1);
  if (process.argv.includes('--check')) {
    if (readFileSync(path, 'utf8') !== content) {
      console.error(`${name} отличается от генератора. Запустите node docs/demo-data/generate.mjs.`);
      process.exit(1);
    }
  } else {
    writeFileSync(path, content);
  }
}
console.log('Все проверки по docs/domain.md пройдены на полном сценарии; обрезка по ' + CUT + ' проверена.');
console.log(`Полный сценарий: клиентов ${clients.length}, визитов ${visits.length}, платежей ${payments.length}`);
console.log(`Выгрузка: клиентов ${cabinet.clients.length}, заметок ${cabinet.clientNotes.length}, визитов ${cabinet.visits.length}, записей впереди ${cabinet.appointments.length}, платежей ${cabinet.payments.length}, партий ${cabinet.batches.length}, договорённостей ${cabinet.agreements.length}, планов ${cabinet.plans.length}`);
console.log(`Касса ${fmt(agg.year.cash)} · выручка ${fmt(agg.year.revenue)} · авансы ${fmt(agg.year.advancesEnd)} · долги ${fmt(agg.year.debtsEnd)}`);
console.log('Месяц      Касса        Выручка      Препараты    После затрат  Визитов');
for (const m of agg.months) console.log(`${m.key}  ${fmt(m.cash).padStart(12)} ${fmt(m.revenue).padStart(12)} ${fmt(m.cogs).padStart(12)} ${fmt(m.margin).padStart(12)} ${String(m.visits).padStart(6)}`);
