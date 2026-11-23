import type { TransactionSql } from "postgres";

export type Health = {
  contraindications: string;
  allergies: string | null;
  medications: string | null;
  conditions: string | null;
  reviewed: string | null;
  revision: string | null;
};

export async function readHealth(sql: TransactionSql, clientId: string) {
  const [row] = await sql<Health[]>`
    select c.contraindications, h.allergies, h.medications, h.conditions,
      h.reviewed_on::text as reviewed, h.revision
    from glow.clients c left join glow.medical_health h on h.client_id=c.id
    where c.id=${clientId}`;
  return row;
}
