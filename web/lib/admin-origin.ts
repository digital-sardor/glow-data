export function isAdminFormOrigin(origin: string | null, host: string | null, fetchSite: string | null): boolean {
  if (!origin || !host || (fetchSite !== null && fetchSite !== "same-origin")) return false;
  try {
    const url = new URL(origin);
    return (url.protocol === "http:" || url.protocol === "https:") &&
      url.origin === origin && url.host === host.toLowerCase();
  } catch {
    return false;
  }
}
