// Страж вёрстки v9 (поток K). Каждый экран на 375, 440, 768 и 1440 в светлой и тёмной теме:
//   1) нет прокрутки вбок; 2) текст не обрезан и не уходит за край; 3) соседние кнопки и ссылки не наезжают
//   и стоят не ближе 8px; 4) цель нажатия не меньше 44px на касание (на 1440 с мышью — не меньше 32px);
//   5) контраст текста не меньше 4,5 (крупный текст от 24px или 18,7px жирный — 3).
// Обычный запуск: эскизы и оба уровня временного кабинета с полными учебными данными.
// Точечные вызовы N2_LAYOUT_PATHS используют переданный им аккаунт для приёмки модуля.
// Запуск из web/ при работающем `npm run dev`: npm run test:n2:layout
// Настройки (необязательно): N2_LAYOUT_PATHS=/ui-kit/screens/today,/cabinet — только эти адреса;
//   /admin и его разделы проверяются в отдельной сессии владельца; их можно сочетать с /ui-kit и /cabinet.
//   N2_LAYOUT_WIDTHS=375,1440; N2_LAYOUT_THEMES=dark; N2_LAYOUT_CABINET=0 — без кабинета; N2_LAYOUT_SKETCHES=0 — без эскизов; N2_LAYOUT_SHOTS=папка — снимки;
//   N2_LAYOUT_SCOPE='.css-селектор' — текст, цели и зазоры проверяются только внутри него (приёмка одного слота), прокрутка вбок — всегда по всей странице.
// Сознательное исключение в разметке: data-layout-ok на элементе (например, бегущая строка), с причиной рядом в коде.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { authenticate, base, browserForTest } from "./local.mjs";
import { compactHeights } from "./helpers/layout-heights.mjs";
import { hasTestCabinetMarker } from "./helpers/test-fixtures.mjs";
import { withDemoCabinet } from "./helpers/n2-layout-fixture.mjs";

const list = (value, fallback) => (value ? value.split(",").map(item => item.trim()).filter(Boolean) : fallback);
const WIDTHS = list(process.env.N2_LAYOUT_WIDTHS, ["375", "440", "768", "1440"]).map(Number);
const THEMES = list(process.env.N2_LAYOUT_THEMES, ["light", "dark"]);
const HEIGHT = { 375: 812, 390: 844, 440: 956, 768: 1024, 1440: 900, ...compactHeights };
const CABINET_ROUTES = ["/cabinet", "/cabinet/clients", "/cabinet/stock", "/cabinet/finances", "/cabinet/analytics",
  "/cabinet/settings", "/cabinet/settings/services",
  "/cabinet/retention"];

async function sketchPaths(allowProduction = false) {
  const response = await fetch(new URL("/ui-kit/screens", base));
  if (allowProduction && response.status === 404) {
    console.log("Витрина эскизов недоступна в этой сборке. Проверяю рабочий кабинет.");
    return [];
  }
  assert.equal(response.status, 200, "Витрина эскизов /ui-kit/screens не открылась — запущен ли npm run dev?");
  const html = await response.text();
  const paths = [...new Set([...html.matchAll(/href="(\/ui-kit\/screens\/[a-z0-9-]+)"/g)].map(match => match[1]))];
  assert.ok(paths.length, "Витрина открылась без ссылок на эскизы");
  return paths;
}

/** Проверка внутри страницы. Возвращает список нарушений. */
export function audit({ touch, scope, viewportWidth }) {
  const out = [];
  const vw = viewportWidth ?? innerWidth;
  const minTarget = touch ? 44 : 32;
  const say = el => (el.getAttribute("aria-label") || el.innerText || el.value || el.getAttribute("placeholder") || el.getAttribute("title") || el.tagName)
    .trim().replace(/\s+/g, " ").slice(0, 48);
  const where = el => {
    const parts = [];
    for (let e = el, i = 0; e && e !== document.body && i < 3; e = e.parentElement, i++) {
      parts.unshift(e.tagName.toLowerCase() + (e.classList.length ? "." + [...e.classList].slice(0, 2).join(".") : ""));
    }
    return parts.join(" > ");
  };
  const style = new Map();
  const css = el => { let s = style.get(el); if (!s) { s = getComputedStyle(el); style.set(el, s); } return s; };
  const shown = el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const roots = scope ? [...document.querySelectorAll(scope)] : [document.body];
  const inScope = el => roots.some(root => root.contains(el));
  const allowed = el => !!el.closest("[data-layout-ok]") || !inScope(el);
  const skip = el => !!el.closest("script,style,noscript,template,[hidden],.visually-hidden,.sr-only,[inert]");
  const scroller = el => {
    for (let e = el.parentElement; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
      const s = css(e);
      if (/(auto|scroll)/.test(s.overflowX + s.overflowY)) return e;
    }
    return null;
  };
  const pinned = el => {
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const p = css(e).position;
      if (p === "fixed" || p === "sticky") return e;
    }
    return null;
  };

  // Содержимое прокручиваемой таблицы или ленты за её видимой границей
  // не перекрывает соседнюю карточку. Корневую страницу проверяем по всей длине.
  const clips = new Map();
  const visiblePart = (el, box) => {
    let clip = clips.get(el);
    if (!clip) {
      clip = { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity };
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const s = css(p);
        if (s.overflowX === "visible" && s.overflowY === "visible") continue;
        const r = p.getBoundingClientRect();
        if (s.overflowX !== "visible") {
          clip.left = Math.max(clip.left, r.left + p.clientLeft);
          clip.right = Math.min(clip.right, r.left + p.clientLeft + p.clientWidth);
        }
        if (s.overflowY !== "visible") {
          clip.top = Math.max(clip.top, r.top + p.clientTop);
          clip.bottom = Math.min(clip.bottom, r.top + p.clientTop + p.clientHeight);
        }
      }
      clips.set(el, clip);
    }
    const r = { left: Math.max(box.left, clip.left), right: Math.min(box.right, clip.right),
      top: Math.max(box.top, clip.top), bottom: Math.min(box.bottom, clip.bottom) };
    return r.left < r.right && r.top < r.bottom ? r : null;
  };

  // 1. Прокрутка вбок.
  const docWidth = document.documentElement.scrollWidth;
  if (vw !== window.outerWidth && innerWidth !== document.documentElement.clientWidth) { /* скроллбар на ноутбуке — норма */ }
  if (docWidth > vw + 1) {
    const culprits = [...document.body.querySelectorAll("*")].filter(el => {
      const r = el.getBoundingClientRect();
      return r.width && r.right > vw + 1 && !scroller(el) && shown(el);
    }).filter((el, _, all) => !all.some(other => other !== el && other.contains(el))).slice(0, 3);
    out.push({ kind: "Прокрутка вбок", text: `ширина страницы ${docWidth}px при окне ${vw}px`, where: culprits.map(where).join(" · ") || "—" });
  }

  // 2. Текст: обрезан многоточием, строкой-ограничением или краем блока / экрана.
  const texts = [];
  const fragments = [];
  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node; (node = walker.nextNode());) {
    if (!node.data.trim()) continue;
    const el = node.parentElement;
    if (!el || skip(el) || !shown(el)) continue;
    const own = el.getBoundingClientRect(), es = css(el);
    if (own.width <= 1 || own.height <= 1 || (es.position === "absolute" && es.clip !== "auto") || /inset\(50%/.test(es.clipPath)) continue; // подпись только для чтения с экрана
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter(r => r.width > 0.5 && r.height > 0.5);
    if (!rects.length) continue;
    if (!allowed(el)) for (const rect of rects) {
      const box = visiblePart(el, rect);
      if (box) fragments.push({ el, box, pin: pinned(el), text: node.data.trim().slice(0, 48) });
    }
    const box = rects.reduce((a, r) => ({ left: Math.min(a.left, r.left), top: Math.min(a.top, r.top), right: Math.max(a.right, r.right), bottom: Math.max(a.bottom, r.bottom) }),
      { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
    if (!seen.has(el)) { seen.add(el); texts.push({ el, box, text: node.data.trim().replace(/\s+/g, " ").slice(0, 48) }); }
    else { const t = texts.find(item => item.el === el); Object.assign(t.box, { left: Math.min(t.box.left, box.left), top: Math.min(t.box.top, box.top), right: Math.max(t.box.right, box.right), bottom: Math.max(t.box.bottom, box.bottom) }); }
  }
  for (const { el, box, text } of texts) {
    if (allowed(el)) continue;
    const s = css(el);
    if ((s.textOverflow === "ellipsis" || /hidden|clip/.test(s.overflowX)) && el.scrollWidth > el.clientWidth + 1) {
      out.push({ kind: "Текст обрезан", text: `«${text}» не помещается по ширине`, where: where(el) }); continue;
    }
    if (s.webkitLineClamp && s.webkitLineClamp !== "none" && el.scrollHeight > el.clientHeight + 2) {
      out.push({ kind: "Текст обрезан", text: `«${text}» срезан по числу строк`, where: where(el) }); continue;
    }
    if (!scroller(el) && !pinned(el) && (box.right > vw + 1 || box.left < -1)) {
      out.push({ kind: "Текст за краем экрана", text: `«${text}»`, where: where(el) }); continue;
    }
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const es = css(e);
      if (/(auto|scroll)/.test(es.overflowX + es.overflowY)) break;
      const clipX = /hidden|clip/.test(es.overflowX), clipY = /hidden|clip/.test(es.overflowY);
      if (!clipX && !clipY) continue;
      const r = e.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1) break; // блок для чтения с экрана (заголовки таблицы-карточек)
      const bl = parseFloat(es.borderLeftWidth), br = parseFloat(es.borderRightWidth), bt = parseFloat(es.borderTopWidth), bb = parseFloat(es.borderBottomWidth);
      const outX = clipX && (box.left < r.left + bl - 1 || box.right > r.right - br + 1);
      const outY = clipY && (box.top < r.top + bt - 3 || box.bottom > r.bottom - bb + 3);
      if (outX || outY) { out.push({ kind: "Текст обрезан", text: `«${text}» выходит за край блока`, where: where(e) }); break; }
    }
  }

  // 3. Наезды текста на текст.
  const boxes = fragments.sort((a, b) => a.box.top - b.box.top);
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    for (let j = i + 1; j < boxes.length && boxes[j].box.top < a.box.bottom; j++) {
      const b = boxes[j];
      if (a.pin !== b.pin || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const w = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
      const h = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
      if (w > 2 && h > 3) out.push({ kind: "Текст наезжает", text: `«${a.text}» и «${b.text}»`, where: where(a.el) });
    }
  }

  // 4. Кнопки и ссылки: размер цели и зазор между соседями.
  const SEL = "a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=radio],[role=tab],[role=checkbox],[role=switch],[role=link]";
  const targets = roots.flatMap(root => [...root.querySelectorAll(SEL)]).filter(el => !skip(el) && shown(el) && !allowed(el))
    .map(el => ({ el, r: (/^(checkbox|radio)$/.test(el.type) && el.closest("label") ? el.closest("label") : el).getBoundingClientRect(), pin: pinned(el) })) // флажок внутри подписи — целью служит подпись
    .filter(t => t.r.width > 2 && t.r.height > 2 && t.r.right > 0 && t.r.bottom > -scrollY); // ссылка «к содержимому» спрятана за краем до фокуса
  const inlineLink = el => {
    if (!(el.tagName === "A" || el.tagName === "BUTTON") || css(el).display !== "inline") return false;
    let block = el.parentElement;
    while (block && css(block).display === "inline") block = block.parentElement;
    return (block?.innerText.trim().length ?? 0) > el.innerText.trim().length + 2; // ссылка или термин внутри фразы
  };
  for (const { el, r } of targets) {
    if (inlineLink(el) || el.closest("[aria-disabled=true]") || el.disabled) continue;
    if (targets.some(t => t.el !== el && t.el.contains(el))) continue; // вложенная цель внутри большей
    if (r.height < minTarget - 0.5 || r.width < minTarget - 0.5) {
      out.push({ kind: "Мелкая цель", text: `«${say(el)}» ${Math.round(r.width)}×${Math.round(r.height)}px, нужно от ${minTarget}`, where: where(el) });
    }
  }
  const GROUP = ".seg,[role=tablist],nav,.nav,.tabs,.wk,.ml,.tl,.wdp-days,.period-trigger-row,.cl-views,.cl-seg,.heat-grid"; // один составной переключатель, календарная сетка или тепловая карта
  const ADORN = ".date-field,.field-money,.password-field,.ui-field,.field";
  const LIST = "ul,ol,[role=list],.list,.price-list,table,tbody";
  const common = (a, b) => { let e = a.parentElement; while (e && !e.contains(b)) e = e.parentElement; return e; };
  const sorted = targets.filter(t => !inlineLink(t.el)).flatMap(t => {
    const r = visiblePart(t.el, t.r);
    return r ? [{ ...t, r }] : [];
  }).sort((a, b) => a.r.top - b.r.top);
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    for (let j = i + 1; j < sorted.length && sorted[j].r.top < a.r.bottom + 8; j++) {
      const b = sorted[j];
      if (a.pin !== b.pin || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const c = common(a.el, b.el);
      if (!c) continue;
      const dx = Math.max(a.r.left - b.r.right, b.r.left - a.r.right);
      const dy = Math.max(a.r.top - b.r.bottom, b.r.top - a.r.bottom);
      if (dx < -1 && dy < -1 && c.matches(ADORN)) continue; // кнопка внутри поля (календарь, глаз пароля)
      if (dx < -1 && dy < -1) { out.push({ kind: "Кнопки наезжают", text: `«${say(a.el)}» и «${say(b.el)}»`, where: where(c) }); continue; }
      if (c.closest(GROUP)) continue; // составной переключатель может быть без просветов, но не с наездом
      const gap = dy < 0 ? dx : dx < 0 ? dy : Infinity;
      if (gap >= 7.5 || gap === Infinity) continue;
      // Соседние ячейки одного календаря образуют сетку. Выше проверены и размер, и пересечения.
      if (a.el.closest('[role="gridcell"]') && b.el.closest('[role="gridcell"]')
        && c.closest('[role="grid"]')) continue;
      if (dx < 0 && c.matches(LIST) && [...c.children].findIndex(k => k.contains(a.el)) !== [...c.children].findIndex(k => k.contains(b.el))) continue; // строки списка через линию
      const da = a.el.closest("details.disclosure"), db = b.el.closest("details.disclosure");
      if (dx < 0 && da && db && da !== db && da.parentElement === db.parentElement && (da.nextElementSibling === db || db.nextElementSibling === da)) continue; // раскрывающиеся разделы одной группой через линию
      out.push({ kind: "Тесно", text: `«${say(a.el)}» и «${say(b.el)}»: зазор ${Math.max(0, Math.round(gap))}px, нужно от 8`, where: where(c) });
    }
  }

  // 5. Контраст текста.
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const colors = new Map();
  const rgba = value => {
    if (colors.has(value)) return colors.get(value);
    ctx.fillStyle = "#010203"; ctx.fillStyle = value;
    let result = null;
    if (ctx.fillStyle !== "#010203" || value === "#010203") {
      ctx.clearRect(0, 0, 1, 1); ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      result = [d[0], d[1], d[2], d[3] / 255];
    }
    colors.set(value, result);
    return result;
  };
  const over = (top, bottom) => [0, 1, 2].map(i => top[i] * top[3] + bottom[i] * (1 - top[3])).concat(1);
  const lum = c => { const [r, g, b] = c.slice(0, 3).map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const pageBg = rgba(css(document.documentElement).backgroundColor) ?? [255, 255, 255, 1];
  for (const { el, text } of texts) {
    if (allowed(el) || el.closest(":disabled,[aria-disabled=true]")) continue;
    const s = css(el);
    const fg0 = rgba(s.color);
    if (!fg0 || fg0[3] === 0) continue;
    const layers = [];
    let opacity = 1;
    for (let e = el; e; e = e.parentElement) {
      const es = css(e);
      opacity *= Number(es.opacity);
      const bg = rgba(es.backgroundColor);
      if (bg && bg[3] > 0) { layers.push(bg); if (bg[3] >= 0.999) break; }
    }
    let bg = (layers.at(-1)?.[3] ?? 0) >= 0.999 ? layers.pop() : (pageBg[3] < 1 ? [255, 255, 255, 1] : pageBg);
    while (layers.length) bg = over(layers.pop(), bg);
    const fg = over([fg0[0], fg0[1], fg0[2], fg0[3] * opacity], bg);
    const [l1, l2] = [lum(fg), lum(bg)].sort((a, b) => b - a);
    const ratio = (l1 + 0.05) / (l2 + 0.05);
    const size = parseFloat(s.fontSize), large = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700);
    const need = large ? 3 : 4.5;
    if (ratio < need - 0.005) out.push({ kind: "Слабый контраст", text: `«${text}» ${ratio.toFixed(2)}, нужно от ${need}`, where: where(el) });
  }

  const unique = new Map();
  for (const item of out) unique.set(`${item.kind}|${item.text}|${item.where}`, item);
  return [...unique.values()];
}

async function run({ includeCabinet = true, paths = list(process.env.N2_LAYOUT_PATHS, null) } = {}) {
  const wantCabinet = includeCabinet && process.env.N2_LAYOUT_CABINET !== "0" &&
    (!paths || paths.some(path => path.startsWith("/cabinet")));
  const check = demo => checkRoutes({ includeCabinet, paths, demo });
  if (!wantCabinet) return check();
  const email = process.env.DEMO_CABINET_EMAIL;
  const password = process.env.DEMO_CABINET_PASSWORD;
  if (password && hasTestCabinetMarker(email)) return check({ email, password });
  return withDemoCabinet("layout-routes", check);
}

async function checkRoutes({ includeCabinet, paths, demo }) {
  const all = [];
  const sketches = paths ? paths.filter(path => !path.startsWith("/cabinet")) : process.env.N2_LAYOUT_SKETCHES === "0" ? [] : await sketchPaths(!includeCabinet);
  if (!includeCabinet && !sketches.length) return;
  const browser = await browserForTest();
  let cabinetPaths = paths ? paths.filter(path => path.startsWith("/cabinet")) : null;
  let checked = 0;

  try {
    for (const theme of THEMES) {
      for (const width of WIDTHS) {
        const touch = width < 1024;
        const context = await browser.newContext({
          baseURL: base.href, viewport: { width, height: HEIGHT[width] ?? 900 }, isMobile: touch, hasTouch: touch,
          locale: "ru-RU", timezoneId: "Asia/Tashkent", reducedMotion: "reduce", colorScheme: theme,
        });
        await context.addInitScript(value => { try { localStorage.setItem("glow-theme", value); } catch { /* закрытый режим */ } }, theme);
        const page = await context.newPage();
        // Общий dev-сервер перестраивается, пока другие потоки правят код: страница может перезагрузиться посреди проверки.
        const settle = async url => {
          for (let attempt = 1; ; attempt++) {
            try {
              const response = await page.goto(url, { waitUntil: "load" });
              if (!response || response.status() >= 400) return null;
              await page.evaluate(() => document.fonts.ready);
              await page.waitForTimeout(150);
              const size = await page.evaluate(() => innerWidth);
              return size === width ? await page.evaluate(audit, { touch, scope: process.env.N2_LAYOUT_SCOPE || null })
                : [{ kind: "Прокрутка вбок", text: `окно растянулось до ${size}px — страница шире экрана`, where: "—" }];
            } catch (error) {
              if (attempt >= 4 || !/context was destroyed|navigat|Target closed|ERR_CONNECTION|ERR_EMPTY_RESPONSE|Timeout/i.test(String(error))) throw error;
              await page.waitForTimeout(attempt * 4000);
            }
          }
        };
        const check = async (path, url) => {
          let problems;
          try { problems = await settle(url); }
          catch (error) { problems = [{ kind: "Не открылась", text: String(error.message ?? error).split("\n")[0].slice(0, 120), where: "—" }]; }
          if (!problems) problems = [{ kind: "Не открылась", text: "Маршрут вернул ошибку HTTP", where: "—" }];
          if (process.env.N2_LAYOUT_SHOTS) {
            await mkdir(process.env.N2_LAYOUT_SHOTS, { recursive: true });
            await page.screenshot({ path: join(process.env.N2_LAYOUT_SHOTS, `${path.replace(/\W+/g, "-").replace(/^-|-$/g, "")}-${width}-${theme}.png`), fullPage: true });
          }
          for (const problem of problems) all.push({ path, width, theme, ...problem });
          checked++;
          return true;
        };
        for (const path of sketches) await check(path, path + (theme === "dark" ? "?theme=dark" : ""));
        if (demo) {
          for (let attempt = 1; ; attempt++) {
            try { await authenticate(page, demo, false); break; }
            catch (error) { if (attempt >= 3) throw error; await page.waitForTimeout(3000); }
          }
          if (!cabinetPaths) {
            cabinetPaths = [];
            for (const path of CABINET_ROUTES) {
              const response = await page.goto(path).catch(() => null);
              if (response && response.status() < 400 && new URL(page.url()).pathname === path) cabinetPaths.push(path);
            }
            if (cabinetPaths.includes("/cabinet/settings/services")) {
              await page.goto("/cabinet/settings/services").catch(() => null);
              const editor = await page.locator('a[href*="?service="]').first().getAttribute("href").catch(() => null);
              if (editor) cabinetPaths.push(editor);
            }
            await page.goto("/cabinet/clients").catch(() => null);
            const card = await page.locator('a[href^="/cabinet/clients/"]').first().getAttribute("href").catch(() => null);
            if (card) cabinetPaths.push(card);
            await page.goto("/cabinet").catch(() => null);
            const visit = await page.locator('a[href^="/cabinet/appointments/"]').first().getAttribute("href").catch(() => null);
            if (visit) cabinetPaths.push(visit);
          }
          for (const path of cabinetPaths) await check(path, path);
        }
        await context.close();
        await writeFile(join(tmpdir(), "n2-layout-report.json"), JSON.stringify(all, null, 2));
        process.stdout.write(`· ${width} ${theme === "dark" ? "тёмная" : "светлая"}: ${all.filter(item => item.width === width && item.theme === theme).length} замечаний\n`);
      }
    }
  } finally {
    await browser.close();
  }

  const report = join(tmpdir(), "n2-layout-report.json");
  await writeFile(report, JSON.stringify(all, null, 2));
  const byScreen = new Map();
  for (const item of all) {
    const key = `${item.path} — ${item.kind}: ${item.text} [${item.where}]`;
    const entry = byScreen.get(key) ?? { item, at: [] };
    entry.at.push(`${item.width}${item.theme === "dark" ? "т" : "с"}`);
    byScreen.set(key, entry);
  }
  const lines = [...byScreen.entries()].sort(([a], [b]) => a.localeCompare(b));
  for (const [key, { at }] of lines.slice(0, 120)) console.log(`✗ ${key} (${at.join(" ")})`);
  if (lines.length > 120) console.log(`… и ещё ${lines.length - 120}. Полный список: ${report}`);
  console.log(`Проверено страниц: ${checked} (экраны × ширины × темы). Замечаний: ${lines.length}.`);
  assert.ok(checked > 0, "Не проверено ни одной страницы");
  assert.equal(lines.length, 0, `Страж вёрстки: ${lines.length} замечаний (подробно — ${report})`);
  console.log("n2-layout: всё чисто");
}

export async function checkLayoutSuite() {
  const failures = [];
  if (process.env.N2_LAYOUT_SKETCHES !== "0") {
    try { await run({ includeCabinet: false }); } catch (error) { failures.push(error); }
  }
  const { checkWorkingLayout } = await import("./n2-layout-working.mjs");
  try { await checkWorkingLayout(audit); } catch (error) { failures.push(error); }
  if (process.env.ADMIN_DATABASE_URL) {
    const { checkAdminLayout } = await import("./n3-admin-layout.mjs");
    try { await checkAdminLayout(audit); } catch (error) { failures.push(error); }
  }
  if (failures.length) throw new AggregateError(failures, "Страж вёрстки нашёл замечания");
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  // Точечные вызовы модулей сохраняют свои пути, учётные данные и область.
  const requested = list(process.env.N2_LAYOUT_PATHS, []);
  const isAdminPath = path => /^\/admin(?:[/?#]|$)/.test(path);
  const panel = requested.filter(isAdminPath);
  if (panel.length) {
    const { checkAdminLayout } = await import("./n3-admin-layout.mjs");
    await checkAdminLayout(audit, panel);
    const rest = requested.filter(path => !isAdminPath(path));
    if (rest.length) await run({ paths: rest });
  } else if (requested.length || process.env.N2_LAYOUT_CABINET === "0" || process.env.N2_LAYOUT_SCOPE) {
    await run();
  } else {
    await checkLayoutSuite();
  }
}
