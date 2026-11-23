// Сводки по демонстрационному кабинету. Один источник чисел для брендбука и UI kit.
// Используется генератором (demo-summary.json) и сборкой книги.
const MONTHS = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
const MONTHS_FULL = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const sum = (arr, f) => arr.reduce((n, x) => n + f(x), 0);
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const lastDay = (key) => { const [y, m] = key.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };

export function aggregate(cab) {
  const { clients, visits, payments, accruals, batches, stockMoves, services, preparations, agreements, plans, meta } = cab;
  const cl = Object.fromEntries(clients.map((c) => [c.id, c]));
  const sv = Object.fromEntries(services.map((s) => [s.id, s]));
  const pr = Object.fromEntries(preparations.map((p) => [p.id, p]));
  const bt = Object.fromEntries(batches.map((b) => [b.id, b]));
  const signed = (p) => (p.type === 'in' ? p.amount : -p.amount);
  const balanceAt = (cid, upTo) => sum(payments.filter((p) => p.clientId === cid && p.date <= upTo), signed) - sum(accruals.filter((a) => a.clientId === cid && a.date <= upTo), (a) => a.amount);
  const liabAt = (upTo) => { let adv = 0, debt = 0; for (const c of clients) { const b = balanceAt(c.id, upTo); if (b > 0) adv += b; else debt -= b; } return { adv, debt }; };
  const inRange = (x, from, to) => x.date >= from && x.date <= to;

  // ---- месяцы ----
  const keys = [];
  for (let d = meta.period.from.slice(0, 7); d <= meta.period.to.slice(0, 7);) {
    keys.push(d);
    let [y, m] = d.split('-').map(Number); m++; if (m > 12) { m = 1; y++; }
    d = `${y}-${String(m).padStart(2, '0')}`;
  }
  const periodStats = (from, to) => {
    const ps = payments.filter((p) => inRange(p, from, to));
    const vs = visits.filter((v) => inRange(v, from, to));
    const byMethod = {};
    for (const p of ps) if (p.type === 'in') byMethod[p.method] = (byMethod[p.method] ?? 0) + p.amount;
    const cashIn = sum(ps.filter((p) => p.type === 'in'), (p) => p.amount);
    const refunds = sum(ps.filter((p) => p.type === 'refund'), (p) => p.amount);
    const revenue = sum(accruals.filter((a) => inRange(a, from, to)), (a) => a.amount);
    const cogs = sum(vs, (v) => sum(v.batchUse, (u) => u.amount));
    const end = liabAt(to);
    const before = liabAt(addDays(from, -1));
    return {
      from, to, byMethod, cashIn, refunds, cash: cashIn - refunds, revenue, cogs, margin: revenue - cogs,
      advancesEnd: end.adv, debtsEnd: end.debt, dAdvances: end.adv - before.adv, dDebts: end.debt - before.debt,
      visits: vs.length, clients: new Set(vs.map((v) => v.clientId)).size,
      newClients: clients.filter((c) => c.firstSeen >= from && c.firstSeen <= to).length,
      avgCheck: vs.length ? Math.round(sum(vs, (v) => v.amount) / vs.length / 1000) * 1000 : 0,
    };
  };
  const months = keys.map((key) => {
    const m = Number(key.slice(5)) - 1;
    return { key, label: MONTHS[m], full: MONTHS_FULL[m], year: key.slice(0, 4), ...periodStats(`${key}-01`, `${key}-${lastDay(key)}`) };
  });

  // ---- дни двух последних месяцев: накопленная выручка и касса ----
  const daily = (key) => {
    const out = []; let accR = 0, accC = 0;
    for (let d = 1; d <= lastDay(key); d++) {
      const date = `${key}-${String(d).padStart(2, '0')}`;
      const r = sum(accruals.filter((a) => a.date === date), (a) => a.amount);
      const c = sum(payments.filter((p) => p.date === date), signed);
      accR += r; accC += c;
      out.push({ d, revenue: r, cash: c, cumRevenue: accR, cumCash: accC, visits: visits.filter((v) => v.date === date).length });
    }
    return out;
  };
  const cur = keys[keys.length - 1], prev = keys[keys.length - 2];

  // ---- услуги ----
  const byService = (from, to) => {
    const rows = services.map((s) => {
      const as = accruals.filter((a) => a.serviceId === s.id && inRange(a, from, to));
      const vs = visits.filter((v) => inRange(v, from, to) && v.lines.some((l) => l.serviceId === s.id));
      return { id: s.id, name: s.name, revenue: sum(as, (a) => a.amount), visits: vs.length, cogs: sum(vs, (v) => sum(v.batchUse, (u) => u.amount)) };
    }).sort((a, b) => b.revenue - a.revenue);
    const total = sum(rows, (r) => r.revenue);
    // доли округляются так, чтобы сумма была ровно 100
    const raw = rows.map((r) => (total ? (r.revenue / total) * 100 : 0));
    const fl = raw.map(Math.floor); let rest = 100 - sum(fl, (x) => x);
    raw.map((x, i) => [x - fl[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rest > 0 && total) { fl[i]++; rest--; } });
    rows.forEach((r, i) => { r.share = fl[i]; r.margin = r.revenue - r.cogs; });
    return { total, rows };
  };

  // ---- загрузка: день недели × время ----
  const slots = ['10:00', '10:30', '11:30', '12:30', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00'];
  const heat = Array.from({ length: 6 }, () => slots.map(() => 0));
  for (const v of visits) { const wd = (new Date(v.date + 'T00:00:00Z').getUTCDay() + 6) % 7; const si = slots.indexOf(v.time); if (wd < 6 && si >= 0) heat[wd][si]++; }

  // ---- склад ----
  const left = (bid, upTo = '9') => sum(stockMoves.filter((m) => m.batchId === bid && m.date <= upTo), (m) => Math.round(m.qty * 1000) * (m.type === 'in' ? 1 : -1)) / 1000;
  const batchRows = batches.map((b) => {
    const outs = stockMoves.filter((m) => m.batchId === b.id && m.type === 'out').sort((a, b2) => a.date.localeCompare(b2.date));
    let milli = b.qty * 1000; const timeline = [{ date: b.received, left: b.qty }];
    for (const m of outs) { milli -= Math.round(m.qty * 1000); timeline.push({ date: m.date, left: milli / 1000, client: cl[visits.find((v) => v.id === m.visitId)?.clientId]?.firstName ?? '' }); }
    return {
      id: b.id, prepId: b.prepId, prep: pr[b.prepId].name, unit: pr[b.prepId].unit, label: b.label, series: b.series, received: b.received, expires: b.expires,
      qty: b.qty, left: left(b.id), total: b.total, unitCost: b.unitCost, written: sum(outs, (m) => m.amount), leftAmount: left(b.id) * b.unitCost, timeline,
    };
  });
  const stock = preparations.map((p) => {
    const bs = batchRows.filter((b) => b.prepId === p.id);
    return { id: p.id, name: p.name, unit: p.unit, bought: sum(bs, (b) => b.total), written: sum(bs, (b) => b.written), leftAmount: sum(bs, (b) => b.leftAmount), leftQty: sum(bs, (b) => b.left), batches: bs.length, active: bs.filter((b) => b.left > 0).map((b) => b.label) };
  });

  // ---- клиенты ----
  const end = meta.period.to;
  const clientRows = clients.map((c) => {
    const vs = visits.filter((v) => v.clientId === c.id);
    const last = vs[vs.length - 1];
    const next = agreements.filter((a) => a.clientId === c.id && a.result === 'ждёт').sort((a, b) => a.from.localeCompare(b.from))[0];
    return {
      id: c.id, name: c.name, firstName: c.firstName, phone: c.phone, source: c.source, since: c.firstSeen,
      visits: vs.length, lastVisit: last?.date ?? null, lastService: last ? sv[last.lines[0].serviceId].name : null,
      revenue: sum(accruals.filter((a) => a.clientId === c.id), (a) => a.amount), balance: balanceAt(c.id, end),
      next: next ? { text: next.text, from: next.from, to: next.to, label: next.windowLabel } : null,
    };
  });

  // ---- операции последнего месяца ----
  const curFrom = `${cur}-01`, curTo = `${cur}-${lastDay(cur)}`;
  const ops = [];
  for (const p of payments.filter((x) => inRange(x, curFrom, curTo))) {
    ops.push({ date: p.date, client: cl[p.clientId].name, cid: p.clientId, kind: p.type === 'in' ? (p.visitId ? 'Оплата' : 'Аванс') : 'Возврат', title: p.note || (p.visitId ? sv[visits.find((v) => v.id === p.visitId).lines[0].serviceId].name : 'Платёж'), method: p.method, cash: signed(p), revenue: 0, id: p.id });
  }
  for (const a of accruals.filter((x) => inRange(x, curFrom, curTo))) {
    const v = visits.find((x) => x.id === a.visitId);
    ops.push({ date: a.date, client: cl[a.clientId].name, cid: a.clientId, kind: a.kind === 'service' ? 'Начисление' : 'Пересчёт', title: a.note && a.kind !== 'service' ? a.note : sv[a.serviceId].name, method: '', cash: 0, revenue: a.amount, cogs: v ? sum(v.batchUse, (u) => u.amount) : 0, batch: v?.batchUse[0] ? `${pr[bt[v.batchUse[0].batchId].prepId].name}, партия ${bt[v.batchUse[0].batchId].label}` : '', id: a.id });
  }
  ops.sort((a, b) => (a.date + a.id).localeCompare(b.date + b.id));

  // ---- день сценария ----
  const today = meta.today;
  const todayVisits = visits.filter((v) => v.date === today).map((v) => ({
    time: v.time, client: cl[v.clientId].name, firstName: cl[v.clientId].firstName, cid: v.clientId, service: sv[v.lines[0].serviceId].name, minutes: sv[v.lines[0].serviceId].minutes,
    amount: v.amount, note: v.note, balanceBefore: balanceAt(v.clientId, addDays(today, -1)),
    batch: v.batchUse[0] ? { label: bt[v.batchUse[0].batchId].label, prep: pr[bt[v.batchUse[0].batchId].prepId].name } : null,
    visitsBefore: visits.filter((x) => x.clientId === v.clientId && x.date < today).length,
  }));
  const todayAgreements = agreements.filter((a) => a.created < today && ((a.from <= today && a.to >= today && a.result !== 'сделано') || a.result === 'просрочено'))
    .map((a) => ({ client: cl[a.clientId].name, cid: a.clientId, text: a.text, from: a.from, to: a.to, label: a.windowLabel, overdue: a.to < today }))
    .sort((a, b) => a.to.localeCompare(b.to));
  const week = [];
  for (let i = -3; i <= 3; i++) { const d = addDays(today, i); week.push({ date: d, visits: visits.filter((v) => v.date === d).length }); }

  // ---- контрольный пример ----
  const dil = clients.find((c) => c.firstName === 'Дилноза');
  const dilLedger = [];
  {
    let bal = 0;
    const events = [
      ...payments.filter((p) => p.clientId === dil.id).map((p) => ({ date: p.date, o: p.type === 'in' ? 0 : 3, title: p.type === 'in' ? 'Аванс' : 'Возврат', cash: signed(p), revenue: 0, cogs: null })),
      ...accruals.filter((a) => a.clientId === dil.id).map((a) => {
        const v = visits.find((x) => x.id === a.visitId);
        return { date: a.date, o: a.kind === 'service' ? 1 : 2, title: v ? `${v.note.split('.')[0]}, партия ${bt[v.batchUse[0].batchId].label}` : 'Пересчёт 3 × 200 000', cash: 0, revenue: a.amount, cogs: v ? v.batchUse[0].amount : null };
      }),
    ].sort((a, b) => (a.date + a.o).localeCompare(b.date + b.o));
    for (const e of events) { bal += e.cash - e.revenue; dilLedger.push({ ...e, liability: bal, margin: e.cogs != null ? e.revenue - e.cogs : (e.revenue || null) }); }
  }
  const dilMonths = ['2026-09', '2026-10', '2026-11'].map((k) => {
    const f = `${k}-01`, t = `${k}-${lastDay(k)}`;
    const cash = sum(payments.filter((p) => p.clientId === dil.id && inRange(p, f, t)), signed);
    const revenue = sum(accruals.filter((a) => a.clientId === dil.id && inRange(a, f, t)), (a) => a.amount);
    const cogs = sum(visits.filter((v) => v.clientId === dil.id && inRange(v, f, t)), (v) => sum(v.batchUse, (u) => u.amount));
    return { key: k, full: MONTHS_FULL[Number(k.slice(5)) - 1], cash, revenue, cogs, margin: revenue - cogs, liability: balanceAt(dil.id, t) };
  });

  const year = periodStats(meta.period.from, meta.period.to);
  return {
    meta: { ...meta, clients: clients.length, visits: visits.length },
    year, months, cur: { key: cur, days: daily(cur) }, prev: { key: prev, days: daily(prev) },
    services: { cur: byService(curFrom, curTo), year: byService(meta.period.from, meta.period.to) },
    heat: { slots, days: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'], cells: heat },
    stock, batches: batchRows, clients: clientRows, ops,
    today: { date: today, visits: todayVisits, agreements: todayAgreements, week },
    dilnoza: { id: dil.id, name: dil.name, phone: dil.phone, notes: dil.notes, contraindications: dil.contraindications, ledger: dilLedger, months: dilMonths, plan: plans.find((p) => p.clientId === dil.id), balanceMorning: balanceAt(dil.id, addDays(today, -1)), balanceAfter: balanceAt(dil.id, today) },
    plans: plans.map((p) => ({ ...p, client: cl[p.clientId].name })),
    debtors: clientRows.filter((c) => c.balance < 0).sort((a, b) => a.balance - b.balance),
    advances: clientRows.filter((c) => c.balance > 0).sort((a, b) => b.balance - a.balance),
  };
}
