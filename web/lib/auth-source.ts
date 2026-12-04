import "server-only";
import { isIP } from "node:net";
import { headers } from "next/headers";

export async function authSource() {
  // Vercel replaces this header with the client address. Use the first address
  // and canonicalize it before storing a rate-limit bucket.
  const first = (await headers()).get("x-forwarded-for")?.split(",", 1)[0]?.trim() ?? "";
  const version = isIP(first);
  if (version === 6) return new URL("http://[" + first + "]").hostname.slice(1, -1);
  return version === 4 ? first : "unknown";
}
