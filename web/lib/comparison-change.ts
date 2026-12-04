export function comparisonChange(now: number | null, before: number | null) {
  if (now === null || before === null || before === 0 || Math.abs(before) < Math.abs(now) * 0.05) return null;
  const percent = Math.round((now - before) / Math.abs(before) * 100);
  const multiple = before > 0 && now > 2 * before ? now / before : null;
  const times = multiple === null ? 0 : Math.round(multiple * 10) / 10;
  const needsGenitive = !Number.isInteger(times) || (times % 10 >= 2 && times % 10 <= 4 && !(times % 100 >= 12 && times % 100 <= 14));
  const text = multiple === null
    ? `${percent > 0 ? "+" : percent < 0 ? "−" : ""}${Math.abs(percent)} %`
    : `в ${times.toLocaleString("ru-RU")} ${needsGenitive ? "раза" : "раз"}`;
  return { percent, text, multiple };
}
