type Amount = { name: string; amount: string };
type Row = { label: string; now: number; before: number | null };

/** Объединение двух периодов. Округляем после сложения, распределяем остаток
 * между строками, чтобы сумма пересчитанных значений совпадала с итогом. */
export function serviceComparison(current: Amount[], prior: Amount[] | null, ratio = 1): Row[] {
  const rows = new Map<string, Row>();
  for (const { name, amount } of current) {
    rows.set(name, { label: name, now: Number(amount), before: prior ? 0 : null });
  }
  for (const { name, amount } of prior ?? []) {
    if (!Number(amount)) continue;
    const row = rows.get(name) ?? { label: name, now: 0, before: 0 };
    row.before = Number(amount);
    rows.set(name, row);
  }
  const sorted = [...rows.values()].sort((a, b) =>
    Math.max(Math.abs(b.now), Math.abs((b.before ?? 0) * ratio)) -
    Math.max(Math.abs(a.now), Math.abs((a.before ?? 0) * ratio)) || a.label.localeCompare(b.label, "ru"));
  // Взаимозачёт плюса и минуса скрывал бы корректировки внутри «Остальных».
  if (sorted.length > 6 && sorted.every(row => row.now >= 0 && (row.before ?? 0) >= 0)) {
    const tail = sorted.splice(5);
    sorted.push({ label: `Остальные · ${tail.length}`, now: tail.reduce((sum, row) => sum + row.now, 0),
      before: prior ? tail.reduce((sum, row) => sum + (row.before ?? 0), 0) : null });
  }
  if (ratio !== 1 && prior) {
    let previous = 0;
    for (const row of sorted) {
      const next = previous + (row.before ?? 0);
      row.before = Math.round(next * ratio) - Math.round(previous * ratio);
      previous = next;
    }
  }
  return sorted;
}

/** Доли с целыми подписями. Остаток получают наибольшие дробные части. */
export function shareLabels(values: number[]) {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (!total) return values.map(() => 0);
  const raw = values.map(value => value * 100 / total);
  const labels = raw.map(Math.floor);
  const left = 100 - labels.reduce((sum, value) => sum + value, 0);
  const order = raw.map((value, i) => ({ i, fraction: value - labels[i] })).sort((a, b) => b.fraction - a.fraction);
  for (const { i } of order.slice(0, left)) labels[i]++;
  return labels;
}

/** Возврат уменьшает кассу. Отмена возврата увеличивает её, отмена
 * поступления уменьшает. Сворачивание по способу оплаты уже сделано в SQL. */
export function paymentColumns(parts: Record<string, number>, refunds: number, visible: string[]) {
  const values = visible.map(key => parts[key] ?? 0);
  const incoming = values.reduce((sum, n) => sum + Math.max(0, n), 0);
  const reversed = values.reduce((sum, n) => sum + Math.max(0, -n), 0);
  const up = incoming + Math.max(-refunds, 0);
  const down = reversed + Math.max(refunds, 0);
  return { up, down, net: up - down };
}
