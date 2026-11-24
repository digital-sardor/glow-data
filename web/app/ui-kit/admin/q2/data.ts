import { CABINETS, INCOME, MRR, PRICE, TODAY, daysSince, paying, type Cabinet } from "../data";

/* Вымышленные данные эскизов второй очереди (D-001): цели, касания, шаблоны, лид, расходы, идеи, лимиты, журнал. */

export const MONTH_PACE = 24 / 30; // 24 ноября: прошло 80 % месяца
export const GOALS = { cabinets: 45, mrr: 9_000_000 };
export const DELTA = { cabinets: 3, active7: 2, new30: 9, pro: 1, mrr: 290_000 };

/** Здоровье из понятных причин: каждая причина — строка. */
export function reasons(c: Cabinet) {
  const out: { text: string; tone: "good" | "warn" | "bad" }[] = [];
  const silent = daysSince(c.lastActive);
  if (silent >= 6) out.push({ text: `Не заходит ${silent} дн.`, tone: silent >= 12 ? "bad" : "warn" });
  if (c.visits30 < 8 && daysSince(c.registered) > 30) out.push({ text: `Закрыла ${c.visits30} приёмов за 30 дней`, tone: "warn" });
  if (c.state === "overdue") out.push({ text: "Оплата просрочена", tone: "bad" });
  if (c.state === "trial" && c.paidUntil && daysSince(c.paidUntil) >= -3) out.push({ text: "Пробный кончается за 3 дня", tone: "warn" });
  if (!out.length) out.push({ text: "Заходит каждый день и закрывает приёмы", tone: "good" });
  return out;
}

export const TOUCHES = [
  { when: "22.11 · 18:40", icon: "send" as const, tone: "accent" as const, text: "Написал в Telegram: напоминание об оплате" },
  { when: "15.11 · 11:05", icon: "phone" as const, tone: "neutral" as const, text: "Звонок: уехала на учёбу до 20.11, вернётся — продлит" },
  { when: "22.10 · 10:12", icon: "cash" as const, tone: "good" as const, text: "Оплата Pro на месяц · 290 000 сум · Payme" },
  { when: "03.07 · 16:30", icon: "check" as const, tone: "good" as const, text: "Закрыла первый приём" },
  { when: "01.07 · 12:00", icon: "plus" as const, tone: "neutral" as const, text: "Зарегистрировалась по ссылке из Instagram" },
];

export const TEMPLATES = {
  pay: (name: string, sum: number) => `${name}, здравствуйте! Подписка Pro закончилась 18 ноября. Чтобы фото и план процедур остались под рукой, продлите на месяц — ${sum.toLocaleString("ru-RU")} сум. Если удобнее перевод — пришлю реквизиты.`,
  silent: (name: string) => `${name}, добрый день! Давно не видел вас в Glow Data. Что-то мешает? Если неудобно закрывать приём — покажу за 10 минут по видео.`,
  trialEnd: (name: string) => `${name}, пробный период заканчивается послезавтра. Всё сохранится, если продлите на Pro. Есть вопросы — отвечу здесь.`,
};

export const LEAD = {
  name: "Дилором Каримова", studio: "Кабинет на Буюк Ипак Йули", contact: "@dilorom.skin", phone: "+998 90 412-55-17",
  source: "Instagram", stage: "demo" as const, next: "Показ по видео", due: "2026-11-25 15:00",
  feed: [
    { when: "23.11 · 19:20", icon: "send" as const, tone: "accent" as const, text: "Договорились о показе завтра в 15:00" },
    { when: "21.11 · 13:02", icon: "send" as const, tone: "neutral" as const, text: "Ответила на сторис: «Сколько стоит и можно ли с телефона?»" },
    { when: "21.11 · 12:48", icon: "plus" as const, tone: "neutral" as const, text: "Лид добавлен из Instagram" },
  ],
};
export const LOST_REASONS = ["Дорого", "Пока ведёт в тетради", "Нет времени разбираться", "Выбрала другую программу", "Не ответила"];

export const EXPENSES = [420_000, 420_000, 880_000, 920_000, 1_150_000, 1_210_000]; // хостинг + реклама, июнь–ноябрь
export const PROFIT = INCOME.map((value, index) => value - EXPENSES[index]);
export const CHURN = { month: 2, rate: 6, life: 11 }; // ушли за месяц, % оттока, средний срок жизни в месяцах
export const BREAK_EVEN = Math.ceil(EXPENSES.at(-1)! / PRICE.basic);
export const FORECAST = [MRR, Math.round(MRR * 1.08), Math.round(MRR * 1.15)];
export { MRR, paying, CABINETS, TODAY };

export const TOPICS = [
  { key: "batch", label: "Партии препаратов", value: 9 },
  { key: "move", label: "Перенос клиенток из тетради", value: 7 },
  { key: "fin", label: "Финансы и отчёты", value: 5 },
  { key: "photo", label: "Фото до и после", value: 3 },
];
export const IDEAS = [
  { title: "Импорт клиенток из таблицы", asked: 7, state: "Делаем" },
  { title: "Напоминание клиентке о повторе", asked: 6, state: "Думаем" },
  { title: "Отчёт за месяц одним файлом", asked: 4, state: "Думаем" },
  { title: "Несколько мастеров в кабинете", asked: 2, state: "Позже" },
];

export const LIMITS = [
  { label: "База данных", used: 285, limit: 500, unit: "МБ", note: "Бесплатный тариф Supabase · растёт ~12 МБ в неделю" },
  { label: "Хранилище фото", used: 0.74, limit: 1, unit: "ГБ", note: "При таком росте кончится примерно через 6 недель" },
  { label: "Передача данных Vercel", used: 31, limit: 100, unit: "ГБ в месяц" },
  { label: "Запуски функций Vercel", used: 0.21, limit: 1, unit: "млн в месяц" },
];

export const LOG = [
  { id: "l1", when: "24.11 · 10:42", area: "Оплаты", icon: "cash" as const, text: "Внесена оплата · Skin Lab", who: "Сардор",
    diff: [{ field: "Оплачено до", before: "22.11.2026", after: "22.12.2026" }, { field: "Состояние", before: "Просрочен", after: "Оплачен" }] },
  { id: "l2", when: "24.11 · 09:15", area: "Кабинеты", icon: "clock" as const, text: "Продлён пробный на 7 дней · Кабинет на Беруни", who: "Сардор",
    diff: [{ field: "Пробный до", before: "28.11.2026", after: "05.12.2026" }] },
  { id: "l3", when: "23.11 · 18:02", area: "Тарифы", icon: "card" as const, text: "Изменена цена Pro", who: "Сардор",
    diff: [{ field: "Цена в месяц", before: "250 000 сум", after: "290 000 сум" }] },
  { id: "l4", when: "23.11 · 12:30", area: "Продажи", icon: "tag" as const, text: "Лид перешёл в «Показ» · Дилором Каримова", who: "Сардор",
    diff: [{ field: "Этап", before: "Новый", after: "Показ" }, { field: "Следующий шаг", before: "—", after: "Показ по видео, 25.11" }] },
  { id: "l5", when: "22.11 · 16:48", area: "Доступ", icon: "lock" as const, text: "Закрыт вход · Komila Beauty", who: "Сардор",
    diff: [{ field: "Вход", before: "Открыт", after: "Закрыт: не оплачено 30 дней" }] },
];
