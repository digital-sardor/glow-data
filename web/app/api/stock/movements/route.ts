import { can } from "../../../../lib/features";
import { inCabinet } from "../../../../lib/session";
import { stockMovements } from "../../../../lib/stock";

export async function GET() {
  const rows = await inCabinet(async sql => await can("stockMovements", sql) ? stockMovements(sql) : null);
  return Response.json(rows, { status: rows === null ? 404 : 200, headers: { "Cache-Control": "private, no-store" } });
}
