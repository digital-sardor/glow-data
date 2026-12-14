import { compactHeights } from "./helpers/layout-heights.mjs";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { authenticate, base, browserForTest, query } from "./local.mjs";
import { withDemoCabinet } from "./helpers/n2-layout-fixture.mjs";

/* Всплывающие окна (замечание владельца 23.11: календарь «День расписания» открывался под карточкой «Записи»).
   На 1440, 768 и 375 открываем всё, что выпадает или всплывает, на каждом экране демо-кабинета,
   и проверяем: окно видно целиком в экране и в пяти точках верхний элемент — само окно.
   Это ловит и перекрытие соседним слоем, и обрезку предком с overflow.
   OVERLAY_SHOTS=папка — сохранить снимок каждого открытого окна (для просмотра глазами). */
const POPUP = ".cal-pop, .select-menu, .term-tip, .combo-list, .chart-stage .tip, .profile-menu, .sheet";

/** Проверка в браузере: последнее видимое всплывающее окно лежит в экране и сверху в пяти точках. */
async function inspect(page, sheetBefore) {
  return page.evaluate(({ selector, sheetBefore }) => {
    const all = [...document.querySelectorAll(selector)].filter(el => {
      const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
    });
    // Лист, который уже был открыт до нажатия (окно быстрой записи), — не новое окно.
    const old = sheetBefore ? [...document.querySelectorAll(".sheet")].slice(0, 1) : [];
    const fresh = all.filter(el => !old.includes(el));
    const pop = fresh.at(-1);
    if (!pop) return { found: false };
    const r = pop.getBoundingClientRect();
    const problems = [];
    const sheet = pop.classList.contains("sheet");
    // Лист выше экрана прокручивается внутри себя; для него проверяем только видимую часть.
    if (!sheet && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1))
      problems.push(`за краем экрана: ${Math.round(r.left)},${Math.round(r.top)}–${Math.round(r.right)},${Math.round(r.bottom)} при ${innerWidth}×${innerHeight}`);
    const keep = pop.style.pointerEvents;
    pop.style.pointerEvents = "auto";
    const box = { l: Math.max(r.left, 0), t: Math.max(r.top, 0), r: Math.min(r.right, innerWidth), b: Math.min(r.bottom, innerHeight) };
    const inset = 6;
    const points = [[(box.l + box.r) / 2, (box.t + box.b) / 2], [box.l + inset, box.t + inset], [box.r - inset, box.t + inset],
      [box.l + inset, box.b - inset], [box.r - inset, box.b - inset]];
    for (const [x, y] of points) {
      const top = document.elementFromPoint(x, y);
      if (!top || !pop.contains(top)) {
        const name = top ? `${top.tagName.toLowerCase()}.${[...top.classList].join(".")}` : "ничего";
        problems.push(`в точке ${Math.round(x)},${Math.round(y)} сверху ${name}`);
      }
    }
    pop.style.pointerEvents = keep;
    return { found: true, kind: pop.className.split(" ")[0], problems };
  }, { selector: POPUP, sheetBefore });
}

async function collect(page, scope, name, sheetBefore) {
  return [
    ...(await page.locator(`${scope}.date-btn`).all()).map(el => ["дата", el]),
    ...(await page.locator(`${scope}select.select-native`).all()).map(el => ["список", el]),
    ...(await page.locator(`${scope}.term-word`).all()).slice(0, 3).map(el => ["термин", el]),
    ...(sheetBefore ? [] : (await page.locator(".chart-stage").all()).slice(0, 2).map(el => ["график", el])),
    // Окна по кнопке: профиль, период «Финансов» и «Аналитики», «Фильтры» и «Вид» в «Клиентах».
    ...(sheetBefore ? [] : (await page.locator("button[aria-haspopup=dialog]").all()).map(el => ["окно", el])),
    ...(sheetBefore ? (await page.locator(".sheet .combo input[role=combobox]").all()).map(el => ["клиент", el]) : []),
  ];
}

await withDemoCabinet("overlays", checkOverlays);

async function checkOverlays(user, cabinetId) {
  const shots = process.env.OVERLAY_SHOTS;
  if (shots) await mkdir(shots, { recursive: true });
  const client = query(`select c.id from glow.clients c where c.cabinet_id = '${cabinetId}' and exists (select from glow.visits v where v.client_id = c.id) order by c.name limit 1;`);
  const booked = query(`select a.id from glow.appointments a where a.cabinet_id = '${cabinetId}' and a.status = 'booked'
    and not exists (select from glow.visits v where v.appointment_id = a.id) order by a.scheduled_on, a.scheduled_at limit 1;`);
  // Клиент с наибольшим числом визитов — у него самые длинные суммы в ряду чисел карточки.
  const busiest = query(`select v.client_id from glow.visits v where v.cabinet_id = '${cabinetId}' group by v.client_id order by count(*) desc limit 1;`);
  const pages = [
    ["today", "/cabinet"],
    ["quick", "/cabinet#quick-appointment"],
    ["appointment", `/cabinet/appointments/${booked}`],
    ["client", `/cabinet/clients/${client}`],
    ["client-money", `/cabinet/clients/${client}#money`],
    ["clients", "/cabinet/clients"],
    ["stock", "/cabinet/stock"],
    ["stock-receive", "/cabinet/stock?receive"],
    ["finances", "/cabinet/finances"],
    ["analytics", "/cabinet/analytics"],
  ];

  const browser = await browserForTest();
  const failures = [];
  let checked = 0;
  const widths = process.env.OVERLAY_WIDTHS ? process.env.OVERLAY_WIDTHS.split(",").map(Number) : [1440, 768, 440, 375];
  assert.ok(widths.length && widths.every(width => [1440, 768, 440, 375].includes(width) || Object.hasOwn(compactHeights, width)));
  try {
    for (const width of widths) {
      for (const scheme of width === 1440 ? ["light", "dark"] : ["light"]) {
        const context = await browser.newContext({ baseURL: base.href, viewport: { width, height: compactHeights[width] ?? (width < 768 ? 812 : 900) },
          isMobile: width < 768, hasTouch: width < 768, locale: "ru-RU", timezoneId: "Asia/Tashkent", colorScheme: scheme });
        const page = await context.newPage();
        page.setDefaultTimeout(20000);
        page.setDefaultNavigationTimeout(60000);
        await authenticate(page, user, false);
        await page.evaluate(theme => { localStorage.setItem("glow-theme", theme); document.documentElement.dataset.theme = theme; }, scheme);

        // Низ страницы доступен (Т3-23): прокрутили до конца — последний элемент управления не закрыт кнопкой и панелью.
        for (const [name, path] of pages.filter(([name]) => !["quick", "stock-receive"].includes(name))) {
          await page.goto(path, { waitUntil: "domcontentloaded" });
          await page.waitForLoadState("networkidle");
          await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
          await page.waitForTimeout(300);
          const covered = await page.evaluate(() => {
            const items = [...document.querySelectorAll("main a, main button, main input, main summary")].filter(el => {
              const r = el.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight + 1 && !el.closest(".dock, .form-actions-dock, .visually-hidden")
                && getComputedStyle(el).visibility !== "hidden" && el.checkVisibility?.({ opacityProperty: true }) !== false;
            });
            const last = items.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
            if (!last) return null;
            const r = last.getBoundingClientRect();
            const top = document.elementFromPoint(r.left + r.width / 2, Math.min(r.top + r.height / 2, innerHeight - 2));
            return top && (last === top || last.contains(top) || top.contains(last)) ? null : `${last.textContent?.trim().slice(0, 30)} закрыт ${top?.className}`;
          });
          if (covered) failures.push(`${name} @${width}: низ страницы — ${covered}`);
        }

        // Ряд главных чисел карточки клиента: значение с единицей целиком, не закрыто соседней ячейкой и не срезано.
        for (const id of [client, busiest]) {
          await page.goto(`/cabinet/clients/${id}`, { waitUntil: "domcontentloaded" });
          await page.waitForLoadState("networkidle");
          const clipped = await page.evaluate(() => [...document.querySelectorAll(".cl-numbers > div")].flatMap((cell, i, all) => {
            const dd = cell.querySelector("dd");
            if (!dd) return [];
            const range = document.createRange(); range.selectNodeContents(dd);
            const text = range.getBoundingClientRect(), box = dd.getBoundingClientRect(), next = all[i + 1]?.getBoundingClientRect();
            const bad = dd.scrollWidth > dd.clientWidth + 1 || text.right > box.right + 1 || (next && next.top < box.bottom && next.left < text.right - 1);
            return bad ? [`«${dd.textContent.trim()}»`] : [];
          }));
          if (clipped.length) failures.push(`client @${width}: в ряду чисел обрезано ${clipped.join(", ")}`);
          // Слово-подсказка («Аванс»): знак «?» стоит после слова и не закрывает его (круг поверх слова — находка 23.11).
          const covered = await page.evaluate(() => [...document.querySelectorAll(".term-word")].flatMap(word => {
            const mark = getComputedStyle(word, "::after");
            return mark.content !== "none" && (mark.position === "absolute" || parseFloat(mark.width) > 24) ? [word.textContent.trim()] : [];
          }));
          if (covered.length) failures.push(`client @${width}: знак подсказки поверх слова ${covered.join(", ")}`);
        }

        // Клавиатура на телефоне (T2-13): пока фокус в поле, нижняя панель разделов не закрывает поле.
        if (width < 768) {
          await page.goto("/cabinet/clients", { waitUntil: "domcontentloaded" });
          await page.getByRole("searchbox").first().focus();
          const hidden = await page.evaluate(() => !matchMedia("(pointer: coarse)").matches || getComputedStyle(document.querySelector(".nav")).visibility === "hidden");
          if (!hidden) failures.push(`clients @${width}: при фокусе в поиске нижняя панель видна`);
        }

        for (const [name, path] of pages) {
          const open = async () => {
            const target = new URL(path, base);
            const current = new URL(page.url());
            await page.goto(target.href, { waitUntil: "domcontentloaded", timeout: 60000 });
            // Same-document hash navigation preserves open React sheets. Reset the page between independent probes.
            if (current.pathname === target.pathname && current.search === target.search && current.hash !== target.hash) {
              await page.reload({ waitUntil: "domcontentloaded", timeout: 60000 });
            }
            await page.waitForLoadState("networkidle");
            await page.waitForTimeout(400); // анимация появления блоков
          };
          await open();
          const sheetBefore = await page.locator(".sheet").count() > 0;
          const scope = sheetBefore ? ".sheet " : "";
          let triggers = await collect(page, scope, name, sheetBefore);
          for (let i = 0; i < triggers.length; i++) {
            const [kind, el] = triggers[i];
            if (!(await el.isVisible()) || await el.isDisabled().catch(() => false)) continue;
            await el.scrollIntoViewIfNeeded().catch(() => {});
            if (kind === "график") {
              const box = await el.boundingBox();
              if (!box) continue;
              await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5);
            } else if (kind === "клиент") {
              await el.fill("Ази");
            } else await el.click({ force: kind === "список" });
            if (kind === "окно") await page.locator(".sheet:visible").last().waitFor({ timeout: 5000 }).catch(() => {});
            await page.waitForTimeout(260);
            const result = await inspect(page, sheetBefore);
            const label = `${name} @${width}${scheme === "dark" ? " тёмная" : ""} · ${kind} ${i + 1}`;
            if (!result.found) { if (kind !== "график") failures.push(`${label}: окно не открылось`); }
            else {
              checked++;
              if (result.problems.length) failures.push(`${label} (${result.kind}): ${result.problems.join("; ")}`);
              if (shots) await page.screenshot({ path: `${shots}/${name}-${width}${scheme === "dark" ? "-dark" : ""}-${kind}-${i + 1}.png` });
            }
            // Закрыть: Escape, иначе заново открыть экран.
            if (kind === "график") await page.mouse.move(2, 2);
            else await page.keyboard.press("Escape");
            await page.waitForTimeout(350);
            const stillOpen = await page.evaluate(({ selector, sheetBefore }) => {
              const old = sheetBefore ? [...document.querySelectorAll(".sheet")].slice(0, 1) : [];
              return [...document.querySelectorAll(selector)].filter(el => !old.includes(el) && el.getBoundingClientRect().width > 0).length;
            }, { selector: POPUP, sheetBefore });
            const sheetGone = sheetBefore && await page.locator(".sheet").count() === 0;
            if (stillOpen || sheetGone) {
              await open();
              triggers = await collect(page, scope, name, sheetBefore); // те же места в том же порядке
            }
          }
        }
        await context.close();
      }
    }
  } finally { await browser.close(); }

  const combinations = widths.length + Number(widths.includes(1440));
  assert.ok(checked >= 6 * combinations, `проверено слишком мало окон: ${checked}`);
  assert.deepEqual(failures, [], `Всплывающие окна перекрыты или за краем:\n${failures.join("\n")}`);
  console.log(`Всплывающие окна: ${checked} проверено в заданных размерах и темах — все сверху и целиком в экране; ряд чисел карточки и знак «?» не обрезаны.`);
}
