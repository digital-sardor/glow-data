// Ввод счёта — в центах, курс — до четырёх знаков. Округляем только итог всей партии.
export function convertInvoice(usd: string, exchange: string) {
  const clean = (value: string) =>
    value
      .trim()
      .replace(/[\s\u202f]/g, "")
      .replace(",", ".");
  const dollars = clean(usd);
  const rate = clean(exchange);
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(dollars) || !/^\d{1,8}(\.\d{1,4})?$/.test(rate)) return null;
  const [whole, fraction = ""] = dollars.split(".");
  const [sums, decimal = ""] = rate.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  const scaledRate = BigInt(sums + decimal.padEnd(4, "0"));
  const total = (BigInt(cents) * scaledRate + BigInt(500000)) / BigInt(1000000);
  if (total < 1 || total > 1000000000) return null;
  return { cents, rate, total: Number(total) };
}
