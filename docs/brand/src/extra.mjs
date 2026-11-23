// Дополнительные сводки для издания 7: новые виды графиков, выбор периода, удержание.
// Считаются из того же demo-cabinet.json, что и aggregate.mjs. Выдуманных чисел нет.
const sum = (arr, f) => arr.reduce((n, x) => n + f(x), 0);
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const MONTHS = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];

export function extra(cab, d) {
  const { visits, payments, accruals, services, clients, meta } = cab;
  const closed = visits.filter((v) => !v.status || v.status === 'закрыт');
  const signed = (p) => (p.type === 'in' ? p.amount : -p.amount);
  const keys = d.months.map((m) => m.key);
  const inMonth = (x, k) => x.date.slice(0, 7) === k;

  // 1. Выручка по услугам помесячно: четыре главные услуги года и «Остальное»
  const top = d.services.year.rows.slice(0, 4);
  const topIds = top.map((r) => r.id);
  const svcMonths = keys.map((k) => {
    const as = accruals.filter((a) => inMonth(a, k));
    const parts = topIds.map((id) => sum(as.filter((a) => a.serviceId === id), (a) => a.amount));
    const other = sum(as.filter((a) => !topIds.includes(a.serviceId)), (a) => a.amount);
    return { key: k, parts: [...parts, other], total: sum(as, (a) => a.amount) };
  });

  // 2. Визиты, клиенты и новые клиенты помесячно — для линии со столбиками
  const counts = keys.map((k, i) => {
    const vs = closed.filter((v) => inMonth(v, k));
    return { key: k, label: d.months[i].label, visits: vs.length, clients: new Set(vs.map((v) => v.clientId)).size, newClients: clients.filter((c) => c.firstSeen.slice(0, 7) === k).length };
  });

  // 3. Каждый день периода: выручка, касса, визиты — для календаря и выбора периода
  const days = [];
  for (let dt = meta.period.from; dt <= (meta.today || meta.period.to); dt = addDays(dt, 1)) {
    days.push({
      date: dt,
      revenue: sum(accruals.filter((a) => a.date === dt), (a) => a.amount),
      cash: sum(payments.filter((p) => p.date === dt), signed),
      visits: closed.filter((v) => v.date === dt).length,
    });
  }

  // 4. Сколько клиентов пришли один, два, три и больше раз — воронка повторных визитов
  const perClient = clients.map((c) => closed.filter((v) => v.clientId === c.id).length);
  const funnel = [1, 2, 3, 5].map((n) => ({ n, clients: perClient.filter((x) => x >= n).length }));

  // 5. Услуги: этот месяц против прошлого — сгруппированные столбики
  const cur = keys.at(-1), prev = keys.at(-2);
  const svcCompare = services.map((s) => ({
    id: s.id, name: s.name,
    cur: sum(accruals.filter((a) => a.serviceId === s.id && inMonth(a, cur)), (a) => a.amount),
    prev: sum(accruals.filter((a) => a.serviceId === s.id && inMonth(a, prev)), (a) => a.amount),
  })).filter((r) => r.cur || r.prev).sort((a, b) => b.cur + b.prev - (a.cur + a.prev)).slice(0, 5);

  // 6. Удержание по месяцу первого визита: доля когорты с закрытым визитом через k месяцев
  const idx = (k) => keys.indexOf(k);
  const cohorts = keys.map((k) => {
    const members = clients.filter((c) => c.firstSeen.slice(0, 7) === k).map((c) => c.id);
    const cells = [];
    for (let off = 0; off <= 5 && idx(k) + off < keys.length; off++) {
      const mk = keys[idx(k) + off];
      const back = members.filter((id) => closed.some((v) => v.clientId === id && inMonth(v, mk))).length;
      cells.push(members.length ? Math.round((back / members.length) * 100) : null);
    }
    return { key: k, label: `${MONTHS[Number(k.slice(5)) - 1]} ${k.slice(2, 4)}`, size: members.length, cells };
  }).filter((c) => c.size > 0);

  // 7. Курс Дилнозы: шаги плана — для кольца цели
  const plan = d.dilnoza.plan;
  const steps = plan ? plan.steps.map((s) => ({ n: s.n, status: s.statusOnToday || s.status, price: s.price })) : [];

  return { svcMonths, svcNames: [...top.map((r) => r.name), 'Остальное'], counts, days, funnel, svcCompare, cohorts, steps };
}
