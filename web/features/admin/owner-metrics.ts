import { addDays, tashkentDay, type Cabinet, type Billing } from "./model";

type Contract = Billing["subscriptions"][number];

export function renewalDate(row: Contract) {
  return row.status === "active" ? row.paid_until : row.status === "trial" ? row.trial_until : null;
}

export function endsWithin(row: Contract, date: string, start = 0, end = 6) {
  const until = renewalDate(row);
  return !!until && until >= addDays(date, start) && until <= addDays(date, end);
}

export function isPaying(row: Contract) {
  return row.status === "active" && (row.price_sum ?? 0) > 0 && (row.period_months ?? 0) > 0;
}

export function monthlyRate(row: Contract) {
  return isPaying(row) ? row.price_sum! / row.period_months! : 0;
}

// Даты регистрации берём по Ташкенту. День регистрации — нулевой.
// Вторую неделю (дни 7–13) можно сравнивать с утра 14-го дня.
export function ownerGroups(date: string) {
  const recently = addDays(date,-6);
  const registrationCutoff = addDays(date,-3);
  const newStart = addDays(date,-29);
  const oldest = addDays(date,-43);
  const latest = addDays(date,-14);
  const mature = (c: Cabinet) => {
    const start = c.registered_at && tashkentDay(c.registered_at);
    return !!start && start >= oldest && start <= latest;
  };
  const active = (c: Cabinet) => !!c.last_active && c.last_active >= recently;
  return {
    active7: { label: "Активны за 7 дней", test: active },
    paying: { label: "Платящие", test: isPaying },
    quietPaid: { label: "Платят без активности", test: (c: Cabinet) => isPaying(c) && !active(c) },
    renewal: { label: "Продление за 7 дней", test: (c: Cabinet) => endsWithin(c,date) },
    renewalNext: { label: "Продление через 7–13 дней", test: (c: Cabinet) => endsWithin(c,date,7,13) },
    renewalLater: { label: "Продление через 14–29 дней", test: (c: Cabinet) => endsWithin(c,date,14,29) },
    withoutPrice: { label: "Цена не задана", test: (c: Cabinet) => ["overdue","active"].includes(c.status) && c.price_sum===null },
    stopped: { label: "Без первого приёма", test: (c: Cabinet) => {
      const start=c.registered_at && tashkentDay(c.registered_at);
      return !!start && start >= newStart && start <= registrationCutoff && !c.first_visit && !c.blocked && c.status!=="cancelled";
    }},
    noReturn: { label: "Не вернулись на второй неделе", test: (c: Cabinet) => mature(c) && !c.second_week },
    returned: { label: "Вернулись на второй неделе", test: (c: Cabinet) => mature(c) && !!c.second_week },
    cancelled: { label: "Отменённые подписки", test: (c: Cabinet) => c.status==="cancelled" },
    blocked: { label: "Вход заблокирован", test: (c: Cabinet) => c.blocked },
  };
}

export function renewalWindows(contracts: Contract[], date: string) {
  return [[0,6],[7,13],[14,29]].map(([start,end])=>{
    const rows=contracts.filter(row=>endsWithin(row,date,start,end));
    const active=rows.filter(row=>row.status==="active");
    return {
      from:addDays(date,start),to:addDays(date,end),active:active.length,trials:rows.length-active.length,
      missing:active.filter(row=>row.price_sum==null).length,
      amount:active.reduce((sum,row)=>sum+(row.price_sum??0),0),
    };
  });
}

export function ownerEconomy(billing: Billing, date: string) {
  const month = date.slice(0,7);
  const categories={hosting:0,ads:0,other:0};
  for(const item of billing.expenses) {
    if(item.incurred_on.slice(0,7)===month && item.incurred_on<=date) categories[item.category]+=item.amount_sum;
  }
  const spend=categories.hosting+categories.ads+categories.other;
  const paid=billing.subscriptions.filter(isPaying);
  const recurring=paid.reduce((sum,row)=>sum+monthlyRate(row),0);
  const average=paid.length ? recurring/paid.length : null;
  const needed=spend===0 ? 0 : average ? Math.ceil(spend/average) : null;
  return {count:paid.length,recurring:Math.round(recurring),categories,spend,average,needed,
    costPerPaid:paid.length ? Math.round(spend/paid.length) : null};
}
