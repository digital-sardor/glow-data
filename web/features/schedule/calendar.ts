import { createHash } from "node:crypto";
import { accessFor } from "../../lib/features";
import type { Tier } from "../tier/data";
import { db } from "../../lib/db";

type Event = { id: string; start: string; end: string; stamp: string; revision: number };
type Feed = { tier: Tier; rule: { enabled?: boolean; tier?: Tier } | null; events: Event[] };

export const calendarDigest = (token: string) => createHash("sha256").update(token).digest("hex");

const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

function missing() {
  return new Response(null, { status: 404, headers });
}

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{64}\.ics$/.test(token)) return missing();
  const digest = calendarDigest(token.slice(0, -4));
  const [row] = await db()<{ feed: Feed | null }[]>`select glow.schedule_calendar_events(${digest}) as feed`;
  if (!row.feed || accessFor("calendar", row.feed.tier, { calendar: row.feed.rule ?? undefined }) !== "open") return missing();

  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Glow Data//Schedule//RU", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Glow Data",
    ...row.feed.events.flatMap(event => [
      "BEGIN:VEVENT", `UID:${calendarDigest(digest + event.id).slice(0, 32)}@glow-data`,
      `DTSTAMP:${event.stamp}`, `DTSTART:${event.start}`, `DTEND:${event.end}`, `SEQUENCE:${event.revision}`,
      "SUMMARY:Приём", "CLASS:PRIVATE", "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return new Response(lines.join("\r\n") + "\r\n", {
    headers: { ...headers, "Content-Type": "text/calendar; charset=utf-8" },
  });
}
