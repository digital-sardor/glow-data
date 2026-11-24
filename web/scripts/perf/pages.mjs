import { chromium } from 'playwright';
const base = process.env.PERF_BASE || 'http://127.0.0.1:3100';
const b = await chromium.launch({ channel: 'chrome' });
const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: 'ru-RU', timezoneId: 'Asia/Tashkent' });
const p = await ctx.newPage();
await p.goto(base + '/login');
await p.getByLabel('Почта').fill(process.env.DEMO_CABINET_EMAIL);
await p.getByLabel('Пароль', { exact: true }).fill(process.env.DEMO_CABINET_PASSWORD);
await p.getByRole('button', { name: 'Войти', exact: true }).click();
await p.waitForURL('**/cabinet**');
await p.waitForTimeout(1500);
let clientHref = null, apptHref = null;
const routes = [['Сегодня', '/cabinet'], ['Клиенты', '/cabinet/clients'], ['Препараты', '/cabinet/stock'], ['Финансы', '/cabinet/finances'], ['Аналитика', '/cabinet/analytics'], ['Настройки', '/cabinet/settings']];
async function measure(name, path) {
  let bytes = 0, reqs = 0, js = 0;
  const onResp = async r => { try { const h = r.headers(); const len = Number(h['content-length'] || 0); reqs++; bytes += len; if ((h['content-type'] || '').includes('javascript')) js += len; } catch {} };
  p.on('response', onResp);
  const t0 = Date.now();
  const resp = await p.goto(base + path, { waitUntil: 'domcontentloaded' });
  const ttfb = await p.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return Math.round(n.responseStart); });
  await p.waitForLoadState('load'); const load = Date.now() - t0;
  await p.waitForLoadState('networkidle').catch(() => {}); const idle = Date.now() - t0;
  p.off('response', onResp);
  return { name, ttfb, load, idle, reqs, kb: Math.round(bytes / 1024), jsKb: Math.round(js / 1024), status: resp.status() };
}
for (const round of ['первый заход', 'повторный']) {
  console.log('--- ' + round);
  for (const [name, path] of routes) { const m = await measure(name, path); console.log(`${m.name}: ответ сервера ${m.ttfb} мс, загрузка ${m.load} мс, тишина ${m.idle} мс, запросов ${m.reqs}, ${m.kb} КБ (js ${m.jsKb} КБ)`); }
  if (!clientHref) { await p.goto(base + '/cabinet/clients'); clientHref = (await p.locator('a[href*="/cabinet/clients/"]').first().getAttribute('href')).split('?')[0]; await p.goto(base + '/cabinet'); apptHref = await p.locator('a[href*="/cabinet/appointments/"]').first().getAttribute('href').catch(() => null); }
  for (const [name, path] of [['Карточка клиента', clientHref], ['Приём', apptHref]]) { if (!path) continue; const m = await measure(name, path); console.log(`${m.name}: ответ сервера ${m.ttfb} мс, загрузка ${m.load} мс, тишина ${m.idle} мс, запросов ${m.reqs}, ${m.kb} КБ (js ${m.jsKb} КБ)`); }
}
await b.close();
