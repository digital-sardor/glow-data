import { recordAdminError } from "./admin-session";
import { db } from "./db";

// Persist only a bounded category. URLs can contain photo ids or invite codes and errors may contain SQL parameters.
export async function recordPanelError(error: unknown, path: string) {
  const area = /^\/admin(?:\/|$)/.test(path) ? "admin" : /^\/(cabinet|api\/(?:records|clients|stock|schedule))(?:\/|$)/.test(path) ? "cabinet" : null;
  if (!area || typeof error !== "object" || error === null) return;
  const name = "name" in error ? error.name : undefined;
  const digest = "digest" in error && typeof error.digest === "string" ? error.digest : "";
  if (name === "AbortError" || /^NEXT_(REDIRECT|NOT_FOUND|HTTP_ERROR_FALLBACK)/.test(digest)) return;
  const code = name === "PostgresError" ? "database" : "$metadata" in error ? "storage" : "render";
  try {
    if (area === "admin") await recordAdminError(code);
    else await db()`select glow.panel_error('cabinet',${code})`;
  } catch {
    // Reporting must not mask the original error, including when the database itself is unavailable.
  }
}
