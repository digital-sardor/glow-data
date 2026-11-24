// Нагрузочная выборка живёт только в случайном временном кабинете.
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { authenticate, browserForTest, mobileContext, query } from "../tests/local.mjs";
import { withTestCabinet } from "../tests/helpers/n2-cabinet.mjs";

const clientCount = 2_000;
const visitsPerClient = 12;
const visitCount = clientCount * visitsPerClient;

export async function seedBenchmarkCabinet(inCabinet) {
  return inCabinet(async sql => {
    // Свежие массовые вставки ещё не попали в статистику. Этот режим нужен только при заполнении.
    await sql`set local enable_nestloop = off`;
    const [{ day }] = await sql`select glow.business_date()::text as day`;
    const [{ id: service }] = await sql`
      insert into glow.services (name, price_sum, minutes) values ('Чистка лица', 350000, 75) returning id`;
    const [{ id: product }] = await sql`
      insert into glow.products (name, unit) values ('Пилинг-состав 30 мл', 'флакон') returning id`;
    const [{ id: peeling }] = await sql`
      insert into glow.services (name, price_sum, minutes) values ('Пилинг', 450000, 40) returning id`;
    await sql`
      insert into glow.clients (name, source, created_on)
      select 'Учебный клиент ' || to_char(n, 'FM0000'), case n % 3 when 0 then 'Рекомендация'
        when 1 then 'Instagram' else 'Telegram' end, ${day}::date - 1092
      from generate_series(1, ${clientCount}) as n`;
    await sql`
      insert into glow.appointments (client_id, service_id, scheduled_on, scheduled_at)
      select c.id, case
        when n = 1 and right(c.name, 4) = '0002' then null
        when (right(c.name, 4)::int + n) % 2 = 0 then ${service}::uuid
        else ${peeling}::uuid end,
        ${day}::date - 1 - (n - 1) * 91 - right(c.name, 4)::int % 91,
        time '09:00' + make_interval(mins => (right(c.name, 4)::int % 22) * 30)
      from glow.clients c cross join generate_series(1, ${visitsPerClient}) as n`;
    await sql`
      insert into glow.visits (client_id, visited_on, appointment_id, request_key)
      select client_id, scheduled_on, id, gen_random_uuid() from glow.appointments`;
    await sql`
      insert into glow.charges (client_id, visit_id, service_id, recorded_on, amount_sum, request_key)
      select v.client_id, v.id, s.id, v.visited_on, s.price_sum, gen_random_uuid()
      from glow.visits v join glow.appointments a on a.id = v.appointment_id
      join glow.services s on s.id = coalesce(a.service_id, ${peeling}::uuid)`;
    await sql`
      insert into glow.payments (client_id, visit_id, recorded_on, amount_sum, method, request_key)
      select client_id, visit_id, recorded_on, amount_sum, 'card', gen_random_uuid() from glow.charges`;
    await sql`
      insert into glow.batches (product_id, series, expires_on, unit_cost_sum)
      select ${product}, 'Учебная · ' || to_char(month, 'YYYY-MM'), (month + interval '1 year')::date, 60000
      from generate_series(date_trunc('month', ${day}::date - 1092), date_trunc('month', ${day}::date), interval '1 month') as month`;
    await sql`
      insert into glow.stock_movements (batch_id, recorded_on, quantity_delta, unit_cost_sum)
      select id, expires_on - interval '1 year', 500, unit_cost_sum from glow.batches`;
    await sql`
      insert into glow.stock_movements (batch_id, client_id, visit_id, recorded_on, quantity_delta, unit_cost_sum)
      select b.id, v.client_id, v.id, v.visited_on, -1, b.unit_cost_sum
      from glow.visits v join glow.appointments a on a.id = v.appointment_id
      join glow.batches b on b.series = 'Учебная · ' || to_char(v.visited_on, 'YYYY-MM')
      where a.service_id = ${peeling} or a.service_id is null`;
    await sql`
      insert into glow.appointments (client_id, service_id, scheduled_on, scheduled_at)
      select id, ${service}, ${day}, time '10:00' + make_interval(mins => (right(name, 4)::int - 1) * 60)
      from glow.clients where right(name, 4)::int <= 6`;
    const [counts] = await sql`select (select count(*)::int from glow.clients) as clients, count(*)::int as visits,
      (max(visited_on) - min(visited_on))::int as span from glow.visits`;
    assert.deepEqual(counts, { clients: clientCount, visits: visitCount, span: 1091 });
  });
}

const routes = [
  ["Сегодня", "/cabinet", "h1"],
  ["Клиенты", "/cabinet/clients", "h1"],
  ["Препараты", "/cabinet/stock", "h1"],
  ["Финансы", "/cabinet/finances", "#period-summary"],
  ["Аналитика", "/cabinet/analytics", "#panel-months"],
];

async function measurePages(user) {
  const browser = await browserForTest();
  try {
    const context = await mobileContext(browser);
    const login = await context.newPage();
    await authenticate(login, user, false);
    await login.close();
    for (const [name, path, selector] of routes) {
      const samples = [];
      for (let round = 0; round < 4; round++) {
        // Отдельная вкладка с той же сессией и кэшем, без фонового перехода с предыдущей страницы.
        const page = await context.newPage();
        try {
          await page.setViewportSize({ width: 375, height: 812 });
          const start = performance.now();
          const response = await page.goto(path, { waitUntil: "domcontentloaded", timeout: 120_000 });
          assert.equal(response?.status(), 200, name);
          assert.equal(new URL(page.url()).pathname, path, name);
          await page.getByRole("heading", { name, exact: true, level: 1 }).waitFor();
          await page.locator(selector).waitFor({ state: "attached", timeout: 120_000 });
          if (round) {
            const ttfb = await page.evaluate(() => performance.getEntriesByType("navigation")[0].responseStart);
            samples.push({ ready: Math.round(performance.now() - start), ttfb: Math.round(ttfb) });
          }
        } finally {
          await page.close();
        }
      }
      const median = values => [...values].sort((a, b) => a - b)[1];
      console.log(`${name}: до данных ${median(samples.map(m => m.ready))} мс, первый байт ${median(samples.map(m => m.ttfb))} мс (до данных: ${samples.map(m => m.ready).join("/")})`);
    }
  } finally {
    await browser.close();
  }
}

async function explainClients(inCabinet) {
  const { clientRecords } = await import("../lib/clients.ts");
  await inCabinet(async sql => {
    // Замеряем тот запрос, который вызывает рабочий экран, с той же ролью и политикой кабинета.
    const lines = await clientRecords(async (parts, ...values) => {
      const statement = parts.reduce((result, part, index) => result + (index ? "$" + index : "") + part, "");
      return sql.unsafe("explain (analyze, buffers, timing off) " + statement, values);
    });
    console.log(lines.map(row => row["QUERY PLAN"]).join("\n"));
  });
}

// Измеряем SQL каждого запроса отдельно, чтобы отличить задержку базы от размера отдаваемой страницы.
async function profileStock(inCabinet) {
  const { stockOverview } = await import("../lib/stock.ts");
  await inCabinet(async sql => {
    const [{ day }] = await sql`select glow.business_date()::text as day`;
    let previous = Promise.resolve();
    const overview = await stockOverview((parts, ...values) => {
      const result = previous.then(async () => {
        const start = performance.now();
        const rows = await sql(parts, ...values);
        const firstLine = parts[0].trim().split("\n")[0].trim();
        console.log(`SQL «Препараты»: ${Math.round(performance.now() - start)} мс, ${rows.length} строк · ${firstLine}`);
        return rows;
      });
      previous = result;
      return result;
    }, day);
    // Один визит содержит услугу только в начислении. Он также входит в расход по услугам.
    assert.deepEqual(overview.products[0]?.services, [{ name: "Пилинг", count: visitCount / 2 }]);
  });
}

export async function benchmarkDemoCabinet({ explain = false, sqlOnly = false } = {}) {
  await withTestCabinet("demo-speed", async user => {
    await seedBenchmarkCabinet(user.inCabinet);
    // Статистика нужна после массовой вставки. Строки других кабинетов остаются без изменений.
    query("analyze glow.clients; analyze glow.appointments; analyze glow.visits; analyze glow.charges; analyze glow.stock_movements; analyze glow.payments;");
    console.log(`Большой кабинет: ${clientCount} клиентов, ${visitCount} визитов, 1092 дня.`);
    if (explain || sqlOnly) {
      await explainClients(user.inCabinet);
      await profileStock(user.inCabinet);
    }
    if (!sqlOnly) await measurePages(user);
  });
}
