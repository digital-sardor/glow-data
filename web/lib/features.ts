import { medicalFeatures } from "../features/medical/flags";
import type { TransactionSql } from "postgres";
import { currentCabinetPolicy, readCabinetPolicy, type CabinetPolicy } from "./admin-cabinet";
import type { Tier } from "../features/tier/data";

type Feature = { tier: Tier; ready: boolean; title: string };
const basic = (title: string): Feature => ({ tier: "basic", ready: false, title });
const pro = (title: string): Feature => ({ tier: "pro", ready: false, title });
const existing = (title: string): Feature => ({ tier: "pro", ready: true, title });
/** Включено после проверки K: тест модуля, страж вёрстки, экран на 375 и 1440 в обеих темах. */
const checked = (feature: Feature): Feature => ({ ...feature, ready: true });

// Только проверенные до этой ночи функции начинают с ready: true.
// Новые открывают K/F по одной после теста и проверки экрана.
export const features = {
  ...medicalFeatures,
  growthStart: checked(basic("Быстрый старт")), growthShare: checked(pro("Картинки для публикаций")), growthTools: checked(basic("Архив и обратная связь")),
  analytics: existing("Аналитика"),
  clientViews: existing("Таблица и доска клиентов"),
  flexibleComparison: existing("Сравнение периодов"),
  stockMovements: existing("Движения препаратов"),
  services: checked(basic("Услуги")), servicePassport: checked(pro("Паспорт услуги")), repeatVisit: checked(basic("Повторить приём")),
  discounts: checked(pro("Скидки")), courses: checked(pro("Курсы процедур")), visitNotes: checked(basic("Заметка к приёму")),
  protocols: checked(pro("Протоколы")), timers: checked(pro("Таймеры")), plannedPrices: checked(pro("Изменения цен")),
  stock2: checked(basic("Дробный расход")), openVials: checked(pro("Вскрытые флаконы")), stockForecast: checked(pro("Запас на неделю")),
  inventory: checked(pro("Инвентаризация")), suppliers: checked(pro("Поставщики")), batchReactions: checked(pro("Реакции по партии")),
  schedule: checked(basic("График")), capacity: checked(pro("Загрузка")), waitlist: checked(pro("Лист ожидания")),
  clientReliability: checked(pro("Надёжность клиентки")), courseBooking: checked(pro("Запись курса")), scheduleGaps: checked(pro("Свободные окна")), workplaces: pro("Места работы"),
  calendar: pro("Календарь"), tomorrow: checked(pro("Подготовка к завтра")),
  retention: checked(pro("Вернуть клиентов")), templates: checked(pro("Шаблоны сообщений")), followup: checked(pro("Цепочки заботы")),
  referrals: checked(pro("Рекомендации")), campaigns: checked(pro("Кампании")), publicBooking: pro("Подтверждение по ссылке"),
  publicReview: pro("Отзыв по ссылке"),
  expenses: checked(pro("Расходы")), profit: checked(pro("Прибыль")), incomeGoal: checked(pro("Цель месяца")),
  forecast: checked(pro("Прогноз")), cashCheck: checked(pro("Сверка наличных")), installments: pro("Рассрочка"),
  paymentPromises: checked(pro("Обещанные переводы")), marginAlerts: checked(pro("Маржа услуг")),
  usdPurchases: pro("Закупки в долларах"), bookingDeposits: pro("Бронь с предоплатой"),
  dayplan: checked(pro("План дня")), closeDay: checked(basic("Закрыть день")), advisor: checked(pro("Советник")),
  pulse: pro("Пульс кабинета"), weekSummary: pro("Ваша неделя"), notifications: checked(pro("Уведомления")),
} satisfies Record<string, Feature>;

export type FeatureKey = keyof typeof features;
export type FeatureAccess = "hidden" | "locked" | "open";

export function accessFor(key: FeatureKey, tier: Tier, flags: CabinetPolicy["flags"] = {}): FeatureAccess {
  const feature = features[key];
  const rule = flags[key];
  // Public links need a separate release decision (D-047).
  if ((key === "publicBooking" || key === "publicReview") && !feature.ready) return "hidden";
  if (!(rule?.enabled ?? feature.ready)) return "hidden";
  return (rule?.tier ?? feature.tier) === "basic" || tier === "pro" ? "open" : "locked";
}

export function openFeatures({ tier, flags }: CabinetPolicy) {
  return (Object.keys(features) as FeatureKey[]).filter(key => accessFor(key, tier, flags) === "open");
}

export async function featureAccess(key: FeatureKey, sql?: TransactionSql) {
  const { tier, flags } = await (sql ? readCabinetPolicy(sql) : currentCabinetPolicy());
  return accessFor(key, tier, flags);
}

/** Для действия записи передайте его sql: уровень и изменение проверяются в одной транзакции кабинета. */
export async function can(key: FeatureKey, sql?: TransactionSql) {
  return await featureAccess(key, sql) === "open";
}
