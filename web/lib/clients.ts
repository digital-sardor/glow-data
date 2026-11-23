import type { TransactionSql } from "postgres";

/* Блок «Клиенты» (чат K, D-034). Только выборки для чтения: деньги и склад здесь не меняются.
   Каждый запрос идёт через cabinet() — общее ограничение кабинетом и политику базы. */

export const statusLabels = {
  new: "Новый",
  course: "На курсе",
  regular: "Постоянный",
  due: "Пора написать",
  lost: "Давно без визита",
} as const;
export type ClientStatus = keyof typeof statusLabels;
export const statusOrder: ClientStatus[] = ["new", "course", "regular", "due", "lost"];
export const statusHints: Record<ClientStatus, string> = {
  new: "Первый визит — в последние 30 дней, или клиент ещё не приходил.",
  course: "Идёт план процедур, в нём остались шаги.",
  regular: "Ходит в своём ритме или уже записан.",
  due: "Прошло больше обычного интервала между визитами и ещё неделя, записи нет.",
  lost: "Не было больше 120 дней и больше трёх обычных интервалов.",
};

export const channelLabels = { "": "Не указан", phone: "Звонок", telegram: "Telegram", whatsapp: "WhatsApp" } as const;
export type Channel = keyof typeof channelLabels;

export type ClientRecord = {
  id: string; name: string; phone: string; source: string; contraindications: string; notes: string;
  birthday: string | null; tags: string[]; channel: Channel; created: string | null;
  visits: number; first: string | null; last: string | null; revenue: string; balance: string;
  nextDay: string | null; nextTime: string | null; nextService: string | null;
  lastService: string | null; services: string[];
  planName: string | null; planDone: number | null; planTotal: number | null;
  agreementNote: string | null; agreementFrom: string | null; agreementTo: string | null; agreementsOpen: number;
  photoBefore: string | null; photoAfter: string | null; photoDay: string | null; photoAngle: string | null; photos: number;
  pinned: string | null;
};

export type ClientSummary = ClientRecord & {
  status: ClientStatus;
  /** Сколько дней прошло с первого визита (null — визитов не было). */
  daysFirst: number | null;
  /** Через сколько дней от последнего визита клиент попадёт в «Пора написать». */
  dueAfter: number;
  /** Обычный интервал между визитами, дней (от двух визитов). */
  interval: number | null;
  /** Ожидаемый ритм: интервал, но не меньше 14 дней; без интервала — 45 дней. */
  rhythm: number;
  daysSince: number | null;
  /** Через сколько дней день рождения (0 — сегодня). */
  birthdayIn: number | null;
  avgCheck: number | null;
};

export function clientRecords(sql: TransactionSql, clientId: string | null = null, activeOnly = false) {
  return sql<ClientRecord[]>`
    select c.id, c.name, c.phone, c.source, c.contraindications, c.notes, c.birthday::text as birthday, c.tags,
      c.contact_channel as channel, c.created_on::text as created,
      v.visits, v.first::text as first, v.last::text as last,
      coalesce(ch.revenue, 0)::text as revenue, (coalesce(pm.cash, 0) - coalesce(ch.revenue, 0))::text as balance,
      nx.day::text as "nextDay", nx.time as "nextTime", nx.service as "nextService",
      ls.service as "lastService", sv.services,
      pl.name as "planName", pl.done as "planDone", pl.total as "planTotal",
      ag.note as "agreementNote", ag.window_from::text as "agreementFrom", ag.window_to::text as "agreementTo",
      coalesce(ag.open, 0) as "agreementsOpen",
      ph.before as "photoBefore", ph.after as "photoAfter", ph.day::text as "photoDay", ph.angle as "photoAngle",
      pc.photos, pn.body as pinned
    from glow.clients c
    left join lateral (select count(*)::int as visits, min(visited_on) as first, max(visited_on) as last
      from glow.visits where client_id = c.id) v on true
    left join lateral (select sum(amount_sum) as revenue from glow.charges where client_id = c.id) ch on true
    left join lateral (select sum(case when kind = 'receipt' then amount_sum else -amount_sum end) as cash
      from glow.payments where client_id = c.id) pm on true
    left join lateral (select a.scheduled_on as day, to_char(a.scheduled_at, 'HH24:MI') as time, s.name as service
      from glow.appointments a left join glow.services s on s.id = a.service_id
      where a.client_id = c.id and a.scheduled_on >= glow.business_date() and a.status = 'booked'
        and not exists (select from glow.visits x where x.appointment_id = a.id)
      order by a.scheduled_on, a.scheduled_at limit 1) nx on true
    left join lateral (select s.name as service from glow.visits x
      join glow.charges k on k.visit_id = x.id and k.reversal_of is null join glow.services s on s.id = k.service_id
      where x.client_id = c.id order by x.visited_on desc, x.created_at desc, k.id limit 1) ls on true
    left join lateral (select coalesce(array_agg(distinct s.name order by s.name), '{}') as services
      from glow.charges k join glow.services s on s.id = k.service_id
      where k.client_id = c.id and k.reversal_of is null) sv on true
    left join lateral (select p.name, count(*) filter (where st.status = 'done')::int as done,
        count(*) filter (where st.status <> 'declined')::int as total
      from glow.plans p join glow.plan_steps st on st.plan_id = p.id
      where p.client_id = c.id and p.status = 'active' group by p.id, p.name order by p.name, p.id limit 1) pl on true
    left join lateral (select note, window_from, window_to, (count(*) over ())::int as open
      from glow.agreements where client_id = c.id and resolved_on is null
      order by window_from nulls last, created_on, id limit 1) ag on true
    left join lateral (select x.visited_on as day, b.id as before, a.id as after, b.angle from glow.visits x
      join lateral (select id, angle from glow.photos where visit_id = x.id and kind = 'before' and uploaded_at is not null
        order by created_at, id limit 1) b on true
      join lateral (select id from glow.photos where visit_id = x.id and kind = 'after' and uploaded_at is not null
        order by created_at, id limit 1) a on true
      where x.client_id = c.id order by x.visited_on desc, x.created_at desc limit 1) ph on true
    left join lateral (select count(*)::int as photos from glow.photos
      where client_id = c.id and uploaded_at is not null) pc on true
    left join lateral (select body from glow.client_notes where client_id = c.id and pinned
      order by created_at desc, id limit 1) pn on true
    where (${clientId}::uuid is null or c.id = ${clientId})
      and (not ${activeOnly}::boolean or to_jsonb(c)->>'archived_at' is null)
    order by c.name, c.id`;
}

const DAY = 86_400_000;
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

/** Сколько дней до ближайшего дня рождения от today (29 февраля — 28-го в невисокосный год). */
export function birthdayIn(birthday: string | null, today: string) {
  if (!birthday) return null;
  const year = Number(today.slice(0, 4));
  const at = (y: number) => {
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    const md = birthday.slice(5) === "02-29" && !leap ? "02-28" : birthday.slice(5);
    return `${y}-${md}`;
  };
  const days = daysBetween(today, at(year));
  return days >= 0 ? days : daysBetween(today, at(year + 1));
}

/** Статус считается сам по визитам, плану и записям — косметолог его не ведёт руками. */
export function summarize(record: ClientRecord, today: string): ClientSummary {
  const interval = record.visits >= 2 && record.first && record.last
    ? Math.round(daysBetween(record.first, record.last) / (record.visits - 1)) : null;
  const rhythm = Math.max(14, interval ?? 45);
  // Запас: неделя или четверть ритма — чтобы не торопить того, кто опаздывает на пару дней.
  const dueAfter = rhythm + Math.max(7, Math.round(rhythm / 4));
  const daysSince = record.last ? daysBetween(record.last, today) : null;
  let status: ClientStatus;
  if (record.planName && (record.planDone ?? 0) < (record.planTotal ?? 0)) status = "course";
  // «Новый» (D-043) — первый визит в последние 30 дней, как в сводке над списком и в «Аналитике».
  else if (record.visits === 0 || (record.first !== null && daysBetween(record.first, today) <= 29)) status = "new";
  else if (record.nextDay) status = "regular";
  else if ((daysSince ?? 0) > Math.max(120, rhythm * 3)) status = "lost";
  else if ((daysSince ?? 0) >= dueAfter) status = "due";
  else status = "regular";
  const revenue = Number(record.revenue);
  return {
    ...record, status, interval, rhythm, dueAfter, daysSince, daysFirst: record.first ? daysBetween(record.first, today) : null, birthdayIn: birthdayIn(record.birthday, today),
    avgCheck: record.visits ? Math.round(revenue / record.visits) : null,
  };
}

export async function clientSummaries(sql: TransactionSql, today: string, clientId: string | null = null, activeOnly = false) {
  return (await clientRecords(sql, clientId, activeOnly)).map(record => summarize(record, today));
}

export type ClientPulse = {
  total: number; noVisits: number;
  newNow: number; newBefore: number;
  returnedNow: number; returnedBefore: number;
  checkNow: number | null; checkBefore: number | null;
};

/** Сводка над списком: последние 30 дней против 30 дней до них. */
export async function clientPulse(sql: TransactionSql, today: string, activeOnly = false) {
  const [pulse] = await sql<ClientPulse[]>`
    with days as (select ${today}::date as today),
    firsts as (select c.id, c.created_on, min(v.visited_on) as first
      from glow.clients c left join glow.visits v on v.client_id = c.id
      where not ${activeOnly}::boolean or to_jsonb(c)->>'archived_at' is null group by c.id, c.created_on),
    win as (select n, (select today from days) - 29 - 30 * n as start, (select today from days) - 30 * n as finish
      from (values (0), (1)) as t(n))
    select
      (select count(*)::int from glow.clients) as total,
      -- «Новый» везде значит одно (D-043): первый визит в периоде, как в «Аналитике». Дата карточки не считается.
      (select count(*)::int from firsts where first is null) as "noVisits",
      (select count(*)::int from firsts, win where n = 0 and first between start and finish) as "newNow",
      (select count(*)::int from firsts, win where n = 1 and first between start and finish) as "newBefore",
      (select count(distinct v.client_id)::int from glow.visits v join firsts f on f.id = v.client_id, win
        where n = 0 and v.visited_on between start and finish and f.first < start) as "returnedNow",
      (select count(distinct v.client_id)::int from glow.visits v join firsts f on f.id = v.client_id, win
        where n = 1 and v.visited_on between start and finish and f.first < start) as "returnedBefore",
      (select round(sum(k.amount_sum)::numeric / nullif(count(distinct k.visit_id), 0))::int from glow.charges k
        join glow.visits v on v.id = k.visit_id, win where n = 0 and v.visited_on between start and finish) as "checkNow",
      (select round(sum(k.amount_sum)::numeric / nullif(count(distinct k.visit_id), 0))::int from glow.charges k
        join glow.visits v on v.id = k.visit_id, win where n = 1 and v.visited_on between start and finish) as "checkBefore"`;
  return pulse;
}

export type ClientNote = { id: string; body: string; pinned: boolean; at: string };

export function clientNotes(sql: TransactionSql, clientId: string) {
  return sql<ClientNote[]>`
    select id, body, pinned, (created_at at time zone 'Asia/Tashkent')::date::text as at
    from glow.client_notes where client_id = ${clientId} order by pinned desc, created_at desc, id`;
}

/** Метки, которые уже есть в кабинете, — для подсказки при вводе. */
export async function cabinetTags(sql: TransactionSql, activeOnly = false) {
  const rows = await sql<{ tag: string; count: number }[]>`
    select tag, count(*)::int as count from glow.clients c, unnest(tags) as tag
    where not ${activeOnly}::boolean or to_jsonb(c)->>'archived_at' is null group by tag order by count desc, tag`;
  return rows.map(row => row.tag);
}

/** Метка: 1–32 знака, без запятых; список — до 12 меток. */
export function cleanTags(values: string[]) {
  const seen = new Set<string>();
  for (const raw of values) {
    const tag = raw.replace(/\s+/g, " ").trim().slice(0, 32);
    if (tag && !tag.includes(",") && ![...seen].some(item => item.toLowerCase() === tag.toLowerCase())) seen.add(tag);
  }
  return [...seen].slice(0, 12);
}
