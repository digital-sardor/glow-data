import { addDays, day, tashkentDay, type Cabinet } from "./model";

export const templates = {
  welcome: "Приветствие",
  day3: "Третий день",
  day7: "Седьмой день",
  trial: "Конец пробного срока",
  payment: "Напоминание об оплате",
  silent: "Давно не заходили",
} as const;
export type TemplateKey = keyof typeof templates;

export function cabinetHealth(cabinet: Cabinet, date: string) {
  const reasons: { text: string; tone: "good" | "warn" | "bad" }[] = [];
  const silent = !cabinet.last_active || cabinet.last_active < addDays(date, -6);
  const trialEnding = cabinet.status === "trial" && cabinet.trial_until != null &&
    cabinet.trial_until >= date && cabinet.trial_until <= addDays(date, 6);
  if (silent) reasons.push({ text: cabinet.last_active ? "Последняя активность " + day(cabinet.last_active) :
    "Первый вход или действие ещё не зафиксированы", tone: "warn" });
  if (!cabinet.clients) reasons.push({ text: "Клиенток ещё не добавляли", tone: "warn" });
  if (!cabinet.visits_30d) reasons.push({ text: "За 30 дней ни одного закрытого приёма", tone: "warn" });
  if (trialEnding) reasons.push({ text: "Пробный заканчивается " + day(cabinet.trial_until), tone: "warn" });
  if (cabinet.status === "overdue") reasons.push({ text: "Подписка просрочена", tone: "bad" });
  if (cabinet.blocked) reasons.unshift({ text: "Вход заблокирован", tone: "bad" });
  const level = cabinet.blocked || cabinet.health === "silent" || (silent && !cabinet.visits_30d && !!cabinet.clients)
    ? "risk" : reasons.length ? "watch" : "good";
  const registered = cabinet.registered_at ? tashkentDay(cabinet.registered_at) : null;
  const template: TemplateKey = cabinet.status === "overdue" ? "payment" : trialEnding ? "trial" :
    registered && registered >= addDays(date, -2) ? "welcome" : silent && cabinet.last_active ? "silent" :
    registered && registered >= addDays(date, -6) ? "day3" : "day7";
  return { reasons, level, template } as const;
}

export function contactLinks(contact: string, text: string) {
  const number = contact.replace(/[()\s-]/g, "");
  const phone = /^\+?\d{8,15}$/.test(number) ? number.replace(/^\+/, "") : null;
  const user = /^(?:@|https:\/\/t\.me\/)([a-zA-Z][\w]{3,31})\/?$/.exec(contact)?.[1];
  const encoded = encodeURIComponent(text);
  return {
    telegram: user || phone ? "https://t.me/" + (user || "+" + phone) + "?text=" + encoded : null,
    whatsapp: phone ? "https://wa.me/" + phone + "?text=" + encoded : null,
  };
}
