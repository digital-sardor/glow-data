export const reasons = ["course", "repeat", "control", "cancelled", "long", "birthday", "debt"] as const;
export type Reason = typeof reasons[number];
export type Channel = "whatsapp" | "telegram";
export const channelNames: Record<Channel, string> = { telegram: "Telegram", whatsapp: "WhatsApp" };
export type MessageClient = { name: string; phone: string; channel: string };

export const labels: Record<Reason, string> = {
  course: "Курс прервался",
  repeat: "Пора на повтор",
  control: "Контрольный визит",
  cancelled: "Отменила запись",
  long: "Давно не была",
  birthday: "День рождения",
  debt: "Долг",
};

export const defaultTemplates: Record<Reason, string> = {
  course: "{имя}, добрый день! Хотите подобрать удобное время для следующего визита? {окна}",
  repeat: "{имя}, здравствуйте! Если хотите запланировать следующий визит, давайте подберём дату. {окна}",
  control: "{имя}, добрый день! Напоминаю о контрольном визите. Когда вам удобно? {окна}",
  cancelled: "{имя}, здравствуйте! Если вы хотите перенести отменённую запись, напишите, когда вам удобно. {окна}",
  long: "{имя}, здравствуйте! Давно не виделись. Если захотите записаться, я помогу выбрать время. {окна}",
  birthday: "{имя}, с днём рождения! Желаю вам здоровья и радостного дня.",
  debt: "{имя}, добрый день! Напоминаю об остатке по оплате: {сумма}. Если нужно, сверим расчёты вместе.",
};

export type TemplateContext = { name: string; amount?: number | null; windows?: string };
export const templateTokens = ["{имя}", "{сумма}", "{окна}"] as const;

export function renderTemplate(body: string, context: TemplateContext) {
  const values = {
    имя: context.name.trim().split(/\s+/)[0] ?? "",
    сумма: context.amount == null ? "" : context.amount.toLocaleString("ru-RU") + " сум",
    окна: context.windows ?? "",
  };
  return body.replace(/\{(имя|сумма|окна)\}/gu, (_, token: keyof typeof values) => values[token]).trim();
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
export function messageLink(client: MessageClient, templateKey: Reason, body = defaultTemplates[templateKey], context: Omit<TemplateContext, "name"> = {}) {
  return messageHref(client, renderTemplate(body, { ...context, name: client.name }));
}

export function isReason(value: string): value is Reason {
  return Object.hasOwn(labels, value);
}
