import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const lifetime = 60;
function signature(id: string, expiry: string, session: string, thumbnail: boolean) {
  return createHmac("sha256", session).update(`photo:${id}:${expiry}${thumbnail ? ":thumb" : ""}`).digest("hex");
}

export function photoQuery(id: string, session: string, thumbnail = false) {
  const expiry = String(Math.floor(Date.now() / 1000) + lifetime);
  return new URLSearchParams({ expires: expiry, signature: signature(id, expiry, session, thumbnail), ...(thumbnail ? { size: "thumb" } : {}) });
}

export function validPhotoQuery(id: string, query: URLSearchParams, session: string) {
  const expiry = query.get("expires") ?? "";
  const supplied = query.get("signature") ?? "";
  if (!/^\d{10}$/.test(expiry) || Number(expiry) <= Date.now() / 1000 ||
      !/^[a-f0-9]{64}$/.test(supplied)) return false;
  return timingSafeEqual(Buffer.from(supplied, "hex"), Buffer.from(signature(id, expiry, session, query.get("size") === "thumb"), "hex"));
}
