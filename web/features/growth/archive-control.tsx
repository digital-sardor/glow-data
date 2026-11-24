import { can } from "../../lib/features";
import { inCabinet } from "../../lib/session";
import { ArchiveToggle } from "./archive-toggle";

export async function loadClientArchive({ clientId, nextVisit }: { clientId: string; nextVisit: string | null }) {
  const row = await inCabinet(async sql => {
    if (!await can("growthTools", sql)) return null;
    const [record] = await sql<{ archived: boolean }[]>`select archived_at is not null as archived from glow.clients where id = ${clientId}`;
    return record ?? null;
  });
  return row ? <ArchiveToggle clientId={clientId} archived={row.archived} nextVisit={nextVisit} /> : null;
}
