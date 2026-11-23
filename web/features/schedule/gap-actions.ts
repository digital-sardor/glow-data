"use server";

import { can } from "../../lib/features";
import { businessClock, cabinet, dayField, InputError, whole, type FormState } from "../../lib/practice";
import { gapSuggestions } from "./suggestions";

export type GapResult = FormState & {
  minutes: number; days: Awaited<ReturnType<typeof gapSuggestions>>;
};

export async function searchGaps(_: GapResult, data: FormData): Promise<GapResult> {
  try {
    return await cabinet(async sql => {
      if (!await can("scheduleGaps", sql)) return { error: "Подбор окон недоступен.", minutes: 0, days: [] };
      const from = dayField(data, "gapFrom")!;
      const minutes = whole(data, "gapMinutes", { min: 1, max: 720, label: "Длительность" });
      const { day } = await businessClock(sql);
      return { error: "", minutes, days: await gapSuggestions(sql, from < day ? day : from, minutes) };
    });
  } catch (error) {
    if (error instanceof InputError) return { error: error.message, minutes: 0, days: [] };
    throw error;
  }
}
