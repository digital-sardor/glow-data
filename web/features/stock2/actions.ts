"use server";

import { can, type FeatureKey } from "../../lib/features";
import { dayField, field, formId, identifier, InputError, mutate, whole, type FormState } from "../../lib/practice";
import type { TransactionSql } from "postgres";
import { toMilli } from "./quantity";

function amount(data: FormData, name: string, allowZero = false) {
  try {
    const milli = toMilli(field(data,name,20,true));
    if (!allowZero && milli === 0) throw new Error("Укажите количество больше нуля.");
    return milli;
  } catch (error) { throw new InputError((error as Error).message); }
}

function stockAction(feature: FeatureKey, work: (sql: TransactionSql) => Promise<void>) {
  return mutate(async sql => {
    if (!await can(feature,sql)) throw new InputError("Действие недоступно в этой версии кабинета.");
    await work(sql);
    return "/cabinet/stock#stock2-" + feature;
  });
}

export async function openVial(_: FormState,data: FormData) {
  return stockAction("openVials",async sql => {
    await sql`select glow.stock2_open(${formId(data,"batch")},${dayField(data,"day")},${whole(data,"days",{min:1,max:3650,label:"Срок после вскрытия"})},
      ${amount(data,"qty")},${formId(data,"key")})`;
  });
}

export async function recordLoss(_: FormState,data: FormData) {
  return stockAction("openVials",async sql => {
    await sql`select glow.stock2_loss(${formId(data,"vial")},${amount(data,"qty")},${field(data,"note",500,true)},${formId(data,"key")})`;
  });
}

export async function undoLoss(_: FormState,data: FormData) {
  return stockAction("openVials",async sql => {
    const [move] = await sql`select id from glow.stock2_movements where id=${formId(data,"movement")} and kind='loss' and reversal_of is null`;
    if (!move) throw new InputError("Потери не найдены.");
    await sql`select glow.reverse_entry('stock',${move.id},glow.business_date())`;
  });
}

export async function setMinimum(_: FormState,data: FormData) {
  return stockAction("stockForecast",async sql => {
    await sql`insert into glow.stock2_minimums(product_id,min_milli) values(${formId(data,"product")},${amount(data,"qty",true)})
      on conflict(cabinet_id,product_id) do update set min_milli=excluded.min_milli`;
  });
}

export async function countBatch(_: FormState,data: FormData) {
  return stockAction("inventory",async sql => {
    const [batch,expected] = field(data,"snapshot",62,true).split("/");
    if (!identifier(batch) || !/^\d{1,18}$/.test(expected ?? "")) throw new InputError("Выберите партию для пересчёта.");
    await sql`select glow.stock2_count(${batch},${expected},${amount(data,"qty",true)},${field(data,"note",500,true)},${formId(data,"key")})`;
  });
}

export async function undoCount(_: FormState,data: FormData) {
  return stockAction("inventory",async sql => {
    const [count] = await sql`select movement_id from glow.stock2_counts where id=${formId(data,"count")} and movement_id is not null`;
    if (!count) throw new InputError("Исправление не найдено.");
    await sql`select glow.reverse_entry('stock',${count.movement_id},glow.business_date())`;
  });
}

export async function saveSupplier(_: FormState,data: FormData) {
  return stockAction("suppliers",async sql => {
    const name = field(data,"name",160,true), contact = field(data,"contact",160);
    await sql`insert into glow.stock2_suppliers(name,contact) values(${name},${contact})
      on conflict(cabinet_id,lower(btrim(name))) do nothing`;
    const [saved] = await sql`select contact from glow.stock2_suppliers where lower(btrim(name))=lower(btrim(${name}))`;
    if (saved.contact!==contact) throw new InputError("Поставщик с таким названием уже есть. Проверьте его контакт.");
  });
}

export async function linkSupplier(_: FormState,data: FormData) {
  return stockAction("suppliers",async sql => {
    await sql`select glow.stock2_link_supplier(${formId(data,"receipt")},${formId(data,"supplier")})`;
  });
}

export async function recordReaction(_: FormState,data: FormData) {
  return stockAction("batchReactions",async sql => {
    await sql`select glow.stock2_react(${formId(data,"movement")},${dayField(data,"day")},${field(data,"note",1000,true)},${formId(data,"key")})`;
  });
}
