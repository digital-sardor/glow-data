export function quickLink(date: string, time: string, minutes?: number, client?: string) {
  const query = new URLSearchParams({ day: date, time });
  if (minutes) query.set("minutes", String(minutes));
  if (client) query.set("client", client);
  return "/cabinet?" + query.toString() + "#quick-appointment";
}
