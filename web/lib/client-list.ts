import type { ClientSummary } from "./clients";

// Контракт списка. Пропускаем свободные заметки из полной карточки и поля,
// которые здесь не используются. Порядок общий для сервера и браузера.
const fields = [
  "id", "name", "phone", "source", "contraindications", "birthday", "tags", "channel", "detail",
  "visits", "first", "last", "revenue", "balance", "nextDay", "nextTime", "nextService", "lastService",
  "services", "planName", "planDone", "planTotal", "agreementNote", "agreementFrom", "agreementsOpen",
  "photoBefore", "photoAfter", "photoDay", "photoAngle", "pinned", "avatarPhoto", "avatarHash",
  "photoBeforeHash", "photoAfterHash", "status", "daysFirst", "interval", "daysSince", "birthdayIn", "avgCheck",
] as const satisfies readonly (keyof ClientSummary)[];

export type ListClient = Pick<ClientSummary, typeof fields[number]>;

export function packClients(rows: ListClient[]) {
  return rows.map(row => fields.map(field => row[field]));
}

export function unpackClients(rows: ReturnType<typeof packClients>): ListClient[] {
  return rows.map(row => {
    const client = {} as ListClient;
    for (let i = 0; i < fields.length; i++) Reflect.set(client, fields[i], row[i]);
    return client;
  });
}
