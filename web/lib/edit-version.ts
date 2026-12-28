import { createHash } from "node:crypto";
import type { ClientRecord } from "./clients";

// Pass only an opaque version to the browser. Re-read under the cabinet write lock.
export function editVersion(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
export function clientVersion(c: ClientRecord) {
  return editVersion([c.name,c.phone,c.source,c.contraindications,c.notes,c.birthday,c.channel,c.tags]);
}
