"use server";
import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { changeAdmin, type AdminOperation } from "./data";
import { features } from "../../lib/features";
import { requireAdminFormOrigin } from "../../lib/admin-session";

const fields: Record<AdminOperation, string> = {
  tariff: "tier price_sum period_months trial_days annual_price_sum",
  subscription: "revision cabinet_id tier price_tier grant_access status paid_until trial_until agreed_price_sum billing_months",
  payment: "id cabinet_id amount_sum method paid_on",
  payment_renew: "revision id cabinet_id amount_sum method paid_on tier paid_until apply_terms promo_code discount_pct",
  reverse_payment: "id reversal_of paid_on",
  block: "cabinet_id blocked",
  cabinet_note: "cabinet_id contact source note next_action due_on",
  lead: "id name contact source stage next_action due_on note due_time loss_reason",
  invitation: "id lead_id tier trial_days valid_until",
  news: "id title body published",
  inbox: "id cabinet_id status note tag",
  flag: "feature cabinet_id tier enabled",
  settings: "invite_only self_tier downgrade_expired announcement show_internal service_name owner_contact invoice_details",
  filter: "id name filters",
  remove_filter: "id",
  goal: "cabinet_goal income_goal_sum",
  grant_pro: "revision cabinet_id",
  task: "id kind source_day done",
  touch: "id cabinet_id lead_id medium note",
  bulk_tag: "id ids tag",
  bulk_trial: "id ids",
  lead_import: "id rows",
  expense: "id title category incurred_on amount_sum",
  promotion: "id code discount valid_until enabled",
  idea: "id title status note",
  ops_observation: "deployed_at deployed_version backup_at vercel_requests vercel_transfer_mb measured_on",
  owner_profile: "display_name",
  sessions_end: "id",

};
export async function saveAdmin(op: AdminOperation, form: FormData) {
  await requireAdminFormOrigin();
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
    } else if (key === "ids") {
      const ids = value.split(",");
      if (ids.length > 100 || !ids.every(id => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)))
        return { error: "Выберите до 100 кабинетов." };
      values[key] = ids;
    } else if (key === "rows") {
      const rows = value.split(/\r?\n/).filter(line => line.trim()).map(line => {
        const [name, contact, source = "", ...rest] = line.split(/[;\t]/).map(cell => cell.trim());
        return { name, contact, source, rest };
      });
      if (!rows.length || rows.length > 40 || rows.some(row => row.rest.length || !row.name || row.name.length > 120 ||
          !row.contact || row.contact.length > 200 || row.source.length > 200))
        return { error: "Вставьте до 40 строк в формате «Имя; контакт; источник»." };
      values[key] = rows.map(({ name, contact, source }) => ({ name, contact, source }));
    } else values[key] = value || (["announcement", "owner_contact", "invoice_details", "tag"].includes(key) ? "" : null);
  }
  if ((op==="subscription" || op==="payment_renew" || op==="grant_pro") && !values.revision)
    return {error:"Форма устарела. Обновите страницу и проверьте подписку."};
  if (op === "flag") {
    if (!Object.hasOwn(features, String(values.feature))) return { error: "Выберите функцию." };
    // Для общего правила поле присутствует и пусто. Отсутствие поля не означает «все».
    const target = form.getAll("cabinet_id");
    if (target.length !== 1 || typeof target[0] !== "string" || (target[0] !== "" && !target[0].trim())) {
      return { error: "Выберите область действия и откройте правило заново." };
    }
  }
  if (op === "payment" || op === "payment_renew") {
    const amount = Number(values.amount_sum || 0);
    if (amount <= 0) return { error: "Сумма должна быть больше нуля." };
    if (amount > 1_000_000_000) return { error: "Сумма одной оплаты должна быть не больше 1 000 000 000 сум." };
  }
  if (
    op === "subscription" &&
    ((values.status === "trial" && !values.trial_until) || (values.status === "active" && !values.paid_until))
  )
    return { error: "Укажите дату окончания пробного срока или оплаченного периода." };
  try {
    await changeAdmin(op, values);
  } catch (error) {
    unstable_rethrow(error);
    // Только известные сообщения для владельца. Внутренние ошибки остаются в журнале.
    const known: Record<string, string> = {
      "Подписка изменилась":"Подписка изменилась. Обновите страницу и проверьте срок до сохранения.",
      "Список для продления изменился":"Состав группы изменился. Обновите список и проверьте выбранные кабинеты.",
      "Укажите срок Pro":"Укажите действующий срок в форме подписки.",
      "Дата оплаты раньше регистрации кабинета": "Дата оплаты раньше регистрации кабинета. Проверьте дату.",
      "Дата оплаты в будущем": "Выберите дату оплаты не позже сегодняшней.",
      "Дата исправления раньше оплаты": "Исправление нельзя провести раньше самой оплаты.",
      "Номер платежа уже использован": "Такой платёж уже есть. Сверьте журнал, прежде чем продолжить.",
      "Промокод не действует": "Промокод недействителен или его срок истёк.",
      "Цена тарифа не задана": "Сначала укажите цену тарифа в разделе «Деньги и тарифы».",
      "Сумма должна совпасть с ценой после скидки": "Условия изменились. Обновите тариф и сверьте сумму со скидкой.",
    };
    if (error instanceof Error && Object.hasOwn(known, error.message)) return { error: known[error.message] };
    return { error: "Не удалось сохранить. Проверьте значения, даты и актуальность записи." };
  }
  if (op === "sessions_end" && (!values.id || form.get("current") === "yes")) redirect("/admin/login");
  revalidatePath("/admin", "layout");
  return { ok: true };
}
