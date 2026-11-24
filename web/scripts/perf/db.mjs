import { chromium } from 'playwright';
import postgres from 'postgres';
const base = process.env.PERF_BASE || 'http://127.0.0.1:3100';
const sql = postgres(process.env.APP_DATABASE_URL, { max: 1, prepare: false, onnotice: () => {} });
const stat = async () => { const [r] = await sql`select xact_commit + xact_rollback as x, tup_returned as t from pg_stat_database where datname = current_database()`; return { x: Number(r.x), t: Number(r.t) }; };
const b = await chromium.launch({ channel: 'chrome' });
const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: 'ru-RU', timezoneId: 'Asia/Tashkent' });
const p = await ctx.newPage();
const cdp = await ctx.newCDPSession(p); await cdp.send('Network.enable');
let bytes = 0, img = 0, js = 0, n = 0; const types = new Map();
cdp.on('Network.responseReceived', e => types.set(e.requestId, e.type));
cdp.on('Network.loadingFinished', e => { n++; bytes += e.encodedDataLength; const t = types.get(e.requestId); if (t === 'Image') img += e.encodedDataLength; if (t === 'Script') js += e.encodedDataLength; });
await p.goto(base + '/login');
await p.getByLabel('Почта').fill(process.env.DEMO_CABINET_EMAIL);
await p.getByLabel('Пароль', { exact: true }).fill(process.env.DEMO_CABINET_PASSWORD);
await p.getByRole('button', { name: 'Войти', exact: true }).click();
await p.waitForURL('**/cabinet**'); await p.waitForLoadState('networkidle');
await p.goto(base + '/cabinet/clients'); const client = (await p.locator('a[href*="/cabinet/clients/"]').first().getAttribute('href')).split('?')[0];
await p.goto(base + '/cabinet'); const appt = await p.locator('a[href*="/cabinet/appointments/"]').first().getAttribute('href');
await p.waitForLoadState('networkidle'); await p.waitForTimeout(1500);
for (const [name, path] of [['Сегодня', '/cabinet'], ['Клиенты', '/cabinet/clients'], ['Карточка клиента', client], ['Приём', appt], ['Препараты', '/cabinet/stock'], ['Финансы', '/cabinet/finances'], ['Аналитика', '/cabinet/analytics'], ['Настройки', '/cabinet/settings'], ['Вернуть', '/cabinet/retention']]) {
  await p.waitForTimeout(1200);
  const s0 = await stat(); bytes = img = js = n = 0;
  await p.goto(base + path, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  const s1 = await stat();
  console.log(`${name}: транзакций ${s1.x - s0.x - 1}, строк прочитано ${s1.t - s0.t}, запросов сети ${n}, всего ${Math.round(bytes / 1024)} КБ (скрипты ${Math.round(js / 1024)}, картинки ${Math.round(img / 1024)})`);
}
await b.close(); await sql.end();
