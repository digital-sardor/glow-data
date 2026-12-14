import { inCabinet } from "../../../lib/session";
import { isAdminFormOrigin } from "../../../lib/admin-origin";
import { operations } from "../../../lib/runtime-events";

const respond = (status:number) => new Response(null,{status,headers:{"Cache-Control":"no-store"}});

export async function POST(request: Request) {
  const h = request.headers;
  if (!isAdminFormOrigin(h.get("origin"),h.get("host"),h.get("sec-fetch-site"))) return respond(403);
  if (h.get("content-type")?.split(";")[0] !== "application/json") return respond(415);
  if (Number(h.get("content-length") || 0)>2048) return respond(413);
  if (!request.body) return respond(400);
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let body = "", size = 0;
  try {
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size>2048) { await reader.cancel(); return respond(413); }
      body += decoder.decode(value,{stream:true});
    }
    body += decoder.decode();
  } catch { return respond(400); }
  let rows;
  try { rows=JSON.parse(body); } catch { return respond(400); }
  if (!Array.isArray(rows) || !rows.length || rows.length>20 || !rows.every(row =>
    row && Object.keys(row).length===2 && typeof row.op==="string" && Object.hasOwn(operations,row.op) &&
    Number.isInteger(row.ms) && (row.op==="script" || row.op==="offline" ? row.ms===0 :
      row.ms===-1 || (row.ms>=25 && row.ms<=5000 && row.ms%25===0)))) return respond(400);
  const ok = await inCabinet(async sql => {
    await sql`select glow.record_runtime(${sql.json(rows)})`;
    return true;
  });
  return respond(ok ? 204 : 401);
}
