import type { TransactionSql } from "postgres";
import { currentTier, readTier, type Tier } from "../features/tier/data";

type Feature = { tier: Tier; ready: boolean; title: string };
const basic = (title: string): Feature => ({ tier: "basic", ready: false, title });
const pro = (title: string): Feature => ({ tier: "pro", ready: false, title });
const existing = (title: string): Feature => ({ tier: "pro", ready: true, title });
/** Включено после проверки K: тест модуля, страж вёрстки, экран на 375 и 1440 в обеих темах. */
const checked = (feature: Feature): Feature => ({ ...feature, ready: true });

// Только проверенные до этой ночи функции начинают с ready: true.
// Новые открывают K/F по одной после теста и проверки экрана.
export const features = {
  analytics: existing("Аналитика"),
  clientViews: existing("Таблица и доска клиентов"),
  flexibleComparison: existing("Сравнение периодов"),
  stockMovements: existing("Движения препаратов"),
  services: checked(basic("Услуги")), servicePassport: checked(pro("Паспорт услуги")), repeatVisit: checked(basic("Повторить приём")),
  discounts: checked(pro("Скидки")), courses: checked(pro("Курсы процедур")), visitNotes: checked(basic("Заметка к приёму")),
  protocols: pro("Протоколы"), timers: pro("Таймеры"), plannedPrices: pro("Изменения цен"),
  stock2: basic("Дробный расход"), openVials: pro("Вскрытые флаконы"), stockForecast: pro("Запас на неделю"),
  inventory: pro("Инвентаризация"), suppliers: pro("Поставщики"), batchReactions: pro("Реакции по партии"),
  schedule: basic("График"), capacity: pro("Загрузка"), waitlist: pro("Лист ожидания"),
  clientReliability: pro("Надёжность клиентки"), courseBooking: pro("Запись курса"), scheduleGaps: pro("Свободные окна"), workplaces: pro("Места работы"),
  calendar: pro("Календарь"), tomorrow: pro("Подготовка к завтра"),
  retention: pro("Вернуть клиентов"), templates: pro("Шаблоны сообщений"), followup: pro("Цепочки заботы"),
  referrals: pro("Рекомендации"), campaigns: pro("Кампании"), publicBooking: pro("Подтверждение по ссылке"),
  publicReview: pro("Отзыв по ссылке"),
  expenses: pro("Расходы"), profit: pro("Прибыль"), incomeGoal: pro("Цель месяца"),
  forecast: pro("Прогноз"), cashCheck: pro("Сверка наличных"), installments: pro("Рассрочка"),
  paymentPromises: pro("Обещанные переводы"), marginAlerts: pro("Маржа услуг"),
  usdPurchases: pro("Закупки в долларах"), bookingDeposits: pro("Бронь с предоплатой"),
  dayplan: pro("План дня"), closeDay: basic("Закрыть день"), advisor: pro("Советник"),
  pulse: pro("Пульс кабинета"), weekSummary: pro("Ваша неделя"), notifications: pro("Уведомления"),
} satisfies Record<string, Feature>;

export type FeatureKey = keyof typeof features;
export type FeatureAccess = "hidden" | "locked" | "open";

export function accessFor(key: FeatureKey, tier: Tier): FeatureAccess {
  const feature = features[key];
  if (!feature.ready) return "hidden";
  return feature.tier === "basic" || tier === "pro" ? "open" : "locked";
}

export function openFeatures(tier: Tier) {
  return (Object.keys(features) as FeatureKey[]).filter(key => accessFor(key, tier) === "open");
}

/** Для действия записи передайте его sql: уровень и изменение проверяются в одной транзакции кабинета. */
export async function can(key: FeatureKey, sql?: TransactionSql) {
  if (!features[key].ready) return false;
  return accessFor(key, sql ? await readTier(sql) : await currentTier()) === "open";
}
