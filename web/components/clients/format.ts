import { compactMoney } from "../../lib/money-format";
import { fullNumber } from "../../lib/money-format";

/* Формулировки блока «Клиенты»: числа, дни, связь. Всё на русском, «клиент» — без рода. */

export function plural(count: number, one: string, few: string, many: string) {
  const n = Math.abs(count) % 100, d = n % 10;
  if (n > 10 && n < 20) return many;
  if (d === 1) return one;
  if (d >= 2 && d <= 4) return few;
  return many;
}
export const visitsText = (n: number) => `${n} ${plural(n, "визит", "визита", "визитов")}`;
export const daysText = (n: number) => `${n} ${plural(n, "день", "дня", "дней")}`;
export const clientsText = (n: number) => `${n} ${plural(n, "клиент", "клиента", "клиентов")}`;

/** «950 тыс», «1,2 млн», «2,350 млн» — для строк списка; точная сумма — в карточке. Правило D-037. */
export const compactSum = (value: number) => compactMoney(value);
/** Средние (чек и т. п.) — сначала до тысяч, чтобы не было «882,039 тыс». */
export const compactAvg = (value: number) => compactMoney(Math.abs(value) < 1000 ? value : Math.sign(value) * Math.round(Math.abs(value) / 1_000) * 1_000);
export const fullSum = (value: number) => `${fullNumber(value)} сум`;

/** «сегодня», «вчера», «12 дней назад», «3 мес. назад». */
export function agoText(days: number | null) {
  if (days === null) return "визитов не было";
  if (days <= 0) return "сегодня";
  if (days === 1) return "вчера";
  if (days < 60) return `${daysText(days)} назад`;
  const months = Math.round(days / 30.4);
  if (months < 12) return `${months} мес. назад`;
  const years = Math.floor(days / 365);
  return `больше ${years === 1 ? "года" : `${years} ${plural(years, "года", "лет", "лет")}`} назад`;
}

/** «через 3 дня», «завтра», «сегодня». */
export function inText(days: number) {
  if (days <= 0) return "сегодня";
  if (days === 1) return "завтра";
  return `через ${daysText(days)}`;
}

/** Цифры номера для ссылок «Позвонить», Telegram, WhatsApp. Узбекский номер без кода страны (9 цифр: «90 123 45 67»)
    получает 998 — иначе ссылка звонит в другую страну (критик-косметолог, круг 2). */
export const phoneDigits = (phone: string) => {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 9 && !phone.trim().startsWith("+") ? `998${digits}` : digits;
};
export const telHref = (phone: string) => `tel:+${phoneDigits(phone)}`;
export const telegramHref = (phone: string) => `https://t.me/+${phoneDigits(phone)}`;
export const whatsappHref = (phone: string) => `https://wa.me/${phoneDigits(phone)}`;

/** Ритм клиента одной фразой: «обычно раз в 30 дней · последний визит 74 дня назад». */
export function rhythmText(interval: number | null, daysSince: number | null) {
  if (daysSince === null) return "Визитов ещё не было";
  const since = `последний визит ${agoText(daysSince)}`;
  // Ритм — когда визиты были в разные дни; иначе только давность (два визита в один день — не «один визит»).
  return interval ? `Обычно раз в ${daysText(interval)} · ${since}` : since.charAt(0).toUpperCase() + since.slice(1);
}
