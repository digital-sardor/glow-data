import { db } from "../../../lib/db";
import { storageHealth } from "../../../lib/admin-health";

// Публичный контракт — один бит. Повторные проверки на одном процессе делят один запрос.
export const dynamic = "force-dynamic";
let current: { until: number; ok: Promise<boolean> } | undefined;

async function probe() {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const result=await Promise.race([
      Promise.all([
        db()`select to_regprocedure('glow.client_record_batch(uuid[],boolean)') is not null
          and to_regprocedure('glow.record_runtime(jsonb)') is not null as ready`,
        storageHealth(),
      ]),
      new Promise<null>(resolve=>{timeout=setTimeout(()=>resolve(null),4000)}),
    ]);
    return result?.[0][0]?.ready===true && result[1]==="ready";
  } catch {
    return false;
  } finally { clearTimeout(timeout); }
}

export async function GET(){
  const now=Date.now();
  if (!current || current.until <= now) {
    // Single in-flight check even when a dependency takes the full timeout.
    const entry = {until: Infinity, ok: probe()};
    current = entry;
    void entry.ok.then(ok => { entry.until = Date.now() + (ok ? 5000 : 2000); });
  }
  const entry=current;
  const ok=await entry.ok;
  return Response.json({ok},{status:ok?200:503,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex"}});
}
