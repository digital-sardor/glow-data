"use server";

import { clientBalance } from "../../lib/balances";
import { recordProcedurePassport } from "../../features/medical/passport-write";
import { assertRequiredAngles } from "../../features/medical/angle-data";
import { can } from "../../lib/features";
import { consume, readUseMilli } from "../../features/stock2";
import { saveServiceVisit } from "../../features/services/visit-write";

import {
  dayField, field, formId, InputError, money, mutate, paymentMethod, serviceByName, whole, type FormState,
} from "../../lib/practice";
import { agreeNextStep, nextWindow } from "../../lib/plans";

export async function closeVisit(id: string, revision: number, originalDay: string, originalTime: string, priorAdvance: string, priorDebt: string, _: FormState, data: FormData) {
  return mutate(async sql => {
    const [appointment] = await sql<{ schedule_revision: number; client_id: string; visit_id: string | null; status: string; day: string; time: string; today: string }[]>`
      select a.schedule_revision, a.client_id, v.id as visit_id, a.status, a.scheduled_on::text as day, to_char(a.scheduled_at, 'HH24:MI') as time, glow.business_date()::text as today
      from glow.appointments a left join glow.visits v on v.appointment_id = a.id where a.id = ${id}`;
    if (!appointment) throw new InputError("Запись не найдена.");
    const alreadyFinished = { notice: "Приём уже завершён. Показываем сохранённый итог." };
    if (appointment.visit_id) return alreadyFinished;
    if (originalDay !== appointment.day || originalTime !== appointment.time) {
      throw new InputError(`Запись перенесли на ${appointment.day.split("-").reverse().join(".")} в ${appointment.time}. Обновите страницу и проверьте время перед завершением.`);
    }
    if (appointment.status !== "booked") throw new InputError("Запись отменена. Верните её, чтобы завершить приём.");
    // Дата визита — день записи, если он уже прошёл (находка T3-01: прошлую неделю можно внести задним числом).
    // Запись в будущем закрывается сегодняшним днём и только с подтверждением (T3-03).
    if (appointment.schedule_revision !== revision) throw new InputError("Запись изменилась. Обновите страницу и проверьте приём.");
    if (appointment.day > appointment.today && data.get("confirmEarly") !== "on") {
      throw new InputError("Запись ещё не наступила. Отметьте «Да, приём был сегодня» или перенесите запись.");
    }
    const visitDay = appointment.day < appointment.today ? appointment.day : appointment.today;

    // Баланс сверяем в транзакции после блокировки кабинета и обработки повтора.
    const current = await clientBalance(sql, appointment.client_id);
    if (current.advance !== priorAdvance || current.debt !== priorDebt) {
      throw new InputError("Баланс клиента изменился. Обновите страницу и проверьте сумму перед завершением.");
    }
    const key = formId(data, "key");
    const service = await serviceByName(sql, field(data, "service", 160, true));
    if (!service) throw new InputError("Укажите услугу.");
    const price = whole(data, "price", { label: "Цена" });
    const discount = whole(data, "discount", { optional: true, label: "Скидка" });
    const batch = formId(data, "batch", false);
    const milli = batch && await can("stock2", sql) ? readUseMilli(data) : null;
    const quantity = batch && milli === null ? whole(data, "quantity", { min: 1, max: 100_000, label: "Количество из партии" }) : 0;
    const received = whole(data, "received", { optional: true, label: "Получено сейчас" });
    const advance = whole(data, "advance", { optional: true, label: "Зачесть из аванса" });
    if (discount > price) throw new InputError("Скидка больше цены. Проверьте скидку.");
    if (price === 0 && data.get("confirmFree") !== "on") throw new InputError("Цена 0 сум. Отметьте «Да, приём бесплатный» или укажите цену.");
    if (received - (price - discount) >= 1_000_000 && received > 2 * (price - discount) && data.get("confirmOver") !== "on") {
      throw new InputError("Получено намного больше цены. Отметьте «Да, излишек — в аванс» или исправьте сумму.");
    }
    const method = paymentMethod(data);
    const notes = field(data, "notes");
    const upcoming = await nextWindow(sql, data);
    const agreement = field(data, "agreement") || upcoming?.agreement;
    const cashDay = field(data,"paymentDay",12) === "visit" ? visitDay : appointment.today;
    await assertRequiredAngles(sql, id, service);
    const [result] = await sql<{ visit_id: string; created: boolean }[]>`
      select * from glow.close_appointment_dated(${id}, ${key}, ${visitDay}::date, ${service}, ${price}, ${discount},
        ${milli === null ? batch : null}, ${quantity}, ${received}, ${method}, ${advance}, ${notes}, ${cashDay}::date)`;
    if (!result.created) return alreadyFinished;
    if (milli !== null && batch) {
      await consume(sql, { batchId: batch, milli, clientId: appointment.client_id, visitId: result.visit_id, day: visitDay });
    }
    await saveServiceVisit(sql, result.visit_id, data);
    await recordProcedurePassport(sql, result.visit_id, service, upcoming);
    await sql`update glow.photos set visit_id = ${result.visit_id} where appointment_id = ${id} and uploaded_at is not null`;
    if (upcoming) {
      await agreeNextStep(sql, appointment.client_id, id, service, upcoming.from, upcoming.to, price - discount);
    }
    if (agreement) {
      await sql`insert into glow.agreements (client_id, visit_id, note, window_from, window_to)
        values (${appointment.client_id}, ${result.visit_id}, ${agreement}, ${upcoming?.from ?? null}, ${upcoming?.to ?? null})`;
    }
    // Сам итог подтверждает закрытие. Отдельно подтверждаем только принятые деньги.
    return { notice: received > 0 ? `Получено ${money(received)}` : "" };
  });
}

export async function clientPayment(id: string, priorDebt: string, priorAdvance: string, _: FormState, data: FormData) {
  return mutate(async sql => {
    const amount = whole(data, "amount", { min: 1, label: "Сумма" });
    const method = paymentMethod(data);
    const key = formId(data, "key");
    const note = field(data, "note");
    const kind = field(data, "kind", 16, true);
    if (kind !== "receipt" && kind !== "refund") throw new InputError("Выберите платёж или возврат.");
    const [saved] = await sql`select id from glow.payments where request_key=${key}`;
    if (!saved) {
      const now = await clientBalance(sql, id);
      if (now.debt !== priorDebt || now.advance !== priorAdvance)
        throw new InputError("Баланс клиента изменился. Обновите страницу и проверьте сумму перед оплатой.");
    }
    // Возврат больше аванса не запрещён (D-025), но только с подтверждением. Повтор того же ключа — без проверки, это тот же платёж.
    if (kind === "refund" && data.get("confirmOver") !== "on") {
      const [{ advance, refundable, repeat }] = await sql<{ advance: string; refundable: string; repeat: boolean }[]>`
        select (select advance from glow.finance_totals('-infinity'::date, glow.business_date(), ${id}))::text as advance,
          glow.refundable_sum(${id})::text as refundable,
          exists(select 1 from glow.payments where request_key = ${key}) as repeat`;
      // Сверх оплаченного — ошибка самого record_payment, независимо от подтверждения.
      if (!repeat && amount <= Number(refundable) && amount > Number(advance)) throw new InputError(
        `Возврат больше аванса на ${(amount - Number(advance)).toLocaleString("ru-RU")} сум. Отметьте «Да, вернуть больше аванса», если это верно.`);
    }
    await sql`select glow.record_payment(${id}, glow.business_date(), ${amount}, ${method}, ${kind}, ${key}, null, ${note})`;
    return `/cabinet/clients/${id}#finances`;
  });
}

export async function receiveBatch(_: FormState, data: FormData) {
  return mutate(async sql => {
    const name = field(data, "product", 160, true);
    const unit = field(data, "unit", 40, true);
    const series = field(data, "series", 80, true);
    const expiry = dayField(data, "expiry");
    const cost = whole(data, "cost", { max: 999_999_999, label: "Себестоимость за единицу" });
    const stockKey = data.has("stockKey") && await can("stock2", sql) ? formId(data, "stockKey") : null;
    const receiptKey = stockKey ?? formId(data, "receiptKey");
    const quantity = stockKey ? readUseMilli(data) : whole(data, "quantity", { min: 1, max: 100_000, label: "Количество" });
    // «ботокс » и «Ботокс» — один препарат, «Флакон» и «флакон» — одна единица (находка T3-10).
    let [product] = await sql<{ id: string; unit: string }[]>`
      select id, unit from glow.products where lower(btrim(name)) = lower(btrim(${name})) order by name = ${name} desc limit 1`;
    if (product && product.unit.trim().toLowerCase() !== unit.trim().toLowerCase()) throw new InputError(`У этого препарата единица «${product.unit}». Укажите её же.`);
    // Срок годности в прошлом — частая опечатка в годе (T3-06): принимаем только с подтверждением.
    const [{ late }] = await sql<{ late: boolean }[]>`select ${expiry}::date < glow.business_date() as late`;
    if (late && data.get("confirmExpired") !== "on") throw new InputError("Срок годности уже прошёл. Проверьте год или отметьте «Да, партия просрочена».");
    if (!product) {
      [product] = await sql<typeof product[]>`insert into glow.products (name, unit) values (${name}, ${unit}) returning id, unit`;
    }
    let [batch] = await sql<{ id: string; expiry: string; cost: string }[]>`
      select id, expires_on::text as expiry, unit_cost_sum as cost from glow.batches where product_id = ${product.id} and series = ${series}`;
    if (batch && (batch.expiry !== expiry || BigInt(batch.cost) !== BigInt(cost))) {
      throw new InputError("Для этой партии уже указаны другие срок или себестоимость.");
    }
    if (!batch) {
      [batch] = await sql<typeof batch[]>`insert into glow.batches (product_id, series, expires_on, unit_cost_sum)
        values (${product.id}, ${series}, ${expiry}, ${cost}) returning id, expires_on::text as expiry, unit_cost_sum as cost`;
    }
    const [receipt] = await sql<{ id: string }[]>`select glow.stock2_post(
      ${batch.id}, glow.business_date(), ${stockKey ? quantity : quantity * 1000}, 'receipt', null, null, null, ${receiptKey}) as id`;
    return `/cabinet/stock?received=${receipt.id}`;
  });
}
