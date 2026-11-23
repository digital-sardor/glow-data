import { readFileSync } from "node:fs";
import { join } from "node:path";

/* Данные эскизов v9. Всё считается из docs/demo-data/demo-cabinet.json — выдуманных чисел нет.
   Чего в демо-кабинете ещё нет (аренда, расходы), эскиз показывает пустым состоянием; появятся в JSON — возьмутся сами. */

type Service = { id: string; name: string; price: number; coursePrice?: number; minutes: number; prep: string | null };
type Prep = { id: string; name: string; unit: string; batchSize: number };
type Client = { id: string; name: string; firstName: string; phone: string; contraindications?: string; notes?: string; birthday: string | null; contactChannel: string; source?: string };
type Visit = { id: string; clientId: string; date: string; time: string; lines: { serviceId: string; price: number; discount: number }[]; amount: number; batchUse: { batchId: string; qty: number; amount: number }[] };
type Appointment = { id: string; clientId: string; date: string; time: string; serviceId: string };
type Payment = { clientId: string; date: string; amount: number; method: string; type: "in" | "refund" };
type Accrual = { clientId: string; date: string; amount: number; serviceId: string };
type Batch = { id: string; prepId: string; label: string; series: string; received: string; expires: string; qty: number; total: number; unitCost: number };
type Move = { batchId: string; date: string; type: "in" | "out" | "reverse"; qty: number; amount: number };
type Agreement = { clientId: string; created: string; text: string; from: string; to: string; windowLabel: string; result: string };
type Plan = { clientId: string; name: string; status: string; steps: { n: number; serviceId: string; from: string; to: string; price: number; status: string; visitId?: string | null }[] };
type Expense = { date: string; amount: number; category: string; note?: string };
type Cabinet = {
  meta: { today: string; scenarioDay: string };
  services: Service[]; preparations: Prep[]; clients: Client[]; visits: Visit[]; appointments: Appointment[];
  payments: Payment[]; accruals: Accrual[]; batches: Batch[]; stockMoves: Move[]; agreements: Agreement[]; plans: Plan[];
  expenses?: Expense[];
};

let cache: Cabinet | null = null;
export function cabinet() {
  cache ??= JSON.parse(readFileSync(join(process.cwd(), "../docs/demo-data/demo-cabinet.json"), "utf8")) as Cabinet;
  return cache;
}

export const MONTHS_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
export const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
export const WD_SHORT = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
export const WD_LONG = ["понедельник", "вторник", "среда", "четверг", "пятница", "суббота", "воскресенье"];
export const weekday = (date: string) => (new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7;
export const addDays = (date: string, days: number) => { const d = new Date(date + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
export const dayDiff = (a: string, b: string) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5);
export const dayText = (date: string) => `${Number(date.slice(8, 10))} ${MONTHS_GEN[Number(date.slice(5, 7)) - 1]}`;
/** «24–29 ноября», «28 ноября – 3 декабря». */
export const rangeText = (from: string, to: string) => from.slice(0, 7) === to.slice(0, 7)
  ? `${Number(from.slice(8, 10))}\u2060–\u2060${dayText(to).replace(" ", "\u00a0")}` : `${dayText(from).replace(" ", "\u00a0")} – ${dayText(to).replace(" ", "\u00a0")}`;
export const min = (time: string) => { const [h, m] = time.split(":").map(Number); return h * 60 + m; };
export const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
export const sum = (values: number[]) => values.reduce((all, value) => all + value, 0);
export const money = (value: number) => (value < 0 ? "−" : "") + Math.abs(Math.round(value)).toLocaleString("ru-RU");
export function plural(n: number, one: string, few: string, many: string) {
  const a = Math.abs(n) % 100, b = a % 10;
  return a > 10 && a < 20 ? many : b === 1 ? one : b >= 2 && b <= 4 ? few : many;
}

export const TODAY = () => cabinet().meta.today;           // 23.11, понедельник
export const SCENE = () => cabinet().meta.scenarioDay;     // 19.11, четверг — приём Дилнозы
export const SCENE_TIME = "11:25";

export const service = (id: string) => cabinet().services.find(item => item.id === id)!;
export const client = (id: string) => cabinet().clients.find(item => item.id === id)!;
export const prep = (id: string) => cabinet().preparations.find(item => item.id === id)!;
const visitService = (visit: Visit) => visit.lines[0]?.serviceId;

/** Сколько уже на складе по партии на дату (включительно). */
export function batchLeft(batchId: string, date: string) {
  return sum(cabinet().stockMoves.filter(move => move.batchId === batchId && move.date <= date)
    .map(move => move.type === "in" ? move.qty : move.type === "out" ? -move.qty : move.qty));
}

/** Баланс клиента до начала дня `date` (или включая его): плюс — аванс, минус — долг. */
export function balance(clientId: string, date: string, inclusive = false) {
  const take = (value: string) => inclusive ? value <= date : value < date;
  const cab = cabinet();
  return sum(cab.payments.filter(p => p.clientId === clientId && take(p.date)).map(p => p.type === "in" ? p.amount : -p.amount))
    - sum(cab.accruals.filter(a => a.clientId === clientId && take(a.date)).map(a => a.amount));
}

/* ---------- услуги и паспорт ---------- */
export function services() {
  const cab = cabinet();
  const yearFrom = addDays(TODAY(), -365);
  return cab.services.map(item => {
    const visits = cab.visits.filter(visit => visitService(visit) === item.id && visit.date >= yearFrom);
    const revenue = sum(cab.accruals.filter(a => a.serviceId === item.id && a.date >= yearFrom).map(a => a.amount));
    const prepCost = sum(visits.flatMap(visit => visit.batchUse.map(use => use.amount)));
    const used = sum(visits.flatMap(visit => visit.batchUse.map(use => use.qty)));
    // Повтор: дни между соседними визитами одной клиентки на эту услугу.
    const gaps: number[] = [];
    const byClient = new Map<string, string[]>();
    for (const visit of cab.visits.filter(v => visitService(v) === item.id)) byClient.set(visit.clientId, [...(byClient.get(visit.clientId) ?? []), visit.date]);
    for (const dates of byClient.values()) { dates.sort(); for (let i = 1; i < dates.length; i++) gaps.push(dayDiff(dates[i - 1], dates[i])); }
    gaps.sort((a, b) => a - b);
    const q = (share: number) => gaps.length ? gaps[Math.min(gaps.length - 1, Math.floor(share * gaps.length))] : null;
    const hours = visits.length * item.minutes / 60;
    return {
      ...item, prepName: item.prep ? prep(item.prep).name : null, prepUnit: item.prep ? prep(item.prep).unit : null,
      count: visits.length, revenue, prepCost, hours,
      avgCheck: visits.length ? Math.round(revenue / visits.length) : 0,
      perHour: hours ? Math.round((revenue - prepCost) / hours) : 0,
      norm: visits.length && used ? used / visits.length : null,
      prepPerVisit: visits.length ? Math.round(prepCost / visits.length) : 0,
      repeat: gaps.length >= 3 ? { from: q(0.25)!, to: q(0.75)!, n: gaps.length } : null,
      clients: byClient.size,
    };
  }).sort((a, b) => b.revenue - a.revenue);
}

/* ---------- график из настоящих визитов ---------- */
export function workSchedule() {
  const cab = cabinet();
  const yearFrom = addDays(TODAY(), -365);
  const days: { weekday: number; from: string; to: string; visits: number }[] = [];
  for (let wd = 0; wd < 7; wd++) {
    const visits = cab.visits.filter(visit => visit.date >= yearFrom && weekday(visit.date) === wd);
    if (!visits.length) continue;
    const start = Math.min(...visits.map(v => min(v.time)));
    const end = Math.max(...visits.map(v => min(v.time) + service(visitService(v)).minutes));
    days.push({ weekday: wd, from: hhmm(Math.floor(start / 30) * 30), to: hhmm(Math.ceil(end / 30) * 30), visits: visits.length });
  }
  return days;
}

export type SketchItem = { id: string; start: string; minutes: number; title: string; sub?: string; state?: "done" | "now" | "next" | "planned" | "free"; note?: string; tone?: "warn" | "bad"; href?: string; clientId?: string; serviceId?: string };

/** Записи дня: закрытые визиты и будущие записи. Состояние — относительно «сейчас». */
export function dayItems(date: string, now?: { date: string; time: string }) {
  const cab = cabinet();
  const raw = [
    ...cab.visits.filter(v => v.date === date).map(v => ({ id: v.id, time: v.time, clientId: v.clientId, serviceId: visitService(v) })),
    ...cab.appointments.filter(a => a.date === date && !cab.visits.some(v => v.id === a.id.replace("a-", "v-"))).map(a => ({ id: a.id, time: a.time, clientId: a.clientId, serviceId: a.serviceId })),
  ].sort((a, b) => min(a.time) - min(b.time));
  const at = now ? (now.date > date ? Infinity : now.date < date ? -Infinity : min(now.time)) : -Infinity;
  let nextGiven = false;
  return raw.map(item => {
    const svc = service(item.serviceId), start = min(item.time), end = start + svc.minutes;
    const debt = balance(item.clientId, date);
    let state: SketchItem["state"] = "planned";
    if (end <= at) state = "done";
    else if (start <= at) state = "now";
    else if (!nextGiven && at !== -Infinity) { state = "next"; nextGiven = true; }
    return { id: item.id, start: item.time, minutes: svc.minutes, title: client(item.clientId).name, sub: svc.name, state,
      note: state !== "done" && debt < 0 ? `Долг ${money(-debt)}` : undefined, tone: debt < 0 ? "bad" as const : undefined,
      clientId: item.clientId, serviceId: item.serviceId } satisfies SketchItem;
  });
}

/** Лента дня: записи плюс свободные окна от 30 минут внутри рабочих часов. */
export function dayTimeline(date: string, now?: { date: string; time: string }) {
  const hours = workSchedule().find(day => day.weekday === weekday(date));
  const items = dayItems(date, now);
  if (!hours) return items;
  const out: SketchItem[] = [];
  let cursor = min(hours.from);
  for (const item of items) {
    const start = min(item.start);
    if (start - cursor >= 30) out.push(freeItem(date, cursor, start));
    out.push(item);
    cursor = Math.max(cursor, start + item.minutes);
  }
  if (min(hours.to) - cursor >= 30) out.push(freeItem(date, cursor, min(hours.to)));
  return out;
}
function freeItem(date: string, from: number, to: number): SketchItem {
  const length = to - from, h = Math.floor(length / 60), m = length % 60;
  return { id: `free-${date}-${from}`, start: hhmm(from), minutes: length, state: "free", title: "Свободно", sub: h && m ? `${h} ч ${m} мин` : h ? `${h} ч` : `${m} мин`, href: "#" };
}

/** Неделя с понедельника. */
export function week(monday: string, now: { date: string; time: string }) {
  const schedule = workSchedule();
  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(monday, index);
    const hours = schedule.find(day => day.weekday === index);
    const items = dayItems(date, now);
    const busy = sum(items.map(item => item.minutes));
    const free = hours ? Math.max(0, min(hours.to) - min(hours.from) - busy) : 0;
    return {
      key: date, weekday: WD_SHORT[index], date: dayText(date), today: date === now.date,
      off: hours ? undefined : "Выходной", hours: hours ? [hours.from, hours.to] as [string, string] : undefined,
      items: items.map(item => ({ ...item, href: "#" })),
      summary: hours ? `${items.length} ${plural(items.length, "запись", "записи", "записей")} · свободно ${Math.round(free / 60)} ч` : undefined,
    };
  });
}

/* ---------- месяц, ёмкость, потолок ---------- */
export function monthStats(month: string, upTo: string) {
  const cab = cabinet();
  const schedule = workSchedule();
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const dates = Array.from({ length: daysInMonth }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  const workMinutes = (date: string) => { const h = schedule.find(d => d.weekday === weekday(date)); return h ? min(h.to) - min(h.from) : 0; };
  const booked = (date: string) => sum([...cab.visits.filter(v => v.date === date).map(v => service(visitService(v)).minutes),
    ...cab.appointments.filter(a => a.date === date && !cab.visits.some(v => v.id === a.id.replace("a-", "v-"))).map(a => service(a.serviceId).minutes)]);
  const workDays = dates.filter(date => workMinutes(date) > 0);
  const capMinutes = sum(workDays.map(workMinutes));
  const pastDays = workDays.filter(date => date <= upTo);
  const pastCap = sum(pastDays.map(workMinutes));
  const pastBooked = sum(pastDays.map(booked));
  const futureBooked = sum(workDays.filter(date => date > upTo).map(booked));
  const revenue = sum(cab.accruals.filter(a => a.date.startsWith(month) && a.date <= upTo).map(a => a.amount));
  const visits = cab.visits.filter(v => v.date.startsWith(month) && v.date <= upTo);
  const perBookedHour = pastBooked ? revenue / (pastBooked / 60) : 0;
  const first = weekday(dates[0]);
  return {
    month, label: `${MONTHS[m - 1]} ${y}`, workDays: workDays.length, pastWorkDays: pastDays.length, leftWorkDays: workDays.length - pastDays.length,
    capHours: Math.round(capMinutes / 60), bookedHours: Math.round(pastBooked / 60), futureBookedHours: Math.round(futureBooked / 60),
    load: pastCap ? pastBooked / pastCap : 0, revenue, visits: visits.length, perBookedHour: Math.round(perBookedHour),
    ceiling: Math.round(capMinutes / 60 * perBookedHour),
    calendar: [
      ...Array.from({ length: first }, (_, i) => ({ date: `pad-${i}`, day: 0, outside: true, load: 0 })),
      ...dates.map(date => ({ date, day: Number(date.slice(8)), off: workMinutes(date) === 0, today: date === upTo,
        load: workMinutes(date) ? booked(date) / workMinutes(date) : 0,
        title: workMinutes(date) ? `${dayText(date)}: занято ${Math.round(booked(date) / 6) / 10} ч из ${workMinutes(date) / 60}` : `${dayText(date)}: выходной` })),
    ],
  };
}

/** Выручка по дням недели за год: какой день кормит. */
export function weekdayRevenue() {
  const cab = cabinet();
  const yearFrom = addDays(TODAY(), -365);
  return workSchedule().map(day => {
    const dates = new Set(cab.visits.filter(v => v.date >= yearFrom && weekday(v.date) === day.weekday).map(v => v.date));
    const revenue = sum(cab.accruals.filter(a => a.date >= yearFrom && weekday(a.date) === day.weekday).map(a => a.amount));
    return { weekday: day.weekday, label: WD_SHORT[day.weekday], days: dates.size, revenue, perDay: dates.size ? Math.round(revenue / dates.size) : 0 };
  });
}

/* ---------- возврат клиентов ---------- */
export type ReturnReason = { clientId: string; name: string; kind: "course" | "repeat" | "control" | "long" | "birthday" | "debt"; title: string; reason: string; amount?: number; amountLabel?: string; channel: string; phone: string; due?: string };

export function returnList(asOf: string) {
  const cab = cabinet();
  const out: ReturnReason[] = [];
  const future = (clientId: string) => cab.appointments.some(a => a.clientId === clientId && a.date >= asOf) || cab.visits.some(v => v.clientId === clientId && v.date > asOf && v.date <= addDays(asOf, 14));
  const base = (c: Client) => ({ clientId: c.id, name: c.name, channel: c.contactChannel, phone: c.phone });
  for (const plan of cab.plans.filter(p => p.status === "идёт")) {
    const done = plan.steps.filter(s => s.status === "сделано").length;
    const next = plan.steps.find(s => s.status !== "сделано");
    if (!next || future(plan.clientId) || next.from > addDays(asOf, 21)) continue;
    const c = client(plan.clientId);
    out.push({ ...base(c), kind: "course", title: c.name, reason: `${plan.name}: ${done} из ${plan.steps.length} · следующая ${rangeText(next.from, next.to)}`, amount: next.price, amountLabel: "процедура курса", due: next.from });
  }
  for (const ag of cab.agreements.filter(a => (a.result === "ждёт" || a.result === "просрочено") && a.from <= addDays(asOf, 7) && a.created <= asOf)) {
    if (out.some(item => item.clientId === ag.clientId) || future(ag.clientId)) continue;
    const c = client(ag.clientId);
    const last = cab.visits.filter(v => v.clientId === c.id && v.date <= asOf).at(-1);
    const svc = last ? service(visitService(last)) : null;
    const kind = /контрол/i.test(ag.text) ? "control" as const : "repeat" as const;
    out.push({ ...base(c), kind, title: c.name, reason: `${kind === "control" ? "Контрольный визит" : svc ? "Пора на повтор: " + svc.name.toLowerCase() : "Пора на повтор"} · ${ag.to < asOf ? "срок прошёл " + dayText(ag.to) : rangeText(ag.from, ag.to)}`,
      amount: svc?.price, amountLabel: "по прайсу", due: ag.from });
  }
  for (const c of cab.clients) {
    if (out.some(item => item.clientId === c.id)) continue;
    const visits = cab.visits.filter(v => v.clientId === c.id && v.date <= asOf);
    const last = visits.at(-1);
    if (last && dayDiff(last.date, asOf) >= 120 && !future(c.id)) {
      const avg = Math.round(sum(visits.map(v => v.amount)) / visits.length);
      out.push({ ...base(c), kind: "long", title: c.name, reason: `Не была ${dayDiff(last.date, asOf)} ${plural(dayDiff(last.date, asOf), "день", "дня", "дней")} · последний раз ${service(visitService(last)).name.toLowerCase()}, ${dayText(last.date)}`, amount: avg, amountLabel: "средний чек", due: last.date });
    }
  }
  for (const c of cab.clients) {
    if (!c.birthday) continue;
    const bd = `${asOf.slice(0, 4)}${c.birthday.slice(4)}`;
    const days = dayDiff(asOf, bd);
    if (days >= 0 && days <= 14) out.push({ ...base(c), kind: "birthday", title: c.name, reason: `День рождения ${dayText(bd)}${days === 0 ? " — сегодня" : ""}`, due: bd });
  }
  for (const c of cab.clients) {
    const b = balance(c.id, asOf, true);
    const lastPaid = cab.visits.filter(v => v.clientId === c.id && v.date <= asOf).at(-1);
    if (b < 0) out.push({ ...base(c), kind: "debt", title: c.name, reason: lastPaid ? `Не оплачено после визита ${dayText(lastPaid.date)}` : "Не оплачено", amount: -b, due: asOf });
  }
  const order = { course: 0, repeat: 1, control: 2, long: 3, birthday: 4, debt: 5 };
  return out.sort((a, b) => order[a.kind] - order[b.kind] || (a.due ?? "").localeCompare(b.due ?? ""));
}

/* ---------- деньги ---------- */
export function monthMoney(month: string, upTo: string) {
  const cab = cabinet();
  const inMonth = (date: string) => date.startsWith(month) && date <= upTo;
  const revenue = sum(cab.accruals.filter(a => inMonth(a.date)).map(a => a.amount));
  const cash = sum(cab.payments.filter(p => inMonth(p.date)).map(p => p.type === "in" ? p.amount : -p.amount));
  const prepCost = sum(cab.stockMoves.filter(m => m.type === "out" && inMonth(m.date)).map(m => m.amount));
  const purchases = cab.stockMoves.filter(m => m.type === "in" && inMonth(m.date)).map(m => {
    const batch = cab.batches.find(b => b.id === m.batchId)!;
    return { date: m.date, amount: m.amount, title: `${prep(batch.prepId).name} · партия ${batch.label}`, sub: `${m.qty} ${prep(batch.prepId).unit} · ${batch.series}` };
  });
  const expenses = (cab.expenses ?? []).filter(e => inMonth(e.date));
  const visits = cab.visits.filter(v => inMonth(v.date));
  return { revenue, cash, prepCost, purchases, expenses, expensesTotal: sum(expenses.map(e => e.amount)), visits: visits.length,
    avgCheck: visits.length ? Math.round(sum(visits.map(v => v.amount)) / visits.length) : 0 };
}

/** Пульс: пять показателей за 1–N текущего месяца к тем же дням прошлого. */
export function pulse(asOf: string) {
  const cab = cabinet();
  const month = asOf.slice(0, 7);
  const prevMonthDate = addDays(`${month}-01`, -1);
  const prevUpTo = `${prevMonthDate.slice(0, 7)}-${asOf.slice(8)}`;
  const stats = (m: string, upTo: string) => {
    const visits = cab.visits.filter(v => v.date.startsWith(m) && v.date <= upTo);
    const clients = new Set(visits.map(v => v.clientId));
    const returning = [...clients].filter(id => cab.visits.some(v => v.clientId === id && v.date < `${m}-01`));
    const money = monthMoney(m, upTo);
    const load = monthStats(m, upTo).load;
    const prepaid = visits.filter(v => balance(v.clientId, v.date) >= v.amount).length;
    return { avgCheck: money.avgCheck, returnShare: clients.size ? returning.length / clients.size : 0, load, prepaidShare: visits.length ? prepaid / visits.length : 0, visits: visits.length };
  };
  const debts = sum(cab.clients.map(c => Math.max(0, -balance(c.id, asOf, true))));
  const debtors = cab.clients.filter(c => balance(c.id, asOf, true) < 0).length;
  return { now: stats(month, asOf), before: stats(prevMonthDate.slice(0, 7), prevUpTo), debts, debtors, prevLabel: `1–${Number(asOf.slice(8))} ${MONTHS_GEN[Number(prevMonthDate.slice(5, 7)) - 1]}` };
}

/** Что купить: партии, где на складе меньше, чем нужно на записи до воскресенья. */
export function stockNeed(asOf: string) {
  const cab = cabinet();
  const sunday = addDays(asOf, 6 - weekday(asOf));
  const need = new Map<string, number>();
  for (const a of cab.appointments.filter(a => a.date >= asOf && a.date <= sunday)) {
    const p = service(a.serviceId).prep; if (p) need.set(p, (need.get(p) ?? 0) + 1);
  }
  for (const v of cab.visits.filter(v => v.date >= asOf && v.date <= sunday)) {
    const p = service(visitService(v)).prep; if (p) need.set(p, (need.get(p) ?? 0) + 1);
  }
  return cab.preparations.map(p => {
    const left = sum(cab.batches.filter(b => b.prepId === p.id).map(b => batchLeft(b.id, asOf)));
    return { id: p.id, name: p.name, unit: p.unit, need: need.get(p.id) ?? 0, left, until: sunday };
  });
}
