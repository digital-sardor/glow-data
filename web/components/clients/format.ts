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

/** «950 тыс», «1,2 млн» — для строк списка; точная сумма — в карточке. */
export function compactSum(value: number) {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(abs / 1_000_000).toLocaleString("ru-RU", { maximumFractionDigits: 1 })} млн`;
  if (abs >= 1_000) return `${Math.round(abs / 1_000).toLocaleString("ru-RU")} тыс`;
  return `${abs.toLocaleString("ru-RU")} сум`;
}
export const fullSum = (value: number) => `${Math.round(value).toLocaleString("ru-RU")} сум`;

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

export const phoneDigits = (phone: string) => phone.replace(/\D/g, "");
export const telHref = (phone: string) => `tel:+${phoneDigits(phone)}`;
export const telegramHref = (phone: string) => `https://t.me/+${phoneDigits(phone)}`;
export const whatsappHref = (phone: string) => `https://wa.me/${phoneDigits(phone)}`;

/** Ритм клиента одной фразой: «обычно раз в 30 дней · последний визит 74 дня назад». */
export function rhythmText(interval: number | null, daysSince: number | null) {
  if (daysSince === null) return "Визитов ещё не было";
  const since = `последний визит ${agoText(daysSince)}`;
  return interval ? `Обычно раз в ${daysText(interval)} · ${since}` : `Один визит · ${since}`;
}
