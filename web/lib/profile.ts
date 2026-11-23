import type { TransactionSql } from "postgres";

/* Профиль кабинета (D-026): имя специалиста и название кабинета. Читается и пишется только внутри своего кабинета —
   строка в glow.profiles закрыта той же политикой, что и остальные данные (cabinet_id = glow.current_cabinet()). */
export type Profile = { name: string; title: string | null };

export async function profileOf(sql: TransactionSql): Promise<Profile | null> {
  const [row] = await sql<{ owner_name: string; cabinet_title: string | null }[]>`
    select owner_name, cabinet_title from glow.profiles where cabinet_id = glow.current_cabinet()`;
  return row ? { name: row.owner_name, title: row.cabinet_title } : null;
}

/** Проверка полей: имя обязательно, название кабинета — по желанию. Ошибка — обычными словами. */
export function readProfile(data: FormData): Profile | string {
  const clean = (value: FormDataEntryValue | null) => typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  const name = clean(data.get("owner_name")), title = clean(data.get("cabinet_title"));
  if (!name) return "Напишите, как вас зовут.";
  if (name.length > 60) return "Имя — не длиннее 60 знаков.";
  if (title.length > 60) return "Название кабинета — не длиннее 60 знаков.";
  return { name, title: title || null };
}

export async function saveProfileRow(sql: TransactionSql, profile: Profile) {
  await sql`insert into glow.profiles (owner_name, cabinet_title) values (${profile.name}, ${profile.title})
    on conflict (cabinet_id) do update set owner_name = excluded.owner_name, cabinet_title = excluded.cabinet_title, updated_at = now()`;
}
