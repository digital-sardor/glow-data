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
    with selected as materialized (
      select * from glow.clients c where (${clientId}::uuid is null or c.id = ${clientId})
        and (not ${activeOnly}::boolean or to_jsonb(c)->>'archived_at' is null)
    ), visit_rows as materialized (
      select v.id,v.client_id,v.visited_on,v.created_at from glow.visits v join selected c on c.id=v.client_id
    ), bills as materialized (
      select k.id,k.client_id,k.visit_id,k.service_id,k.amount_sum,k.reversal_of
      from glow.charges k join selected c on c.id=k.client_id
    ), catalog as materialized (
      select id,name from glow.services
    ), visit_stats as (
      select client_id,count(*)::int as visits,min(visited_on) as first,max(visited_on) as last
      from visit_rows group by client_id
    ), charges as (
      select k.client_id, sum(k.amount_sum) as revenue,
        array_agg(distinct s.name order by s.name) filter (where k.reversal_of is null and s.id is not null) as services
      from bills k left join catalog s on s.id=k.service_id group by k.client_id
    ), payments as (
      select p.client_id, sum(case when p.kind='receipt' then p.amount_sum else -p.amount_sum end) as cash
      from glow.payments p join selected c on c.id = p.client_id group by p.client_id
    ), next_booking as (
      select distinct on (a.client_id) a.client_id, a.scheduled_on as day, to_char(a.scheduled_at,'HH24:MI') as time, s.name as service
      from glow.appointments a join selected c on c.id = a.client_id left join glow.services s on s.id = a.service_id
      where a.scheduled_on >= glow.business_date() and a.status='booked'
        and not exists (select from glow.visits v where v.appointment_id=a.id)
      order by a.client_id, a.scheduled_on, a.scheduled_at, a.id
    ), last_service as (
      select last_bill.client_id,s.name as service from (
        select distinct on (v.client_id) v.client_id,k.service_id from visit_rows v join bills k on k.visit_id=v.id
        where k.reversal_of is null and k.service_id is not null order by v.client_id,v.visited_on desc,v.created_at desc,k.id
      ) last_bill join catalog s on s.id=last_bill.service_id
    ), active_plan as (
      select distinct on (p.client_id) p.client_id, p.name, count(*) filter (where st.status='done')::int as done,
        count(*) filter (where st.status<>'declined')::int as total
      from glow.plans p join selected c on c.id=p.client_id join glow.plan_steps st on st.plan_id=p.id
      where p.status='active' group by p.id order by p.client_id,p.name,p.id
    ), next_agreement as (
      select distinct on (a.client_id) a.client_id, a.note, a.window_from, a.window_to,
        (count(*) over (partition by a.client_id))::int as open from glow.agreements a join selected c on c.id=a.client_id
      where a.resolved_on is null order by a.client_id, a.window_from nulls last, a.created_on, a.id
    ), uploaded as materialized (
      select p.id, p.client_id, p.visit_id, p.kind, p.angle, p.created_at
      from glow.photos p join selected c on c.id=p.client_id where p.uploaded_at is not null
    ), first_photo as (
      select distinct on (visit_id,kind) id, client_id, visit_id, kind, angle from uploaded
      where visit_id is not null and kind in ('before','after') order by visit_id, kind, created_at, id
    ), pairs as (
      select distinct on (v.client_id) v.client_id, v.visited_on as day, b.id as before, a.id as after, b.angle
      from first_photo b join first_photo a on a.visit_id=b.visit_id and a.kind='after'
      join glow.visits v on v.id=b.visit_id where b.kind='before'
      order by v.client_id, v.visited_on desc, v.created_at desc, v.id
    ), photo_counts as (
      select client_id,count(*)::int as photos from uploaded group by client_id
    ), pinned_note as (
      select distinct on (n.client_id) n.client_id,n.body from glow.client_notes n join selected c on c.id=n.client_id
      where n.pinned order by n.client_id,n.created_at desc,n.id
    )
    select c.id, c.name, c.phone, c.source, c.contraindications, c.notes, c.birthday::text as birthday, c.tags,
      c.contact_channel as channel, c.created_on::text as created, coalesce(v.visits,0) as visits, v.first::text, v.last::text,
      coalesce(ch.revenue,0)::text as revenue, (coalesce(pm.cash,0)-coalesce(ch.revenue,0))::text as balance,
      nx.day::text as "nextDay", nx.time as "nextTime", nx.service as "nextService", ls.service as "lastService",
      coalesce(ch.services,'{}') as services, pl.name as "planName", pl.done as "planDone", pl.total as "planTotal",
      ag.note as "agreementNote", ag.window_from::text as "agreementFrom", ag.window_to::text as "agreementTo",
      coalesce(ag.open,0) as "agreementsOpen", ph.before as "photoBefore", ph.after as "photoAfter", ph.day::text as "photoDay",
      ph.angle as "photoAngle", coalesce(pc.photos,0) as photos, pn.body as pinned
    from selected c left join visit_stats v on v.client_id=c.id left join charges ch on ch.client_id=c.id
    left join payments pm on pm.client_id=c.id left join next_booking nx on nx.client_id=c.id
    left join last_service ls on ls.client_id=c.id left join active_plan pl on pl.client_id=c.id
    left join next_agreement ag on ag.client_id=c.id left join pairs ph on ph.client_id=c.id
    left join photo_counts pc on pc.client_id=c.id left join pinned_note pn on pn.client_id=c.id order by c.name,c.id`;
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
