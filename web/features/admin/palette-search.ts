"use server";

import { readAdmin } from "./data";
import { cabinetName, cabinetUrl, type Cabinet, type Sales } from "./model";

export type PaletteHit = { id: string; label: string; hint: string; href: string; group: "Кабинеты" | "Лиды" };

/** Живые результаты палитры ⌘K (A-087, персона P2): первые пять кабинетов и лидов. Сессия владельца проверяется в readAdmin. */
export async function paletteSearch(raw: string): Promise<PaletteHit[]> {
  const query = String(raw ?? "").trim().slice(0, 120).toLocaleLowerCase("ru");
  if (query.length < 2) return [];
  const [cabinets, sales] = await Promise.all([readAdmin<Cabinet[]>("cabinets"), readAdmin<Sales>("sales")]);
  const match = (...values: (string | null | undefined)[]) => values.some(value => value && value.toLocaleLowerCase("ru").includes(query));
  return [
    ...cabinets.filter(c => match(c.cabinet_title, c.owner_name, c.email, c.contact)).slice(0, 5)
      .map(c => ({ id: "c-" + c.cabinet_id, label: cabinetName(c), hint: c.owner_name || c.email || "", href: cabinetUrl(c.cabinet_id), group: "Кабинеты" as const })),
    ...sales.leads.filter(l => match(l.name, l.contact, l.source)).slice(0, 5)
      .map(l => ({ id: "l-" + l.id, label: l.name, hint: l.source || l.contact || "", href: "/admin/sales/leads/" + l.id, group: "Лиды" as const })),
  ];
}
