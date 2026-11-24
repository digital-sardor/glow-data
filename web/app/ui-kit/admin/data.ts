/* Вымышленные данные эскизов панели владельца сервиса (поток AK).
   Сервис с 37 кабинетами косметологов в Узбекистане; «сегодня» — вторник 24 ноября 2026.
   Когда поток AA сделает `npm run admin:demo`, эскизы переходят на его данные.
   Имена, почты и телефоны выдуманы. Суммы — целые сумы. */

export const TODAY = "2026-11-24";

export type Tier = "basic" | "pro";
export type SubState = "trial" | "active" | "overdue" | "cancelled" | "blocked";
export type Health = "good" | "watch" | "risk";
export type Source = "Instagram" | "Рекомендация" | "Ролик" | "Telegram";

export type Cabinet = {
  id: string; owner: string; name: string; city: string; email: string; phone: string;
  registered: string; lastActive: string; tier: Tier; state: SubState; paidUntil: string | null;
  clients: number; visits30: number; photos: number; storageMb: number; health: Health; source: Source;
  /** Шаги активации: дата или null. */ steps: { named: string | null; client: string | null; visit: string | null; week2: string | null };
};

export const PRICE: Record<Tier, number> = { basic: 149_000, pro: 290_000 };
export const TRIAL_DAYS = 14;

const day = (offset: number) => {
  const date = new Date(`${TODAY}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
};

// [владелец, кабинет, город, источник, дней с регистрации, дней молчит, версия, состояние, клиентки, приёмы за 30 дней]
const RAW: [string, string, string, Source, number, number, Tier, SubState, number, number][] = [
  ["Нигора Саидова", "Кабинет на Юнусабаде", "Ташкент", "Instagram", 171, 0, "pro", "active", 214, 61],
  ["Малика Юсупова", "Skin Lab", "Ташкент", "Рекомендация", 165, 0, "pro", "active", 188, 54],
  ["Шахноза Алиева", "Studio Nur", "Самарканд", "Instagram", 158, 1, "pro", "active", 142, 38],
  ["Гульнора Рахимова", "Кабинет Гульноры", "Ташкент", "Ролик", 152, 0, "basic", "active", 96, 27],
  ["Феруза Назарова", "Beauty Room", "Бухара", "Рекомендация", 147, 2, "pro", "overdue", 131, 33],
  ["Дильфуза Хасанова", "Эстетика на Чиланзаре", "Ташкент", "Instagram", 140, 0, "pro", "active", 167, 49],
  ["Зарина Мирзаева", "Zarina Skin", "Фергана", "Telegram", 133, 9, "basic", "active", 58, 6],
  ["Мохира Турсунова", "Кабинет у метро Ойбек", "Ташкент", "Рекомендация", 129, 0, "pro", "active", 121, 42],
  ["Севара Исмаилова", "Sevara Beauty", "Наманган", "Instagram", 121, 14, "basic", "overdue", 44, 0],
  ["Камола Абдуллаева", "Kamola Cosmetology", "Ташкент", "Ролик", 118, 1, "pro", "active", 109, 35],
  ["Лобар Усмонова", "Кабинет на Сергели", "Ташкент", "Instagram", 112, 0, "basic", "active", 77, 24],
  ["Нодира Каримбаева", "Lumi Studio", "Самарканд", "Рекомендация", 104, 3, "pro", "active", 98, 29],
  ["Дилноза Эргашева", "Кабинет Дилнозы", "Андижан", "Instagram", 99, 21, "basic", "cancelled", 31, 0],
  ["Умида Жураева", "Glow Point", "Ташкент", "Ролик", 93, 0, "pro", "active", 102, 37],
  ["Шоира Норматова", "Кабинет в Мирабаде", "Ташкент", "Telegram", 88, 1, "basic", "active", 64, 19],
  ["Азиза Сатторова", "Aziza Aesthetic", "Бухара", "Instagram", 84, 6, "basic", "active", 49, 11],
  ["Хилола Бобоева", "Кабинет на Самарканд Дарвозе", "Ташкент", "Рекомендация", 79, 0, "pro", "active", 88, 31],
  ["Гулчехра Юлдашева", "Skin Care Studio", "Карши", "Instagram", 73, 12, "basic", "overdue", 36, 3],
  ["Мадина Ахмедова", "Madina Beauty Lab", "Ташкент", "Ролик", 67, 0, "pro", "active", 81, 28],
  ["Нилуфар Холматова", "Кабинет Нилуфар", "Наманган", "Instagram", 61, 2, "basic", "active", 52, 15],
  ["Робия Каюмова", "Royal Skin", "Ташкент", "Рекомендация", 56, 0, "pro", "active", 73, 26],
  ["Барно Санакулова", "Кабинет на Кукче", "Ташкент", "Telegram", 50, 4, "basic", "active", 41, 12],
  ["Яйра Тошпулатова", "Yayra Studio", "Самарканд", "Instagram", 44, 0, "basic", "active", 38, 14],
  ["Ойгул Рустамова", "Кабинет в Юнусабаде-4", "Ташкент", "Ролик", 39, 8, "basic", "active", 22, 4],
  ["Наргиза Исломова", "Nargiza Skin", "Фергана", "Рекомендация", 35, 1, "pro", "active", 47, 17],
  ["Дурдона Шарипова", "Кабинет Дурдоны", "Ташкент", "Instagram", 30, 0, "basic", "active", 29, 11],
  ["Махлиё Якубова", "Mahliyo Aesthetic", "Ташкент", "Instagram", 26, 0, "pro", "active", 34, 13],
  ["Сайёра Мухаммадиева", "Кабинет на Яккасарае", "Ташкент", "Рекомендация", 21, 2, "basic", "active", 18, 7],
  ["Фотима Олимова", "Fotima Beauty", "Бухара", "Ролик", 17, 0, "basic", "active", 16, 6],
  ["Иноят Тиллаева", "Кабинет Иноят", "Ургенч", "Instagram", 13, 1, "pro", "trial", 14, 5],
  ["Ширин Азимова", "Shirin Studio", "Ташкент", "Instagram", 11, 0, "pro", "trial", 19, 8],
  ["Мунира Хайдарова", "Кабинет на Беруни", "Ташкент", "Telegram", 10, 6, "basic", "trial", 3, 0],
  ["Сабина Пулатова", "Sabina Skin Lab", "Самарканд", "Рекомендация", 8, 0, "pro", "trial", 11, 4],
  ["Гавхар Носирова", "Кабинет Гавхар", "Ташкент", "Ролик", 6, 0, "pro", "trial", 7, 3],
  ["Висола Абдурахманова", "Visola Aesthetic", "Ташкент", "Instagram", 4, 1, "pro", "trial", 2, 0],
  ["Лайло Худойбердиева", "Кабинет в Чорсу", "Ташкент", "Рекомендация", 2, 0, "pro", "trial", 0, 0],
  ["Комила Эшонкулова", "Komila Beauty", "Джизак", "Instagram", 47, 3, "basic", "blocked", 26, 0],
];

const translit: Record<string, string> = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sh", ъ: "", ы: "i", ь: "", э: "e", ю: "yu", я: "ya" };
const latin = (text: string) => text.toLowerCase().split("").map(ch => translit[ch] ?? ch).join("");

export const CABINETS: Cabinet[] = RAW.map(([owner, name, city, source, age, silent, tier, state, clients, visits30], index) => {
  const registered = day(-age);
  const [first, last] = owner.split(" ");
  const paidUntil = state === "trial" ? day(-age + TRIAL_DAYS) : state === "active" ? day(3 + ((index * 7) % 27)) : state === "overdue" ? day(-((index % 5) + 2)) : state === "cancelled" ? day(-25) : day(-10);
  const health: Health = state === "blocked" || state === "cancelled" || silent >= 12 ? "risk" : silent >= 6 || (visits30 < 8 && age > 30) || state === "overdue" ? "watch" : "good";
  const photos = Math.round(clients * (tier === "pro" ? 3.4 : 1.9));
  return {
    id: `cab-${String(index + 1).padStart(2, "0")}`, owner, name, city, source,
    email: `${latin(first)}.${latin(last).slice(0, 4)}@mail.uz`,
    phone: `+998 9${index % 5} ${String(100 + index * 23).slice(0, 3)}-${String(10 + index).padStart(2, "0")}-${String(40 + index * 3).slice(-2)}`,
    registered, lastActive: day(-silent), tier, state, paidUntil, clients, visits30, photos,
    storageMb: Math.round(photos * 1.6), health,
    steps: {
      named: day(-age),
      client: clients > 0 ? day(-age + (index % 2)) : null,
      visit: visits30 > 0 || age > 30 ? day(-age + 1 + (index % 3)) : null,
      week2: age >= 14 && silent < age - 7 ? day(-age + 8 + (index % 4)) : null,
    },
  };
});

export const cabinet = (id: string) => CABINETS.find(item => item.id === id)!;
export const daysSince = (date: string) => Math.round((Date.parse(`${TODAY}T12:00:00Z`) - Date.parse(`${date}T12:00:00Z`)) / 86_400_000);

/* Деньги: регулярный доход — платящие кабинеты (активные и просроченные — долг ещё ждём), без пробных. */
export const paying = CABINETS.filter(item => item.state === "active" || item.state === "overdue");
export const MRR = paying.filter(item => item.state === "active").reduce((total, item) => total + PRICE[item.tier], 0);
export const debtors = CABINETS.filter(item => item.state === "overdue");
export const DEBT = debtors.reduce((total, item) => total + PRICE[item.tier], 0);
export const trialsEnding = CABINETS.filter(item => item.state === "trial" && item.paidUntil && daysSince(item.paidUntil) >= -3);
export const silentCabinets = CABINETS.filter(item => item.state !== "cancelled" && item.state !== "blocked" && daysSince(item.lastActive) >= 7);

/* Доход по месяцам (оплаты, внесённые вручную), июнь–ноябрь; ноябрь идёт. */
export const MONTHS = ["июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь"];
export const INCOME = [1_043_000, 2_384_000, 3_427_000, 4_916_000, 5_902_000, 6_472_000];
export const INCOME_NOV_FULL = 7_210_000; // ожидается к концу месяца, если продлят все, кому пора

/* Регистрации и активные кабинеты по неделям (последние 12 недель). */
export const WEEKS = ["7.09", "14.09", "21.09", "28.09", "5.10", "12.10", "19.10", "26.10", "2.11", "9.11", "16.11", "23.11"];
export const SIGNUPS = [2, 1, 3, 2, 2, 4, 3, 2, 3, 4, 3, 2];
export const ACTIVE = [14, 15, 17, 18, 19, 21, 23, 24, 25, 27, 28, 29];

/* Воронка активации: из всех зарегистрировавшихся за полгода. */
export const FUNNEL = [
  { label: "Зарегистрировались", value: 44 },
  { label: "Назвали кабинет", value: 41 },
  { label: "Добавили клиентку", value: 37 },
  { label: "Закрыли первый приём", value: 33 },
  { label: "Вернулись на второй неделе", value: 29 },
];

/* Когорты: доля кабинетов, активных на неделе N после регистрации, по месяцу регистрации. */
export const COHORTS = [
  { label: "июнь", size: 6, values: [100, 83, 83, 67, 67, 67, 67, 50] },
  { label: "июль", size: 8, values: [100, 88, 75, 75, 75, 63, 63, 63] },
  { label: "август", size: 7, values: [100, 86, 86, 71, 71, 71, 71, 71] },
  { label: "сентябрь", size: 9, values: [100, 89, 78, 78, 78, 67, 67] },
  { label: "октябрь", size: 7, values: [100, 100, 86, 86] },
  { label: "ноябрь", size: 7, values: [100, 86] },
];

/* Использование функций за 30 дней: доля из 35 кабинетов, которые могут ею пользоваться. */
export const FEATURES = [
  { label: "Закрытие приёма", value: 94, tier: "basic" as Tier },
  { label: "Фото до и после", value: 86, tier: "basic" as Tier },
  { label: "Препараты по партиям", value: 71, tier: "basic" as Tier },
  { label: "План процедур", value: 63, tier: "pro" as Tier },
  { label: "«Вернуть» и «Написать»", value: 57, tier: "pro" as Tier },
  { label: "Финансы за период", value: 49, tier: "basic" as Tier },
  { label: "График и неделя", value: 34, tier: "pro" as Tier },
  { label: "«Закрыть день»", value: 22, tier: "pro" as Tier },
];

/* Лиды. */
export type LeadStage = "new" | "demo" | "trial" | "paid" | "lost";
export type Lead = { id: string; name: string; contact: string; source: Source; stage: LeadStage; next: string; due: string; note?: string };
export const STAGES: { key: LeadStage; label: string }[] = [
  { key: "new", label: "Новый" }, { key: "demo", label: "Показ" }, { key: "trial", label: "Пробный" }, { key: "paid", label: "Оплатил" }, { key: "lost", label: "Отказ" },
];
export const LEADS: Lead[] = [
  { id: "l1", name: "Озода Раджабова", contact: "@ozoda.skin", source: "Instagram", stage: "new", next: "Написать первой", due: TODAY },
  { id: "l2", name: "Мадина Каримова", contact: "+998 90 412-33-08", source: "Рекомендация", stage: "new", next: "Позвонить", due: TODAY, note: "От Нигоры Саидовой" },
  { id: "l3", name: "Хуршида Валиева", contact: "@hurshida_cosmo", source: "Ролик", stage: "new", next: "Ответить в директ", due: day(1) },
  { id: "l4", name: "Насиба Тураева", contact: "+998 93 220-18-41", source: "Instagram", stage: "demo", next: "Показ в 15:00", due: TODAY, note: "Самарканд, работает одна" },
  { id: "l5", name: "Гулрух Атаева", contact: "@gulruh.beauty", source: "Telegram", stage: "demo", next: "Прислать запись показа", due: day(2) },
  { id: "l6", name: "Ширин Азимова", contact: "Shirin Studio", source: "Instagram", stage: "trial", next: "Спросить про первую неделю", due: TODAY },
  { id: "l7", name: "Иноят Тиллаева", contact: "Кабинет Иноят", source: "Instagram", stage: "trial", next: "Пробный кончается завтра", due: day(1) },
  { id: "l8", name: "Сабина Пулатова", contact: "Sabina Skin Lab", source: "Рекомендация", stage: "trial", next: "Показать «План процедур»", due: day(3) },
  { id: "l9", name: "Робия Каюмова", contact: "Royal Skin", source: "Рекомендация", stage: "paid", next: "Попросить отзыв", due: day(5) },
  { id: "l10", name: "Наргиза Исломова", contact: "Nargiza Skin", source: "Рекомендация", stage: "paid", next: "Спросить про «План процедур»", due: day(14) },
  { id: "l11", name: "Феруза Олимова", contact: "@feruza.lab", source: "Ролик", stage: "lost", next: "Вернуться в январе", due: day(40), note: "Дорого, пока ведёт в тетради" },
];

/* Входящие: что косметологи отправили через «Написать разработчику». */
export type InboxState = "new" | "work" | "done";
export const INBOX: { id: string; cabinetId: string; when: string; text: string; state: InboxState }[] = [
  { id: "m1", cabinetId: "cab-05", when: "сегодня, 10:14", text: "Не получается добавить вторую партию того же препарата — просит другое название.", state: "new" },
  { id: "m2", cabinetId: "cab-30", when: "сегодня, 09:02", text: "Как перенести клиенток из Excel? У меня их около 200.", state: "new" },
  { id: "m3", cabinetId: "cab-02", when: "вчера, 21:40", text: "Хочу видеть в «Финансах» отдельно наличные и перевод.", state: "new" },
  { id: "m4", cabinetId: "cab-10", when: "22 ноября", text: "Фото «после» иногда переворачивается на айфоне.", state: "work" },
  { id: "m5", cabinetId: "cab-14", when: "20 ноября", text: "Спасибо за «Закрыть день», очень удобно!", state: "done" },
];

/* Журнал и события. */
export const EVENTS = [
  { when: "сегодня, 11:20", icon: "card" as const, text: "Оплата 290 000 сум · Skin Lab, Pro до 24.12", tone: "good" as const },
  { when: "сегодня, 10:14", icon: "send" as const, text: "Новое сообщение · Beauty Room", tone: "accent" as const },
  { when: "сегодня, 09:31", icon: "plus" as const, text: "Регистрация · Кабинет в Чорсу, по приглашению «Нигора»", tone: "accent" as const },
  { when: "вчера, 18:05", icon: "lock" as const, text: "Вход заблокирован · Komila Beauty, причина: просьба владелицы", tone: "bad" as const },
  { when: "вчера, 16:40", icon: "sparkle" as const, text: "Выдан Pro на 14 дней · Gavhar, пробный", tone: "neutral" as const },
  { when: "22 ноября", icon: "edit" as const, text: "Опубликована новость «Закрыть день»", tone: "neutral" as const },
];

export const money = (value: number) => value.toLocaleString("ru-RU");
export const mln = (value: number) => (value / 1e6).toLocaleString("ru-RU", { maximumFractionDigits: 1 });
export const dateText = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`);
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "UTC" });
};
export const shortDate = (date: string) => date.slice(8, 10) + "." + date.slice(5, 7);
export const agoText = (date: string) => {
  const n = daysSince(date);
  if (n <= 0) return "сегодня"; if (n === 1) return "вчера";
  return `${n} ${plural(n, "день", "дня", "дней")} назад`;
};
export function plural(n: number, one: string, few: string, many: string) {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
}
