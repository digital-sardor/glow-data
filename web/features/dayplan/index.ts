import { relatedDetails, choiceLabel } from "../../lib/client-choice";
import { inCabinet } from "../../lib/session";
import { cache } from "react";
import { can } from "../../lib/features";
import { businessClock, dateText } from "../../lib/practice";
import { clientBalance } from "../../lib/balances";
import { readDue, readTemplates } from "../retention/data";
import { readCare } from "../retention/care";
import { labels, messageLink } from "../retention/messages";
import { shoppingList } from "../stock2/forecast";
import { formatQty } from "../stock2/quantity";
import { appointmentUrl, dayUrl, nextBooking, openBookings } from "./bookings";
import { minutesOf } from "../schedule/time";

export type DayAction = {
  id: string;
  kind: "return" | "debt" | "remind" | "prepare" | "buy";
  title: string;
  reason: string;
  amount?: number;
  amountLabel?: string;
  href: string;
  button: string;
  person?: string;
  occasion?: string;
  candidateId?: string;
  photoId?: string | null;
  thumbHash?: string | null;
};

export const dayPlan = cache((date: string) =>
  inCabinet(async (sql) => {
    const clock = await businessClock(sql);
    if (date !== clock.day || !(await can("dayplan", sql))) return null;
    const rows = await openBookings(sql, date, true);
    const today = rows.filter((row) => row.date === date);
    const current = nextBooking(rows, date, clock.time);
    const now = minutesOf(clock.time);
    const overdue = today.find(row => minutesOf(row.time) + row.minutes <= now);
    const [retention, followup] = await Promise.all([can("retention",sql),can("followup",sql)]);
    const [balance,[last],due,care] = await Promise.all([
      current && clientBalance(sql,current.clientId),
      current ? sql<{ day: string }[]>`select visited_on::text as day from glow.visits
        where client_id=${current.clientId} and visited_on<=${date} order by visited_on desc,created_at desc limit 1` : [],
      retention ? readDue(sql,date) : [],
      followup ? readCare(sql,date) : [],
    ]);
    const actions: DayAction[] = [];
    const contacts = [...due, ...care];
    const details = await relatedDetails(sql, [...rows, ...contacts].map(row => row.name));
    const label = (row: { clientId: string; name: string }) =>
      choiceLabel({ id: row.clientId, name: row.name, detail: details.get(row.clientId) });
    const [templates, portraits] = contacts.length ? await Promise.all([
      readTemplates(sql),
      sql<{ clientId: string; id: string; hash: string | null }[]>`
        select distinct on(p.client_id) p.client_id as "clientId",p.id,p.thumb_hash as hash
        from glow.photos p left join glow.visits v on v.id=p.visit_id
          left join glow.appointments a on a.id=p.appointment_id
        where p.client_id=any(${contacts.map(item => item.clientId)}::uuid[]) and p.kind='after' and p.uploaded_at is not null
        order by p.client_id,coalesce(v.visited_on,a.scheduled_on,(p.created_at at time zone 'Asia/Tashkent')::date) desc,p.created_at desc,p.id`,
    ]) : [null, []] as const;
    const photoByClient = new Map(portraits.map(photo => [photo.clientId, photo]));
    const booked = new Set(rows.filter((row) => row.date >= date).map((row) => row.clientId));
    const seen = new Set<string>();
    for (const item of contacts) {
      const debt = item.kind === "debt";
      const id = `${debt ? "debt" : "contact"}-${item.clientId}`;
      if (seen.has(id) || (!debt && booked.has(item.clientId)) || item.lastSent === date) continue;
      seen.add(id);
      const href = messageLink(item, item.kind, templates?.[item.kind].ru, { amount: item.amount });
      actions.push({
        id,
        kind: debt ? "debt" : "return",
        title: label(item),
        person: item.name,
        occasion: item.kind,
        candidateId: item.kind==="repeat" || item.kind==="cancelled" || item.kind==="long" ? item.clientId : undefined,
        photoId: photoByClient.get(item.clientId)?.id,
        thumbHash: photoByClient.get(item.clientId)?.hash,
        reason: [labels[item.kind], item.detail || item.serviceName].filter(Boolean).join(" · "),
        amount: item.amount ?? undefined,
        amountLabel: item.amountLabel ?? undefined,
        href: href ?? `/cabinet/clients/${item.clientId}#${debt ? "finances" : "overview"}`,
        button: href ? "Написать" : "К клиенту",
      });
    }
    const passport = await can("servicePassport", sql);
    for (const row of today) {
      actions.push({
        id: "prepare-" + row.id,
        kind: "prepare",
        title: `${row.time} · ${label(row)}`,
        person: row.name,
        photoId: row.avatarPhoto,
        thumbHash: row.avatarHash,
        reason: [
          row.service ?? "Уточнить услугу",
          passport && row.product && row.norm
            ? `Подготовить ${row.product} · ${formatQty(row.norm, row.unit ?? undefined)}`
            : "Подготовить приём",
        ].join(" · "),
        amount: row.price ?? undefined,
        amountLabel: "цена записи",
        href: appointmentUrl(row.id),
        button: "К приёму",
      });
    }
    const closeAvailable = await can("closeDay", sql);
    for (const row of rows.filter((row) => row.date > date && row.mayContact && !row.reminded)) {
      actions.push({
        id: "remind-" + row.id,
        kind: "remind",
        title: label(row),
        person: row.name,
        photoId: row.avatarPhoto,
        thumbHash: row.avatarHash,
        reason: `Напомнить о записи завтра в ${row.time}`,
        amount: row.price ?? undefined,
        amountLabel: "цена записи",
        href: closeAvailable ? dayUrl(date, "reminder-" + row.id) : appointmentUrl(row.id),
        button: closeAvailable ? "К напоминанию" : "К записи",
      });
    }
    if (await can("stockForecast", sql)) {
      const list = await shoppingList(sql, date);
      const needed = list.items.filter((item) => item.buyMilli > 0);
      const costs = needed.length
        ? await sql<{ product_id: string; amount: string }[]>`
        with need as (select * from unnest(${needed.map((n) => n.productId)}::uuid[],${needed.map((n) => n.buyMilli)}::bigint[]) as n(product_id,milli))
        select distinct on (n.product_id) n.product_id,round(m.amount_delta_sum::numeric*n.milli/m.quantity_milli)::text as amount
        from need n join glow.batches b on b.product_id=n.product_id join glow.stock2_movements m on m.batch_id=b.id
        where m.kind='receipt' and m.reversal_of is null and m.quantity_milli>0 and m.recorded_on<=${date}
          and not exists(select from glow.stock2_movements r where r.reversal_of=m.id and r.recorded_on<=${date})
        order by n.product_id,m.recorded_on desc,m.id desc`
        : [];
      const estimates = new Map(costs.map((cost) => [cost.product_id, Number(cost.amount)]));
      for (const item of needed)
        actions.push({
          id: "buy-" + item.productId,
          kind: "buy",
          title: item.name,
          reason: `Купить ${formatQty(item.buyMilli, item.unit)} до ${dateText(list.until)}. В наличии ${formatQty(item.availableMilli, item.unit)}.` +
            (item.planned ? ` По нормам хватит на ${item.covered} из ${item.planned} запланированных приёмов.` : ""),
          amount: estimates.get(item.productId),
          amountLabel: "по прошлому приходу",
          href: "/cabinet/stock#stock2-stockForecast",
          button: "К закупке",
        });
    }
    const [ledger] = await sql<
      { hasVisits: boolean }[]
    >`select exists(select from glow.visits where visited_on=${date} and appointment_id is not null) as "hasVisits"`;
    return { actions, current: current && { ...current, name: label(current) }, overdue: overdue && { ...overdue, name: label(overdue) }, hasVisits: ledger.hasVisits, balance, last, clock, passport, visitNotes: await can("visitNotes", sql) };
  }),
);

export async function dayActions(date: string): Promise<DayAction[]> {
  return (await dayPlan(date))?.actions ?? [];
}

export function bookingPreview({ date }: { date: string }) {
  return inCabinet(async (sql) => {
    if (date !== (await businessClock(sql)).day) return null;
    const [r] = await sql<
      { count: number }[]
    >`select count(*)::int as count from glow.appointments a left join glow.visits v on v.appointment_id=a.id
      where coalesce(v.visited_on,a.scheduled_on)=${date} and a.status='booked'`;
    return { value: r.count, label: "Записей в расписании на сегодня" };
  });
}
