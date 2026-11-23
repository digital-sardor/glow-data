/** Десятичные единицы из формы → целое без округления лишних знаков. */
export function toMilli(value: string | number): number {
  const digits = String(value).trim().replace(",", ".");
  if (!/^(?:(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:\.\d{0,3})?|\.\d{1,3})$/.test(digits)) {
    throw new RangeError("Введите количество с точностью до 0,001.");
  }
  const [whole, fraction = ""] = digits.replace(/[ \u00a0\u202f]/g, "").split(".");
  const result = Number(whole) * 1000 + Number(fraction.padEnd(3, "0"));
  if (!Number.isSafeInteger(result) || result > 2147483647) throw new RangeError("Слишком большое количество.");
  return result;
}

/** Пока пользователь набирает число, незаконченный ввод не участвует в расчётах. */
export function draftMilli(value: string) {
  try { return toMilli(value); } catch { return null; }
}

/* Единица после числа — в нужном падеже («3 флакона», «7 ампул»). Незнакомая единица (мл, ед.) — как записана. */
const unitForms: Record<string, [string, string, string]> = {
  "флакон": ["флакон", "флакона", "флаконов"], "ампула": ["ампула", "ампулы", "ампул"], "шприц": ["шприц", "шприца", "шприцев"],
  "упаковка": ["упаковка", "упаковки", "упаковок"], "баночка": ["баночка", "баночки", "баночек"], "туба": ["туба", "тубы", "туб"],
  "штука": ["штука", "штуки", "штук"], "картридж": ["картридж", "картриджа", "картриджей"], "саше": ["саше", "саше", "саше"],
};
export const unitOf = (count: number, unit: string) => {
  const key = unit.trim().toLowerCase();
  if (!Object.hasOwn(unitForms, key)) return unit;
  const forms = unitForms[key];
  const n = Math.abs(count);
  if (!Number.isInteger(n)) return forms[1];
  if (n % 100 >= 11 && n % 100 <= 14) return forms[2];
  if (n % 10 === 1) return forms[0];
  return n % 10 >= 2 && n % 10 <= 4 ? forms[1] : forms[2];
};

export function formatQty(milli: number | string, unit?: string) {
  const qty = Number(milli) / 1000;
  const value = qty.toLocaleString("ru-RU", { maximumFractionDigits: 3 }).replace("-", "−");
  return unit ? value + " " + unitOf(qty, unit) : value;
}
