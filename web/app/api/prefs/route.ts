import { savePref } from "../../cabinet/prefs-actions";

/* Тихое запоминание настройки кабинета (период, подсказки, «Финансы открыты») — D-043.
   Не server action: переход на другую страницу не обрывает запись и не роняет страницу (WebKit, «Load failed»).
   Кабинет — только из сессии; запрос с чужого сайта отклоняется. */
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== request.headers.get("host")) return new Response(null, { status: 403 });
  const body = await request.json().catch(() => null) as { key?: unknown; value?: unknown } | null;
  if (!body || typeof body.key !== "string" || typeof body.value !== "string") return new Response(null, { status: 400 });
  const done = await savePref(body.key, body.value);
  return new Response(null, { status: done ? 204 : 400 });
}
