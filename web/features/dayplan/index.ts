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

export type DayAction = {
  id: string; kind: "return" | "debt" | "remind" | "prepare" | "buy";
  title: string; reason: string; amount?: number; amountLabel?: string; href: string; button: string;
};

export const dayPlan = cache((date: string) => inCabinet(async sql => {
  const clock = await businessClock(sql);
  if (date !== clock.day || !await can("dayplan",sql)) return null;
  const rows = await openBookings(sql,date);
  const today = rows.filter(row => row.date === date);
  const current = nextBooking(today,date,clock.time);
  const balance = current && await clientBalance(sql,current.clientId);
  const [last] = current ? await sql<{day:string}[]>`select visited_on::text as day from glow.visits
    where client_id=${current.clientId} and visited_on<=${date} order by visited_on desc,created_at desc limit 1` : [];
  const actions: DayAction[] = [];
  const due = await can("retention",sql) ? await readDue(sql,date) : [];
  const care = await can("followup",sql) ? await readCare(sql,date) : [];
  const templates = due.length || care.length ? await readTemplates(sql) : null;
  const booked = new Set(rows.map(row => row.clientId));
  const seen = new Set<string>();
  for (const item of [...due,...care]) {
    const debt = item.kind === "debt";
    const id = `${debt ? "debt" : "contact"}-${item.clientId}`;
    if (seen.has(id) || (!debt && booked.has(item.clientId)) || item.lastSent === date) continue;
    seen.add(id);
    const href = messageLink(item,item.kind,templates?.[item.kind].ru,{amount:item.amount});
    actions.push({id,kind:debt ? "debt" : "return",title:item.name,reason:[labels[item.kind],item.detail || item.serviceName].filter(Boolean).join(" · "),
      amount:item.amount ?? undefined,amountLabel:item.amountLabel ?? undefined,
      href:href ?? `/cabinet/clients/${item.clientId}#${debt ? "finances" : "overview"}`,button:href ? "Написать" : "К клиенту"});
  }
  const passport = await can("servicePassport",sql);
  for (const row of today) {
    actions.push({id:"prepare-"+row.id,kind:"prepare",title:`${row.time} · ${row.name}`,
      reason:[row.service ?? "Уточнить услугу",passport && row.product && row.norm ? `Подготовить ${row.product} · ${formatQty(row.norm,row.unit ?? undefined)}` : "Подготовить приём"].join(" · "),
      amount:row.price ?? undefined,amountLabel:"цена записи",href:appointmentUrl(row.id),button:"К приёму"});
  }
  const closeAvailable = await can("closeDay",sql);
  for (const row of rows.filter(row => row.date !== date && row.mayContact && !row.reminded)) {
    actions.push({id:"remind-"+row.id,kind:"remind",title:row.name,reason:`Напомнить о записи завтра в ${row.time}`,
      amount:row.price ?? undefined,amountLabel:"цена записи",href:closeAvailable ? dayUrl(date,"reminder-"+row.id) : appointmentUrl(row.id),button:closeAvailable ? "К напоминанию" : "К записи"});
  }
  if (await can("stockForecast",sql)) {
    const list = await shoppingList(sql,date);
    for (const item of list.items.filter(item => item.buyMilli>0)) actions.push({
      id:"buy-"+item.productId,kind:"buy",title:item.name,reason:`Купить ${formatQty(item.buyMilli,item.unit)} до ${dateText(list.until)}. В наличии ${formatQty(item.availableMilli,item.unit)}.`,
      href:"/cabinet/stock#stock2-stockForecast",button:"К закупке"});
  }
  const [ledger] = await sql<{earned:string}[]>`select coalesce(sum(amount_sum),0)::text as earned from glow.charges where recorded_on=${date}`;
  const counter = {earned:Number(ledger.earned),pending:today.reduce((sum,row)=>sum+(row.price ?? 0),0),
    unknown:today.filter(row=>row.price===null).length};
  return { actions, counter, current, balance, last, clock, passport, visitNotes:await can("visitNotes",sql) };
}));

export async function dayActions(date: string): Promise<DayAction[]> {
  return (await dayPlan(date))?.actions ?? [];
}

export function bookingPreview({date}:{date:string}) {
  return inCabinet(async sql => {
    if (date !== (await businessClock(sql)).day) return null;
    const [r] = await sql<{count:number}[]>`select count(*)::int as count from glow.appointments where scheduled_on=${date} and status='booked'`;
    return {value:r.count,label:"Записей в расписании на сегодня"};
  });
}
