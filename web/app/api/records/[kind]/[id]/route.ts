import { inCabinet } from "../../../../../lib/session";
import { photoQuery, readPhoto, storeThumbnail, validPhotoQuery } from "../../../../../lib/photos";

const headers = { "Cache-Control": "private, no-store" };
const missing = () => Response.json({ error: "Не найдено" }, { status: 404, headers });

export async function GET(request: Request, context: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await context.params;
  if (!/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id)) return missing();
  const url = new URL(request.url);
  if (kind === "photos") {
    const thumbnail = url.searchParams.get("size") === "thumb";
    const unsigned = !url.search || (thumbnail && url.searchParams.size === 1);
    const photo = await inCabinet(async (sql, _account, session) => {
      const [row] = await sql`select object_key from glow.photos where id = ${id} and uploaded_at is not null`;
      if (!row) return null;
      if (unsigned) return { location: url.pathname + "?" + photoQuery(id, session, thumbnail) };
      if (!validPhotoQuery(id, url.searchParams, session)) return null;
      if (!thumbnail) return { key: String(row.object_key) };
      const [preview] = await sql<{ object_key: string; thumbnail_key: string; content_type: string; byte_size: number; prepared: boolean }[]>`
        select object_key, thumbnail_key, content_type, byte_size, thumbnail_prepared_at is not null as prepared
        from glow.photos where id = ${id} and uploaded_at is not null`;
      if (!preview) return null;
      if (preview.prepared) return { key: preview.thumbnail_key };

      // A photo uploaded before thumbnail support is upgraded on its first authorized preview.
      const [legacy] = await sql<typeof preview[]>`
        select object_key, thumbnail_key, content_type, byte_size, thumbnail_prepared_at is not null as prepared
        from glow.photos where id = ${id} and uploaded_at is not null for update`;
      if (!legacy) return null;
      if (!legacy.prepared) {
        const hash = await storeThumbnail(legacy.object_key, legacy.thumbnail_key, legacy.content_type, legacy.byte_size);
        if (!hash) return null;
        await sql`update glow.photos set thumbnail_prepared_at=now(), thumb_hash=${hash} where id=${id}`;
      }
      return { key: legacy.thumbnail_key };
    });
    if (photo?.location) return new Response(null, { status: 307, headers: { ...headers, Location: photo.location } });
    if (photo?.key) return await readPhoto(photo.key) ?? missing();
    return missing();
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
