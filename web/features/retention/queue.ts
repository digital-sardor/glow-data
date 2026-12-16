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


export function contactCount(rows: AmountRow[]) {
  return new Set(rows.map(row => row.clientId)).size;
}

// Порядок поводов задан в messages. Внутри группы сохраняем порядок из базы.
export function contactGroups<K extends string, T extends { clientId: string; kind: K; name: string; serviceName: string | null }>(
  rows: T[], reasons: readonly K[], filter: K | "all", search: string,
) {
  const normalize = (value: string) => value.toLowerCase().replaceAll("ё", "е").trim();
  const needle = normalize(search);
  const matches = needle ? new Set(rows.filter(row =>
    normalize(row.name + " " + (row.serviceName ?? "")).includes(needle)).map(row => row.clientId)) : null;
  const clients = new Map<string, T[]>();
  const groups = reasons.map(kind => {
    const unique = new Map<string, T>();
    for (const row of rows) if (row.kind === kind && (!matches || matches.has(row.clientId)) && !unique.has(row.clientId)) {
      unique.set(row.clientId, row);
      const list = clients.get(row.clientId) ?? [];
      list.push(row);
      clients.set(row.clientId, list);
    }
    return { kind, rows: [...unique.values()] };
  });
  const visible = groups.filter(group => filter === "all" || group.kind === filter).map(group => ({
    ...group, rows: group.rows.filter(row => filter !== "all" || clients.get(row.clientId)?.[0] === row),
  })).filter(group => group.rows.length);
  return { groups, visible, clients };
}
