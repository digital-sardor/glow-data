import { inCabinet } from "../../../../../lib/session";
import { photoQuery, readPhoto, storeThumbnail, validPhotoQuery, type ThumbnailSource } from "../../../../../lib/photos";

const headers = { "Cache-Control": "private, no-store" };
const missing = () => Response.json({ error: "Не найдено" }, { status: 404, headers });

export async function GET(request: Request, context: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await context.params;
  if (!/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id)) return missing();
  const url = new URL(request.url);
  if (kind === "photos") {
    const thumbnail = url.searchParams.get("size") === "thumb";
    const unsigned = !url.search || (thumbnail && url.searchParams.size === 1);
    const lookup = () => inCabinet(async (sql, _account, session) => {
      const [row] = await sql<ThumbnailSource[]>`select object_key, thumbnail_key, content_type, byte_size,
        thumbnail_prepared_at is not null as prepared, thumbnail_failed_at is not null as failed
        from glow.photos where id = ${id} and uploaded_at is not null`;
      if (!row) return null;
      if (unsigned) return { location: url.pathname + "?" + photoQuery(id, session, thumbnail) };
      if (!validPhotoQuery(id, url.searchParams, session)) return null;
      return { row };
    });
    const started = performance.now();
    // Retry only the read, never a write or a denied access. Every attempt rechecks the session.
    const busy=(error:unknown)=>error instanceof Error && /EMAXCONN|too many clients|CONNECT_TIMEOUT/i.test(error.message);
    const photo=await lookup().catch(async error=>{
      if(!busy(error))throw error;
      await new Promise(resolve=>setTimeout(resolve,300+Math.random()*350));
      return lookup().catch(second=>{
        if(!busy(second))throw second;
        return undefined;
      });
    });
    if (photo===undefined) return Response.json({error:"Попробуйте позже"},{status:503,headers:{...headers,"Retry-After":"3"}});
    if (photo?.location) return new Response(null, { status: 307, headers: { ...headers, Location: photo.location } });
    const row = photo?.row;
    if (!row) return missing();
    const checked = performance.now();
    async function deliver(key: string) {
      const file = await readPhoto(key);
      if (!file) return missing();
      // Only successful authenticated requests. No object or session identifiers.
      file.headers.set("Server-Timing",
        `access;dur=${Math.round(checked-started)}, file;dur=${Math.round(performance.now()-checked)}`);
      return file;
    }
    if (!thumbnail) return deliver(row.object_key);

    if (row.failed) return missing();
    if (!row.prepared) {
      const result = await storeThumbnail(row);
      if (result.status === "missing") return missing();
      if (result.status === "invalid") {
        await inCabinet(sql => sql`update glow.photos set thumbnail_failed_at = now()
          where id = ${id} and uploaded_at is not null and thumbnail_prepared_at is null and thumbnail_failed_at is null`);
        return missing();
      }
      const recorded = await inCabinet(async sql => (await sql`update glow.photos
        set thumbnail_prepared_at = coalesce(thumbnail_prepared_at, now()), thumb_hash = coalesce(thumb_hash, ${result.hash})
        where id = ${id} and uploaded_at is not null and thumbnail_failed_at is null returning id`)[0]);
      if (!recorded) return missing();
    }
    return deliver(row.thumbnail_key);
  }

  const row = await inCabinet(async sql => {
    switch (kind) {
      case "clients": return (await sql`select id, name from glow.clients where id = ${id}`)[0];
      case "visits": return (await sql`select id, client_id, visited_on from glow.visits where id = ${id}`)[0];
      case "payments": return (await sql`select id, client_id, amount_sum from glow.payments where id = ${id}`)[0];
      default: return null;
    }
  });
  return row ? Response.json(row, { headers }) : missing();
}
