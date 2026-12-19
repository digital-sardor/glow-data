import "server-only";
import { inCabinet } from "./session";
import { photoQuery } from "./photo-links";

// Only called inside a verified page transaction, with IDs from its own reads.
// This skips a redirect, never the session or row check in /api/records/photos.
export async function initialPhotos(ids: (string | null | undefined)[], thumbnail: boolean) {
  const unique = [...new Set(ids.filter((id):id is string=>!!id))].slice(0,thumbnail?48:3);
  if (!unique.length) return {};
  return await inCabinet(async (_sql,_account,token) => Object.fromEntries(
    unique.map(id=>[id,photoQuery(id,token,thumbnail).toString()])
  )) ?? {};
}
