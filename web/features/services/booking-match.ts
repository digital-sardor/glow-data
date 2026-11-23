export type BookingService = { id: string; name: string; minutes: number | null; priced: boolean };

export function matchBookingService(services: readonly BookingService[], text: string) {
  const name = text.trim().toLowerCase();
  if (!name) return null;
  const matches = services.filter(item => item.name.toLowerCase().startsWith(name));
  // Свободные названия хранятся в той же таблице. Они не участвуют в подборе услуги по началу слова.
  const priced = matches.filter(item => item.priced);
  const pricedExact = priced.filter(item => item.name.toLowerCase() === name);
  if (!pricedExact.length && priced.length === 1) return priced[0];
  const candidates = pricedExact.length ? pricedExact : matches.filter(item => item.name.toLowerCase() === name);
  const literal = candidates.find(item => item.name === text.trim());
  if (literal) return literal;
  return candidates.length === 1 ? candidates[0] : null;
}
