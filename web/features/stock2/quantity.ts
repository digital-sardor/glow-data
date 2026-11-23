/** Десятичные единицы из формы → целое без округления лишних знаков. */
export function toMilli(value: string | number): number {
  const digits = String(value).trim().replace(",", ".");
  if (!/^(?:\d+(?:\.\d{0,3})?|\.\d{1,3})$/.test(digits)) throw new RangeError("Введите количество с точностью до 0,001.");
  const [whole, fraction = ""] = digits.split(".");
  const result = Number(whole) * 1000 + Number(fraction.padEnd(3, "0"));
  if (!Number.isSafeInteger(result) || result > 2147483647) throw new RangeError("Слишком большое количество.");
  return result;
}

export function formatQty(milli: number | string, unit?: string) {
  const qty = Number(milli) / 1000;
  const value = qty.toLocaleString("ru-RU", { maximumFractionDigits: 3 }).replace("-", "−");
  return unit ? value + " " + unit : value;
}
