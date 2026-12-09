import "server-only";
import { headers } from "next/headers";
import { clientNetwork } from "./client-network";

export async function authSource() {
  // Vercel replaces this header with the client address.
  const first = (await headers()).get("x-forwarded-for")?.split(",", 1)[0]?.trim() ?? "";
  return clientNetwork(first);
}
