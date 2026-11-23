export type AmountRow = { clientId: string; kind: string; amount: number | null };

export function summarizeQueue(rows: AmountRow[]) {
  const clients = new Set<string>();
  const priced = new Set<string>();
  let total = 0;
  let debt = 0;
  for (const row of rows) {
    if (row.kind === "debt") {
      debt += row.amount ?? 0;
      continue;
    }
    clients.add(row.clientId);
    if (row.amount !== null && !priced.has(row.clientId)) {
      priced.add(row.clientId);
      total += row.amount;
    }
  }
  return { count: clients.size, priced: priced.size, total, debt };
}
