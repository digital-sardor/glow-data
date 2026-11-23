"use server";

import { can } from "../../lib/features";
import {
  businessClock,
  dayField,
  formId,
  InputError,
  mutate,
  paymentMethod,
  whole,
  type FormState,
} from "../../lib/practice";
import { cashDay } from "./cash";

export async function reconcileCash(_: FormState, data: FormData) {
  return mutate(async (sql) => {
    if (!(await can("cashCheck", sql))) throw new InputError("Сверка недоступна.");
    const day = dayField(data, "day")!,
      open = whole(data, "opening"),
      counted = whole(data, "counted");
    if (day > (await businessClock(sql)).day) throw new InputError("Проверьте дату сверки.");
    const cash = await cashDay(sql, day);
    await sql`insert into glow.cash_checks(request_key,checked_on,opening_sum,expected_sum,counted_sum)
      values(${formId(data, "key")},${day},${open},${open + cash.movement},${counted})
      on conflict(cabinet_id,request_key) do nothing`;
    return "/cabinet/finances?p=custom&from=" + day + "&to=" + day + "&planning=1#cash-check";
  });
}

export async function promiseTransfer(_: FormState, data: FormData) {
  return mutate(async (sql) => {
    if (!(await can("paymentPromises", sql))) throw new InputError("Обещанные переводы недоступны.");
    const client = formId(data, "client")!;
    await sql`select glow.promise_transfer(${client},${whole(data, "amount", { min: 1 })},${dayField(data, "due")},${formId(data, "key")})`;
    return "/cabinet/clients/" + client + "#promises";
  });
}

export async function collectDue(_: FormState, data: FormData) {
  return mutate(async (sql) => {
    const id = formId(data, "due")!;
    const [due] = await sql`select kind,client_id from glow.payment_dues where id=${id}`;
    if (!due || !(await can(due.kind === "promise" ? "paymentPromises" : "installments", sql)))
      throw new InputError("Срок оплаты недоступен.");
    const method = due.kind === "promise" ? "transfer" : paymentMethod(data);
    await sql`select glow.collect_due(${id},${formId(data, "key")},${method})`;
    return "/cabinet/clients/" + due.client_id + (due.kind === "promise" ? "#promises" : "#installments");
  });
}
