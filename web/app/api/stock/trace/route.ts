import { inCabinet } from "../../../../lib/session";
import { stockTrace } from "../../../../lib/stock";

export async function GET() {
  const rows = await inCabinet(sql => stockTrace(sql, false));
  return Response.json(rows, { status: rows === null ? 404 : 200, headers: { "Cache-Control": "private, no-store" } });
}
