import type { TransactionSql } from "postgres";
import { can } from "../../lib/features";
import { InputError } from "../../lib/practice";
import { starterSets, type Speciality } from "./catalog-values";

export async function insertSet(sql: TransactionSql, key: string) {
  if (!Object.hasOwn(starterSets, key)) throw new InputError("Выберите специализацию.");
  for (const name of starterSets[key as Speciality]) {
    await sql`insert into glow.services(name) values(${name}) on conflict(cabinet_id,name) do nothing`;
  }
}
export async function applyWelcomeSet(sql: TransactionSql, data: FormData) {
  const key = data.get("starterSpeciality");
  if (typeof key !== "string" || !Object.hasOwn(starterSets, key) || !(await can("services", sql))) return;
  await insertSet(sql, key);
}
