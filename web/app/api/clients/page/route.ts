import { readWindow, supportsWindow } from "../../../../lib/directory-sql";
import { inCabinet } from "../../../../lib/session";
import { can } from "../../../../lib/features";
import { businessClock } from "../../../../lib/practice";
import { clientSummaries, statusOrder } from "../../../../lib/clients";
import { directoryPage } from "../../../../lib/directory-page";
import { countMatches, readState } from "../../../../components/clients/directory";

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

// Поисковая строка может содержать телефон, поэтому не добавляем её в адрес API.
export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return reply(null,415);
  const input = await request.json().catch(() => null);
  if (!input || typeof input.key !== "string" || input.key.length > 8192 ||
    (input.offset !== undefined && (!Number.isSafeInteger(input.offset) || input.offset < 0 || input.offset > 10000000)) ||
    (input.lane !== undefined && !statusOrder.includes(input.lane))) return reply(null,400);
  const state = readState(Object.fromEntries(new URLSearchParams(input.key)));
  const data = await inCabinet(async sql => {
    const [clock, archive, views] = await Promise.all([businessClock(sql),can("growthTools",sql),can("clientViews",sql)]);
    if (!views && (state.view === "table" || state.view === "board")) return null;
    if (supportsWindow(state) && !input.preview && (input.revision === undefined || (typeof input.revision === "string" && input.revision.length === 32))) {
      return readWindow(sql, clock.day, archive, state, input.offset, input.revision, input.selecting === true);
    }
    const clients = await clientSummaries(sql,clock.day,null,archive);
    if (input.preview === true) return { count: countMatches(clients,state) };
    return directoryPage(clients, state, {
      selecting: input.selecting === true, offset: input.offset, lane: input.lane, previous: input.revision,
    });
  });
  return reply(data,data === null ? 404 : 200);
}
