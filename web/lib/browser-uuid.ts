export function browserUuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  // Random values are also available when the local cabinet is open over LAN HTTP.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("")
    .replace(/^(........)(....)(....)(....)/, "$1-$2-$3-$4-");
}
