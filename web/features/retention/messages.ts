export const reasons = ["course", "repeat", "control", "cancelled", "long", "birthday", "debt"] as const;
export type Reason = typeof reasons[number];
export const careKeys = ["care_day_two", "care_day_fourteen", "care_repeat"] as const;
export type CareKey = typeof careKeys[number];
export type MessageKey = Reason | CareKey | "campaign";
export const templateKeys: MessageKey[] = [...reasons, ...careKeys, "campaign"];
export type Channel = "whatsapp" | "telegram";
export const channelNames: Record<Channel, string> = { telegram: "Telegram", whatsapp: "WhatsApp" };
export type MessageClient = { name: string; phone: string; channel: string };

export const labels: Record<MessageKey, string> = {
  course: "Курс прервался",
  repeat: "Пора на повтор",
  control: "Контрольный визит",
  cancelled: "Отменила запись",
  long: "Давно не была",
  birthday: "День рождения",
  debt: "Долг",
  care_day_two: "Самочувствие",
  care_day_fourteen: "Результат",
  care_repeat: "Перед повтором",
  campaign: "Приглашение на визит",
};

export const defaultTemplates: Record<MessageKey, string> = {
  course: "{имя}, добрый день! Хотите подобрать удобное время для следующего визита? Есть время {окна}.",
  repeat: "{имя}, здравствуйте! Если хотите запланировать следующий визит, давайте подберём дату. Есть время {окна}.",
  control: "{имя}, добрый день! Напоминаю о контрольном визите. Когда вам удобно? Есть время {окна}.",
  cancelled: "{имя}, здравствуйте! Если вы хотите перенести отменённую запись, напишите, когда вам удобно. Есть время {окна}.",
  long: "{имя}, здравствуйте! Давно не виделись. Если захотите записаться, я помогу выбрать время. Есть время {окна}.",
  birthday: "{имя}, с днём рождения! Желаю вам здоровья и радостного дня.",
  debt: "{имя}, добрый день! Напоминаю об остатке по оплате: {сумма}. Если нужно, сверим расчёты вместе.",
  care_day_two: "{имя}, здравствуйте! Как вы себя чувствуете после визита? Если есть вопросы, напишите мне.",
  care_day_fourteen: "{имя}, добрый день! Как вам результат после визита? Если удобно, пришлите фото, чтобы мы могли его обсудить.",
  care_repeat: "{имя}, здравствуйте! Скоро подойдёт время следующего визита. Хотите подобрать удобную дату? Есть время {окна}.",
  campaign: "{имя}, здравствуйте! Если вы давно хотели записаться, давайте подберём удобное время. Есть время {окна}.",
};

export type Language = "ru" | "uz";
export type Localization = Record<Language, string>;
export type Templates = Record<MessageKey, Localization>;
export type TemplateContext = { name: string; amount?: number | null; windows?: string; language?: Language };
export const templateTokens = ["{имя}", "{сумма}", "{окна}"] as const;

export function renderTemplate(body: string, context: TemplateContext) {
  const uz = context.language === "uz";
  const values = {
    имя: context.name.trim().split(/\s+/)[0] ?? "",
    сумма: context.amount == null ? "" : context.amount.toLocaleString(uz ? "uz-Latn-UZ" : "ru-RU") + (uz ? " so‘m" : " сум"),
    окна: context.windows ?? "",
  };
  // Если свободных окон нет, опускаем целиком стандартное предложение с приглашением.
  const template = context.windows ? body : body.replace(/(?:Есть время:?|Bo‘sh vaqt:)\s*\{окна\}[.!]?/gu, "");
  return template.replace(/\{(имя|сумма|окна)\}/gu, (_, token: keyof typeof values) => values[token]).trim();
}

export function phoneDigits(phone: string) {
  const value = phone.trim();
  if (!/^\+?[\d\s()-]+$/.test(value)) return null;
  const digits = value.replace(/\D/g, "");
  if (!value.startsWith("+") && digits.length === 9) return "998" + digits;
  if (!value.startsWith("+") && !/^998\d{9}$/.test(digits)) return null;
  return /^[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

export function messageHref(client: MessageClient, text: string) {
  const phone = phoneDigits(client.phone);
  if (!phone || !text.trim()) return null;
  const encoded = encodeURIComponent(text.toWellFormed());
  if (client.channel === "whatsapp") return `https://wa.me/${phone}?text=${encoded}`;
  if (client.channel === "telegram") return `https://t.me/+${phone}?text=${encoded}`;
  return null;
}

/** Pure link builder with built-in defaults; callers may pass a saved template and context. */
export function messageLink(client: MessageClient, templateKey: MessageKey, body = defaultTemplates[templateKey], context: Omit<TemplateContext, "name"> = {}) {
  return messageHref(client, renderTemplate(body, { ...context, name: client.name }));
}

export function isTemplateKey(value: string): value is MessageKey {
  return Object.hasOwn(labels, value);
}
