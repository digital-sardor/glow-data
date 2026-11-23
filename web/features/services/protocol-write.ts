import type { TransactionSql } from "postgres";
import { field, InputError } from "../../lib/practice";
import type { Template } from "./template-types";

export async function recordProtocol(sql: TransactionSql, visitId: string, data: FormData) {
  const [t] = await sql<
    (Pick<Template, "fields" | "revision"> & { client_id: string })[]
  >`select t.fields,t.revision,c.client_id
    from glow.charges c join glow.service_templates t on t.service_id=c.service_id where c.visit_id=${visitId}`;
  const revision = field(data, "protocolRevision", 36);
  if (revision && revision !== t?.revision)
    throw new InputError("Поля протокола изменились. Обновите страницу и проверьте ответы.");
  if (!t?.fields.length) return;
  const answers = t.fields.flatMap((f, i) => {
    const value = field(data, "protocol" + i, 500);
    if (f.required && !value) throw new InputError("Заполните поле протокола «" + f.label + "».");
    if (!value) return [];
    if (f.kind === "number" && !/^-?\d+(?:[.,]\d+)?$/.test(value))
      throw new InputError("В поле «" + f.label + "» нужно число.");
    if (f.kind === "choice" && value !== "Да" && value !== "Нет")
      throw new InputError("Выберите ответ в поле «" + f.label + "».");
    return [{ label: f.label, kind: f.kind, value }];
  });
  if (answers.length)
    await sql`insert into glow.service_protocol_results(client_id,visit_id,answers) values(${t.client_id},${visitId},${sql.json(answers)})`;
}
