"use server";

import { revalidatePath } from "next/cache";
import { can } from "../../lib/features";
import { inCabinet } from "../../lib/session";
import { importLimit, importTextLimit, readImport, writeImport } from "./import-data";
import { findInCabinet } from "./search-data";

const unavailable = { error: "Действие недоступно. Проверьте вход в кабинет." };

export async function reviewImport(text: string) {
  if (typeof text !== "string" || text.length > importTextLimit || text.split(/\n/u).filter(line => line.trim()).length > importLimit) {
    return { error: "Вставьте до 100 клиентов за один раз." };
  }
  return await inCabinet(async sql => {
    if (!await can("growthStart", sql)) return unavailable;
    return { rows: await readImport(sql, text) };
  }) ?? unavailable;
}

export async function saveImport(text: string) {
  if (typeof text !== "string" || text.length > importTextLimit || text.split(/\n/u).filter(line => line.trim()).length > importLimit) {
    return { error: "Вставьте до 100 клиентов за один раз." };
  }
  const result = await inCabinet(async sql => {
    if (!await can("growthStart", sql)) return unavailable;
    return { added: await writeImport(sql, text) };
  });
  if (result && "added" in result && result.added) revalidatePath("/cabinet", "layout");
  return result ?? unavailable;
}

export async function searchCabinet(query: string) {
  if (typeof query !== "string") return [];
  const term = query.trim().slice(0, 100);
  if (term.length < 2) return [];
  return await inCabinet(async sql => {
    if (!await can("growthStart", sql)) return [];
    const results = await findInCabinet(sql, term);
    return await can("services", sql) ? results : results.filter(item => item.kind !== "service");
  }) ?? [];
}
