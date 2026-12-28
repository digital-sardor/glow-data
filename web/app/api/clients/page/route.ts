import { firstDirectory } from "../../../../lib/directory-inputs.mjs";
import { readWindow, supportsWindow } from "../../../../lib/directory-sql";
import { cachedDirectory, directoryKeyForRequest, rememberDirectory } from "../../../../lib/directory-cache.mjs";
import { digest, directoryTickets, inCabinet } from "../../../../lib/session";
import { accessFor } from "../../../../lib/features";
import type { CabinetPolicy } from "../../../../lib/admin-cabinet";
import { clientSummaries, statusOrder } from "../../../../lib/clients";
import { directoryPage } from "../../../../lib/directory-page";
import { countMatches, readState, filterCount } from "../../../../components/clients/directory";

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

// Поисковая строка может содержать телефон, поэтому не добавляем её в адрес API.
export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return reply(null,415);
  const body = await request.text().catch(() => "");
  const key = directoryKeyForRequest(request.headers.get("cookie"),body);
  const cached = await cachedDirectory(key);
  if (cached) return pageResponse(cached);
  let input;
  try { input = JSON.parse(body); } catch { return reply(null,400); }
  if (!input || typeof input.key !== "string" || input.key.length > 8192 ||
    (input.offset !== undefined && (!Number.isSafeInteger(input.offset) || input.offset < 0 || input.offset > 10000000)) ||
    (input.lane !== undefined && !statusOrder.includes(input.lane))) return reply(null,400);
  // Include requests that don't arrive in a single HTTP packet, and
  // deployments using only Next's handler. Never short-circuit validation.
  if (key) {
    const indexed = await firstDirectory(key,body);
    if (indexed) return pageResponse(indexed);
  }
  const state = readState(Object.fromEntries(new URLSearchParams(input.key)));
  let ticket: string | null = null;
  const cacheable = key && !input.preview && !input.selecting && !input.offset && !input.revision && supportsWindow(state);
  const data = await inCabinet(async (sql, _account, token) => {
    // One trip through the transaction pooler. Both decisions are made
    // from the same current policy after inCabinet has set the scope.
    const [clock] = await sql<{ day:string; policy:CabinetPolicy; ticket:string|null }[]>`
      select glow.business_date()::text as day, glow.panel_policy() as policy,
        ${cacheable && key && key.fingerprint === digest(token) ? sql`glow.directory_ticket(${key.fingerprint})` : sql`null::text`} as ticket`;
    ticket = clock.ticket;
    const { tier, flags } = clock.policy;
    const archive = accessFor("growthTools",tier,flags) === "open";
    const views = accessFor("clientViews",tier,flags) === "open";
    if (!views && (state.view === "table" || state.view === "board")) return null;
    if (supportsWindow(state) && !input.preview && (input.revision === undefined || (typeof input.revision === "string" && input.revision.length === 32))) {
      return readWindow(sql, clock.day, archive, state, input.offset, input.revision, input.selecting === true);
    }
    if(input.preview===true && state.seg==="all" && !state.q.trim() &&
      state.f.source.length && filterCount(state.f)===state.f.source.length){
      const [row]=await sql<{count:number}[]>`select count(*)::int as count from glow.clients
        where (not ${archive} or archived_at is null)
        and coalesce(nullif(source,''),'Не указан')=any(${state.f.source}::text[])`;
      return {count:row.count};
    }
    const clients = await clientSummaries(sql,clock.day,null,archive);
    if (input.preview === true) return { count: countMatches(clients,state) };
    return directoryPage(clients, state, {
      selecting: input.selecting === true, offset: input.offset, lane: input.lane, previous: input.revision,
    });
  });
  if (data === null) return reply(null,404);
  const encoded = JSON.stringify(data);
  if (cacheable) rememberDirectory(key, ticket, encoded, directoryTickets);
  return pageResponse(encoded);
}

function pageResponse(body: string) {
  return new Response(body, {headers: {"Content-Type":"application/json","Cache-Control":"private, no-store"}});
}
