// Издание 8: данные для глав «Клиенты», «Аналитика», «Препараты».
// Считаются из docs/demo-data/demo-cabinet.json по тем же правилам, что в приложении
// (web/lib/analytics.ts, web/lib/stock.ts, web/components/clients). Выдуманных чисел нет.
const sum = (a, f) => a.reduce((n, x) => n + f(x), 0);
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const MON = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const MON_FULL = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];

export function v8data(cab) {
  const { visits, payments, accruals, services, clients, meta, batches, stockMoves, preparations, appointments, agreements, plans, clientNotes } = cab;
  const today = meta.today, from = meta.period.from;
  const closed = visits.filter((v) => (!v.status || v.status === 'закрыт') && v.date <= today);
  const sv = Object.fromEntries(services.map((s) => [s.id, s]));
  const signed = (p) => (p.type === 'in' ? p.amount : -p.amount);
  const keys = []; for (let k = from.slice(0, 7); k <= today.slice(0, 7);) { keys.push(k); const [y, m] = k.split('-').map(Number); k = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; }
  const inM = (x, k) => x.date.slice(0, 7) === k;
  const firstVisit = {}; for (const v of [...closed].sort((a, b) => a.date.localeCompare(b.date))) firstVisit[v.clientId] ??= v.date;

  /* ---------- Аналитика ---------- */
  const months = keys.map((k) => {
    const vs = closed.filter((v) => inM(v, k)), ids = new Set(vs.map((v) => v.clientId));
    const revenue = sum(accruals.filter((a) => inM(a, k) && a.date <= today), (a) => a.amount);
    const cash = sum(payments.filter((p) => inM(p, k) && p.date <= today), signed);
    const fresh = [...ids].filter((id) => firstVisit[id]?.slice(0, 7) === k).length;
    return { key: k, label: MON[Number(k.slice(5)) - 1], full: MON_FULL[Number(k.slice(5)) - 1], year: k.slice(0, 4), visits: vs.length, clients: ids.size, fresh, back: ids.size - fresh, revenue, cash, avg: vs.length ? Math.round(sum(vs, (v) => v.amount) / vs.length) : 0, partial: k === today.slice(0, 7) };
  });
  const total = { visits: closed.length, clients: new Set(closed.map((v) => v.clientId)).size, revenue: sum(accruals.filter((a) => a.date <= today), (a) => a.amount) };
  total.avg = Math.round(sum(closed, (v) => v.amount) / closed.length);
  const best = [...months].sort((a, b) => b.revenue - a.revenue)[0], worst = [...months].sort((a, b) => a.revenue - b.revenue)[0];

  // Ступени цен — трети цен визитов периода
  const prices = closed.map((v) => v.amount).sort((a, b) => a - b);
  const q = (p) => prices[Math.floor(p * (prices.length - 1))];
  const t1 = q(1 / 3), t2 = q(2 / 3);
  const tiers = months.map((m) => { const vs = closed.filter((v) => inM(v, m.key)); const n = vs.length || 1; return { key: m.key, cheap: Math.round((vs.filter((v) => v.amount <= t1).length / n) * 100), mid: Math.round((vs.filter((v) => v.amount > t1 && v.amount <= t2).length / n) * 100), high: Math.round((vs.filter((v) => v.amount > t2).length / n) * 100), avg: m.avg }; });

  // Часть месяца: первая половина (1–15) против второй
  const allDays = []; for (let d = from; d <= today; d = addDays(d, 1)) allDays.push(d);
  const firstHalf = (d) => Number(d.slice(8)) <= 15;
  const h1 = { visits: closed.filter((v) => firstHalf(v.date)).length, revenue: sum(closed.filter((v) => firstHalf(v.date)), (v) => v.amount), days: allDays.filter(firstHalf).length };
  const half = { visitsShare: Math.round((h1.visits / closed.length) * 100), revenueShare: Math.round((h1.revenue / sum(closed, (v) => v.amount)) * 100), daysShare: Math.round((h1.days / allDays.length) * 100), h1Visits: h1.visits, n: closed.length,
    perDay1: h1.visits / h1.days, perDay2: (closed.length - h1.visits) / (allDays.length - h1.days) };
  // доверительная проверка: доля визитов против доли дней, 95 %
  const pDays = h1.days / allDays.length, se = Math.sqrt((pDays * (1 - pDays)) / closed.length), z = (h1.visits / closed.length - pDays) / se;
  half.verdict = closed.length < 60 ? 'мало' : z > 1.96 ? 'да' : z < -1.96 ? 'наоборот' : 'нет';
  const dom = Array.from({ length: 31 }, (_, i) => { const occ = allDays.filter((d) => Number(d.slice(8)) === i + 1).length; const n = closed.filter((v) => Number(v.date.slice(8)) === i + 1).length; return { day: i + 1, avg: occ ? n / occ : 0, n, occ }; });
  const dec = [[1, 10], [11, 20], [21, 31]].map(([a, b]) => { const occ = allDays.filter((d) => +d.slice(8) >= a && +d.slice(8) <= b).length; const n = closed.filter((v) => +v.date.slice(8) >= a && +v.date.slice(8) <= b).length; return { a, b, perDay: n / occ, n }; });
  const domHeat = keys.map((k) => ({ key: k, label: MON[Number(k.slice(5)) - 1], cells: Array.from({ length: 31 }, (_, i) => { const d = `${k}-${String(i + 1).padStart(2, '0')}`; const valid = new Date(d + 'T00:00:00Z').getUTCDate() === i + 1 && d <= today; return valid ? closed.filter((v) => v.date === d).length : null; }) }));

  // Дни и часы
  const hours = [...new Set(closed.map((v) => v.time.slice(0, 2)))].sort();
  const wdHeat = Array.from({ length: 7 }, (_, w) => hours.map((h) => closed.filter((v) => (new Date(v.date + 'T00:00:00Z').getUTCDay() + 6) % 7 === w && v.time.slice(0, 2) === h).length));
  const wdCount = Array.from({ length: 7 }, (_, w) => allDays.filter((d) => (new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7 === w).length);
  const wdAvg = wdHeat.map((r, w) => sum(r, (x) => x) / wdCount[w]);

  // Клиенты: повтор за 60 дней, перерыв, 20 % клиентов, источники, кого вернуть
  const byClient = {}; for (const v of closed) (byClient[v.clientId] ||= []).push(v.date);
  Object.values(byClient).forEach((a) => a.sort());
  const gaps = Object.values(byClient).flatMap((a) => a.slice(1).map((d, i) => days(a[i], d)));
  const eligible = closed.filter((v) => addDays(v.date, 60) <= today || (byClient[v.clientId] || []).some((d) => d > v.date));
  const repeated = eligible.filter((v) => (byClient[v.clientId] || []).some((d) => d > v.date && days(v.date, d) <= 60));
  const revBy = clients.map((c) => ({ id: c.id, rev: sum(accruals.filter((a) => a.clientId === c.id && a.date <= today), (a) => a.amount) })).sort((a, b) => b.rev - a.rev);
  const top20 = Math.ceil(revBy.filter((r) => r.rev > 0).length * 0.2);
  const topShare = Math.round((sum(revBy.slice(0, top20), (r) => r.rev) / total.revenue) * 100);
  const sources = [...new Set(clients.map((c) => c.source))].map((s) => ({ name: s, clients: clients.filter((c) => c.source === s).length, revenue: sum(revBy.filter((r) => clients.find((c) => c.id === r.id).source === s), (r) => r.rev) })).sort((a, b) => b.revenue - a.revenue);
  const booked = new Set(appointments.filter((a) => a.date > today).map((a) => a.clientId));
  const winback = clients.filter((c) => byClient[c.id] && days(byClient[c.id].at(-1), today) >= 90 && !booked.has(c.id)).map((c) => ({ name: c.name, last: byClient[c.id].at(-1) }));

  // Услуги
  const svcRows = services.map((s) => {
    const as = accruals.filter((a) => a.serviceId === s.id && a.date <= today), vs = closed.filter((v) => v.lines.some((l) => l.serviceId === s.id));
    const revenue = sum(as, (a) => a.amount), cogs = sum(vs, (v) => sum(v.batchUse, (u) => u.amount));
    return { id: s.id, name: s.name, revenue, visits: vs.length, avg: vs.length ? Math.round(revenue / vs.length) : 0, cogs, margin: revenue - cogs, season: keys.map((k) => vs.filter((v) => inM(v, k)).length) };
  }).sort((a, b) => b.revenue - a.revenue);

  const analytics = { keys, months, total, best, worst, t1, t2, tiers, half, dom, dec, domHeat, hours, wdHeat, wdAvg, gapMedian: median(gaps), gapsN: gaps.length, repeatPct: Math.round((repeated.length / eligible.length) * 100), repeatN: repeated.length, eligibleN: eligible.length, topShare, sources, winback, svcRows };

  /* ---------- Препараты ---------- */
  const leftOf = (bid) => sum(stockMoves.filter((m) => m.batchId === bid && m.date <= today), (m) => (m.type === 'in' ? m.qty : -m.qty));
  const outs = stockMoves.filter((m) => m.type === 'out' && m.date <= today);
  const batchRows = batches.filter((b) => b.received <= today).map((b) => ({ ...b, left: leftOf(b.id), leftAmount: leftOf(b.id) * b.unitCost, daysLeft: days(today, b.expires) }));
  const vById = Object.fromEntries(visits.map((v) => [v.id, v]));
  const cById = Object.fromEntries(clients.map((c) => [c.id, c]));
  const preps = preparations.map((p) => {
    const bs = batchRows.filter((b) => b.prepId === p.id), live = bs.filter((b) => b.left > 0);
    const myOuts = outs.filter((m) => bs.some((b) => b.id === m.batchId));
    const used30 = sum(myOuts.filter((m) => m.date > addDays(today, -30)), (m) => m.qty), used90 = sum(myOuts.filter((m) => m.date > addDays(today, -90)), (m) => m.qty);
    const leftQty = sum(live, (b) => b.left), perDay = used90 / 90;
    const monthly = keys.map((k) => sum(myOuts.filter((m) => m.date.slice(0, 7) === k), (m) => m.qty));
    const svcs = [...new Set(myOuts.map((m) => vById[m.visitId]).filter(Boolean).map((v) => sv[v.lines[0].serviceId].name))];
    const series = live.map((b) => ({ series: b.series, label: b.label, expires: b.expires, left: b.left, qty: b.qty, unitCost: b.unitCost,
      who: outs.filter((m) => m.batchId === b.id).map((m) => { const v = vById[m.visitId]; return v ? { date: m.date, client: cById[v.clientId].name, cid: v.clientId, qty: m.qty } : null; }).filter(Boolean) }));
    const nearest = live.map((b) => b.expires).sort()[0] || null;
    return { id: p.id, name: p.name, unit: p.unit, leftQty, leftAmount: sum(live, (b) => b.leftAmount), liveBatches: live.length, usedBatches: bs.length - live.length, used30, enoughDays: perDay ? Math.floor(leftQty / perDay) : null, nearest, monthly, svcs, series };
  });
  const usedAmount30 = sum(outs.filter((m) => m.date > addDays(today, -30)), (m) => m.amount), usedAmountPrev30 = sum(outs.filter((m) => m.date > addDays(today, -60) && m.date <= addDays(today, -30)), (m) => m.amount);
  const live = batchRows.filter((b) => b.left > 0);
  const bands = [['Истёк', -1e9, -1], ['До 30 дней', 0, 30], ['31–90 дней', 31, 90], ['3–6 месяцев', 91, 183], ['Позже', 184, 1e9]].map(([l, a, b]) => { const bs = live.filter((x) => x.daysLeft >= a && x.daysLeft <= b); return { label: l, n: bs.length, amount: sum(bs, (x) => x.leftAmount) }; });
  const moveDays = [...new Set(stockMoves.filter((m) => m.date <= today).map((m) => m.date))].sort().reverse().slice(0, 4).map((date) => ({ date, moves: stockMoves.filter((m) => m.date === date).map((m) => { const b = batches.find((x) => x.id === m.batchId), p = preparations.find((x) => x.id === b.prepId), v = vById[m.visitId]; return { type: m.type, qty: m.qty, amount: m.amount, prep: p.name, unit: p.unit, label: b.label, series: b.series, client: v ? cById[v.clientId].name : null }; }) }));
  const stock = { preps, bands, moveDays, total: sum(live, (b) => b.leftAmount), liveN: live.length, ending: preps.filter((p) => p.enoughDays != null && p.enoughDays < 30 && p.leftQty > 0).length, soon: live.filter((b) => b.daysLeft <= 90).length, expired: live.filter((b) => b.daysLeft < 0).length, usedAmount30, usedAmountPrev30, batchRows: live };

  /* ---------- Клиенты: статус считается сам (web/lib/clients.ts, summarize) ---------- */
  const STATUS = { course: 'На курсе', new: 'Новый', regular: 'Постоянный', due: 'Пора написать', lost: 'Давно без визита' };
  const birthdayIn = (b) => { if (!b) return null; const y = +today.slice(0, 4); const at = (yy) => `${yy}-${b.slice(5)}`; const n = days(today, at(y)); return n >= 0 ? n : days(today, at(y + 1)); };
  const people = clients.map((c) => {
    const vs = closed.filter((v) => v.clientId === c.id).sort((a, b) => a.date.localeCompare(b.date));
    const first = vs[0]?.date ?? null, last = vs.at(-1)?.date ?? null;
    const interval = vs.length >= 2 ? Math.round(days(first, last) / (vs.length - 1)) : null;
    const rhythm = Math.max(14, interval ?? 45), dueAfter = rhythm + Math.max(7, Math.round(rhythm / 4));
    const since = last ? days(last, today) : null;
    const next = appointments.filter((a) => a.clientId === c.id && a.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0] || null;
    const plan = plans.find((p) => p.clientId === c.id && p.status === 'идёт');
    const planDone = plan ? plan.steps.filter((st) => st.status === 'сделано' || (st.visitId && vById[st.visitId] && vById[st.visitId].date <= today)).length : 0;
    let status;
    if (plan && planDone < plan.steps.length) status = 'course';
    else if (vs.length === 0 || (vs.length === 1 && (since ?? 0) <= 60)) status = 'new';
    else if (next) status = 'regular';
    else if ((since ?? 0) > Math.max(120, rhythm * 3)) status = 'lost';
    else if ((since ?? 0) >= dueAfter) status = 'due';
    else status = 'regular';
    const revenue = sum(accruals.filter((a) => a.clientId === c.id && a.date <= today), (a) => a.amount);
    const cash = sum(payments.filter((p) => p.clientId === c.id && p.date <= today), signed);
    const photoVisits = vs.filter((v) => v.photos && v.photos.some((p) => p.type === 'до') && v.photos.some((p) => p.type === 'после'));
    const ag = agreements.filter((a) => a.clientId === c.id);
    return { id: c.id, name: c.name, first: c.firstName, phone: c.phone, source: c.source, tags: c.tags || [], channel: c.contactChannel, contra: c.contraindications || '', birthday: c.birthday, bIn: birthdayIn(c.birthday),
      visits: vs.length, firstVisit: first, last, lastService: vs.at(-1) ? sv[vs.at(-1).lines[0].serviceId].name : null, interval, rhythm, dueAfter, since, status, statusLabel: STATUS[status],
      next: next ? { date: next.date, time: next.time, service: sv[next.serviceId]?.name } : null, plan: plan ? { name: plan.name, done: planDone, total: plan.steps.length } : null,
      revenue, balance: cash - revenue, avg: vs.length ? Math.round(sum(vs, (v) => v.amount) / vs.length) : 0,
      pairs: photoVisits.map((v) => ({ date: v.date, service: sv[v.lines[0].serviceId].name, angle: v.photos.find((p) => p.type === 'до').angle || '' })),
      notes: clientNotes.filter((n) => n.clientId === c.id), agreementsOpen: ag.filter((a) => a.result === 'ждёт').length, agreementsDone: ag.filter((a) => a.result !== 'ждёт').length };
  });
  const segs = {
    all: () => true, due: (c) => c.status === 'due', debt: (c) => c.balance < 0, booked: (c) => !!c.next, new: (c) => c.status === 'new', course: (c) => c.status === 'course',
    regular: (c) => c.status === 'regular', lost: (c) => c.status === 'lost', advance: (c) => c.balance > 0, birthday: (c) => c.bIn !== null && c.bIn <= 14,
  };
  const segCounts = Object.fromEntries(Object.entries(segs).map(([k, f]) => [k, people.filter(f).length]));
  const d30 = addDays(today, -30), d60 = addDays(today, -60);
  const v30 = closed.filter((v) => v.date > d30), v60 = closed.filter((v) => v.date > d60 && v.date <= d30);
  const pulse = { all: clients.length, new30: people.filter((c) => c.firstVisit && c.firstVisit > d30).length, newPrev: people.filter((c) => c.firstVisit && c.firstVisit > d60 && c.firstVisit <= d30).length,
    back30: new Set(v30.filter((v) => firstVisit[v.clientId] <= d30).map((v) => v.clientId)).size, backPrev: new Set(v60.filter((v) => firstVisit[v.clientId] <= d60).map((v) => v.clientId)).size,
    avg30: v30.length ? Math.round(sum(v30, (v) => v.amount) / v30.length) : 0, avgPrev: v60.length ? Math.round(sum(v60, (v) => v.amount) / v60.length) : 0, due: segCounts.due, lost: segCounts.lost };
  // История клиента: одна лента событий
  const historyOf = (id) => {
    const ev = [];
    closed.filter((v) => v.clientId === id).forEach((v) => { ev.push({ date: v.date, kind: 'visit', title: sv[v.lines[0].serviceId].name, sub: `${v.time} · ${v.amount.toLocaleString('ru-RU').replace(/\s/g, ' ')} сум` }); if (v.photos?.length) ev.push({ date: v.date, kind: 'photo', title: `Фото: ${v.photos.length}`, sub: v.photos.map((p) => p.type).join(', ') }); });
    payments.filter((p) => p.clientId === id && p.date <= today).forEach((p) => ev.push({ date: p.date, kind: 'money', title: p.type === 'in' ? 'Оплата' : 'Возврат', sub: `${p.method} · ${p.amount.toLocaleString('ru-RU').replace(/\s/g, ' ')} сум`, amount: p.type === 'in' ? p.amount : -p.amount }));
    appointments.filter((a) => a.clientId === id && a.date >= today).forEach((a) => ev.push({ date: a.date, kind: 'booking', title: 'Запись впереди', sub: `${a.time} · ${sv[a.serviceId]?.name}` }));
    agreements.filter((a) => a.clientId === id).forEach((a) => ev.push({ date: a.created, kind: 'agreement', title: `Договорились: ${a.text}`, sub: a.result }));
    clientNotes.filter((n) => n.clientId === id).forEach((n) => ev.push({ date: n.created, kind: 'note', title: n.body, sub: n.pinned ? 'заметка · закреплена' : 'заметка' }));
    return ev.sort((a, b) => b.date.localeCompare(a.date));
  };

  return { analytics, stock, today, firstVisit, byClient, people, segCounts, pulse, historyOf, STATUS };
}
