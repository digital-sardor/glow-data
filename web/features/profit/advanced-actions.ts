"use server";

import { can } from "../../lib/features";
import {
  dayField,
  field,
  formId,
  InputError,
  mutate,
  paymentMethod,
  whole,
  type FormState,
} from "../../lib/practice";
import { convertInvoice } from "./fx";
import { toMilli } from "../stock2/quantity";

export async function saveInstallments(_: FormState, data: FormData) {
  return mutate(async (sql) => {
    if (!(await can("installments", sql))) throw new InputError("Рассрочка недоступна.");
    const plan = formId(data, "plan")!;
    await sql`select glow.plan_installments(${plan},${dayField(data, "start")},${whole(data, "count", { min: 2, max: 24 })},
      ${whole(data, "interval", { min: 1, max: 365 })},${formId(data, "key")})`;
    const [row] = await sql`select client_id from glow.plans where id=${plan}`;
    return "/cabinet/clients/" + row.client_id + "#installments";
  });
}

export async function saveDeposit(_: FormState, data: FormData) {
  return mutate(async (sql) => {
    if (!(await can("bookingDeposits", sql))) throw new InputError("Бронь с предоплатой недоступна.");
    const booking = formId(data, "booking")!;
    await sql`select glow.take_booking_deposit(${booking},${whole(data, "amount", { min: 1 })},${paymentMethod(data)},${formId(data, "key")})`;
    return "/cabinet/appointments/" + booking + "#booking-deposit";
  });
}

export async function buyUsd(_: FormState, data: FormData) {
  return mutate(async (sql) => {
    if (!(await can("usdPurchases", sql))) throw new InputError("Валютные закупки недоступны.");
    const invoice = convertInvoice(field(data, "usd", 24, true), field(data, "rate", 24, true));
    if (!invoice)
      throw new InputError(
        "Проверьте сумму в долларах и курс. Стоимость партии должна быть от 1 до 1 000 000 000 сум."
      );
    let milli: number;
    try {
      milli = toMilli(field(data, "quantity", 20, true));
    } catch {
      throw new InputError("Количество укажите с точностью до тысячной.");
    }
    await sql`select glow.buy_in_usd(${field(data, "product", 160, true)},${field(data, "unit", 40, true)},${field(data, "series", 80, true)},
      ${dayField(data, "expiry")},${dayField(data, "day")},${milli},${invoice.cents},${invoice.rate}::numeric,${formId(data, "key")})`;
    return "/cabinet/stock#usd-purchases";
  });
}
