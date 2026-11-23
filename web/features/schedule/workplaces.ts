import type { TransactionSql } from "postgres";
import { can, features } from "../../lib/features";
import { cabinet } from "../../lib/practice";
import { weekday } from "./time";

export type Workplace = { id: string; slot: number; name: string; address: string };

export async function readWorkplaces(sql: TransactionSql) {
  const [places, days] = await Promise.all([
    sql<Workplace[]>`select id, slot, name, address from glow.schedule_workplaces order by slot`,
    sql<{ weekday: number; id: string }[]>`select weekday, workplace_id as id from glow.schedule_workplace_days order by weekday`,
  ]);
  return { places: [...places], days: [...days] };
}

export async function placeFor(date: string, sql?: TransactionSql) {
  if (!features.workplaces.ready) return null;
  const read = async (connection: TransactionSql) => {
    if (!await can("workplaces", connection)) return null;
    const [place] = await connection<Workplace[]>`
      select p.id, p.slot, p.name, p.address from glow.schedule_workplace_days d
      join glow.schedule_workplaces p on p.cabinet_id = d.cabinet_id and p.id = d.workplace_id
      where d.weekday = ${weekday(date)}`;
    return place ?? null;
  };
  if (sql) return read(sql);
  return (await cabinet(async connection => ({ place: await read(connection) }))).place;
}
