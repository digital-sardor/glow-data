import Link from "next/link";

export const dynamic = "force-dynamic";

async function readDemoMessage(): Promise<string> {
  const base = process.env.DATABASE_API_URL;
  if (!base) throw new Error("Database API is not configured");

  const url = new URL("demo_status", base.endsWith("/") ? base : base + "/");
  url.search = new URLSearchParams({ id: "eq.1", select: "message" }).toString();
  const key = process.env.DATABASE_API_KEY;
  const response = await fetch(url, {
    headers: { Accept: "application/vnd.pgrst.object+json", ...(key && { apikey: key }) },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Demo row unavailable");
  const row = await response.json();
  if (typeof row?.message !== "string" || !row.message.trim()) throw new Error("Empty demo row");
  return row.message;
}

export default async function Home() {
  // Строка из базы не показывается (служебная, находка U), но запрос остаётся: страница не откроется без связи с базой.
  await readDemoMessage();
  return <main className="auth"><div className="auth-card">
    <div className="auth-brand"><span className="brand-mark" aria-hidden="true">GD</span>Glow Data</div>
    <h1>Glow Data</h1>
    <p className="muted">Кабинет косметолога: клиенты, фото до и после, закрытие приёма, препараты и деньги.</p>
    <Link className="btn btn-primary btn-lg btn-block" href="/cabinet">Открыть кабинет</Link>
    <Link className="btn btn-block" href="/register">Создать кабинет</Link>
  </div></main>;
}
