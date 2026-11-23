"use server";

import type { TransactionSql } from "postgres";
import {
  businessClock,
  dayField,
  field,
  formId,
  InputError,
  mutate,
  whole,
  type FormState,
} from "../../lib/practice";
import { can, type FeatureKey } from "../../lib/features";
import { bounds } from "./data";

export async function saveExpense(_: FormState, data: FormData) {
  return mutate(async (sql) => {
    await requireAccess(sql, "expenses");
    const date = dayField(data, "date")!,
      category = field(data, "category", 80, true);
    const cadence = field(data, "cadence", 12, true),
      amount = whole(data, "amount", { min: 1 });
    const key = formId(data, "key")!,
      fixed = cadence === "workday" || data.has("fixed");
    const [prior] = await sql`
      select recorded_on::text as day,category,amount_sum as amount,fixed,cash_paid as cash,'once' as cadence
      from glow.expenses where request_key=${key}
      union all select starts_on::text,category,amount_sum,fixed,cash_paid,cadence from glow.expense_rules where id=${key}`;
    if (prior) {
      if (
        prior.day !== date ||
        prior.category !== category ||
        Number(prior.amount) !== amount ||
        prior.fixed !== fixed ||
        prior.cash !== data.has("cash") ||
        prior.cadence !== cadence
      )
        throw new InputError("Эта форма уже сохранена. Откройте её заново.");
      return "/cabinet/settings#expenses";
    }
    if (cadence === "once") {
      if (date > (await businessClock(sql)).day) throw new InputError("Укажите дату не позже сегодняшней.");
      await sql`insert into glow.expenses(request_key,recorded_on,category,amount_sum,fixed,cash_paid)
        values(${key},${date},${category},${amount},${fixed},${data.has("cash")}) on conflict(cabinet_id,request_key) do nothing`;
    } else {
      if (!["monthly", "workday"].includes(cadence)) throw new InputError("Выберите повтор.");
      await sql`insert into glow.expense_rules(id,starts_on,category,amount_sum,fixed,cadence,cash_paid)
        values(${key},${date},${category},${amount},${fixed},${cadence},${data.has("cash")}) on conflict(cabinet_id,id) do nothing`;
    }
    return "/cabinet/settings#expenses";
  });
}

export async function endRule(_: FormState, data: FormData) {
  return mutate(async (sql) => {
    await requireAccess(sql, "expenses");
    await sql`update glow.expense_rules set stopped_on=glow.business_date()+1 where id=${formId(data, "id")} and stopped_on is null`;
    return "/cabinet/settings#expenses";
  });
}

export async function reverseExpense(_: FormState, data: FormData) {
  return mutate(async (sql) => {
    await requireAccess(sql, "expenses");
    await sql`select glow.reverse_expense(${formId(data, "id")},glow.business_date())`;
    return "/cabinet/settings#expenses";
  });
}

export async function saveGoal(_: FormState, data: FormData) {
  return mutate(async (sql) => {
    await requireAccess(sql, "incomeGoal");
    const month = dayField(data, "month")!;
    if (month !== bounds(month.slice(0, 7)).first) throw new InputError("Проверьте месяц цели.");
    await sql`insert into glow.profit_goals(month,target_sum) values(${month},${whole(data, "amount", { min: 1 })})
      on conflict(cabinet_id,month) do update set target_sum=excluded.target_sum`;
    return "/cabinet/finances?p=custom&from=" + month + "&to=" + bounds(month).last + "&planning=1#income-goal";
  });
}

async function requireAccess(sql: TransactionSql, key: FeatureKey) {
  if (!(await can(key, sql))) throw new InputError("Функция недоступна для этой версии кабинета.");
}
