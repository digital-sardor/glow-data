"use server";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { changeAdmin, type AdminOperation } from "./data";
import { features } from "../../lib/features";

const fields: Record<AdminOperation, string> = {
  tariff: "tier price_sum period_months trial_days",
  subscription: "cabinet_id tier status paid_until trial_until agreed_price_sum",
  payment: "id cabinet_id amount_sum method paid_on",
  payment_renew: "id cabinet_id amount_sum method paid_on tier paid_until",
  reverse_payment: "id reversal_of paid_on",
  block: "cabinet_id blocked",
  cabinet_note: "cabinet_id contact source note next_action due_on",
  lead: "id name contact source stage next_action due_on note",
  invitation: "id lead_id tier trial_days valid_until",
  news: "id title body published",
  inbox: "id cabinet_id status note",
  flag: "feature cabinet_id tier enabled",
  settings: "invite_only self_tier downgrade_expired announcement show_internal",
  filter: "id name filters",
  remove_filter: "id",
};
export async function saveAdmin(op: AdminOperation, form: FormData) {
  if (!Object.hasOwn(fields, op)) return { error: "Неизвестное действие." };
  const values: Parameters<typeof changeAdmin>[1] = {};
  for (const key of fields[op].split(" ")) {
    const raw = form.get(key);
    if (typeof raw !== "string") continue;
    const value = raw.trim();
    if (key.endsWith("_sum") && value && (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))))
      return { error: "Введите целое число сумов." };
    if (key === "filters") {
      try {
        const spec = JSON.parse(value);
        if (
          !spec ||
          typeof spec.filter !== "string" ||
          typeof spec.query !== "string" ||
          (spec.sort !== null && (typeof spec.sort?.key !== "string" || !["asc", "desc"].includes(spec.sort.dir)))
        )
          return { error: "Проверьте набор." };
        const additional = spec.additional ?? [];
        if (!Array.isArray(additional) || !additional.every((q) => typeof q === "string"))
          return { error: "Проверьте условия поиска." };
        values[key] = { filter: spec.filter, query: spec.query, additional, sort: spec.sort };
      } catch {
        return { error: "Проверьте набор." };
      }
    } else values[key] = value || (key === "announcement" ? "" : null);
  }
  if (op === "flag" && !Object.hasOwn(features, String(values.feature))) return { error: "Выберите функцию." };
  if ((op === "payment" || op === "payment_renew") && Number(values.amount_sum || 0) <= 0) return { error: "Сумма должна быть больше нуля." };
  if (
    op === "subscription" &&
    ((values.status === "trial" && !values.trial_until) || (values.status === "active" && !values.paid_until))
  )
    return { error: "Укажите дату окончания пробного срока или оплаченного периода." };
  try {
    await changeAdmin(op, values);
  } catch (error) {
    unstable_rethrow(error);
    return { error: "Не удалось сохранить. Проверьте значения, даты и актуальность записи." };
  }
  revalidatePath("/admin", "layout");
  return { ok: true };
}
