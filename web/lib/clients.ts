import { nameDetails, relatedDetails } from "./client-choice";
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
  avatarPhoto?: string | null; avatarHash?: string | null; photoBeforeHash?: string | null; photoAfterHash?: string | null;
};

export type ClientSummary = ClientRecord & {
  detail?: string;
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
  return clientId === null
    ? sql<ClientRecord[]>`select * from glow.client_directory(${activeOnly})`
    : sql<ClientRecord[]>`select * from glow.client_records(${clientId},${activeOnly})`;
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
  const records = await clientRecords(sql, clientId, activeOnly);
  const details = clientId ? await relatedDetails(sql, records.map(row => row.name)) : nameDetails(records.map(({ id, name, phone }) => ({ id, name, tail: phone.replace(/\D/g, "").slice(-4) })));
  return records.map(record => {
    const summary = summarize(record, today);
    const detail = details.get(record.id);
    return detail ? { ...summary, detail } : summary;
  });
}

export type ClientPulse = {
  total: number; noVisits: number;
  newNow: number; newBefore: number;
  returnedNow: number; returnedBefore: number;
  checkNow: number | null; checkBefore: number | null;
};

/** Сводка над списком: последние 30 дней против 30 дней до них. */
export async function clientPulse(sql: TransactionSql, today: string, activeOnly = false,
  knownClients?: Promise<Pick<ClientRecord, "id" | "first">[]>) {
  const [clients, [period]] = await Promise.all([
    knownClients ?? sql<{ id: string; first: string | null }[]>`
      select c.id,min(v.visited_on)::text as first from glow.clients c left join glow.visits v on v.client_id=c.id
      where not ${activeOnly}::boolean or to_jsonb(c)->>'archived_at' is null group by c.id`,
    sql<{ total: number; now: string[]; before: string[]; checkNow: number | null; checkBefore: number | null }[]>`
      with recent as materialized (
        select id,client_id,visited_on>=${today}::date-29 as current_period from glow.visits
        where visited_on between ${today}::date-59 and ${today}::date
      )
      select (select count(*)::int from glow.clients) as total,
        coalesce(array_agg(distinct r.client_id) filter(where r.current_period),'{}') as now,
        coalesce(array_agg(distinct r.client_id) filter(where not r.current_period),'{}') as before,
        round((sum(k.amount_sum) filter(where r.current_period))::numeric /
          nullif(count(distinct k.visit_id) filter(where r.current_period),0))::int as "checkNow",
        round((sum(k.amount_sum) filter(where not r.current_period))::numeric /
          nullif(count(distinct k.visit_id) filter(where not r.current_period),0))::int as "checkBefore"
      from recent r left join glow.charges k on k.visit_id=r.id`,
  ]);
  const now = new Set(period.now), before = new Set(period.before);
  const pulse: ClientPulse = { total: period.total, checkNow: period.checkNow, checkBefore: period.checkBefore,
    noVisits: 0, newNow: 0, newBefore: 0, returnedNow: 0, returnedBefore: 0 };
  for (const client of clients) {
    if (!client.first) { pulse.noVisits++; continue; }
    const age = daysBetween(client.first, today);
    if (age >= 0 && age < 30) pulse.newNow++;
    if (age >= 30 && age < 60) pulse.newBefore++;
    if (age >= 30 && now.has(client.id)) pulse.returnedNow++;
    if (age >= 60 && before.has(client.id)) pulse.returnedBefore++;
  }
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
