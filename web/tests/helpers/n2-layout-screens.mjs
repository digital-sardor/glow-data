// Каждое состояние имеет видимый признак: редирект, пустая страница или пропавшая вкладка провалят тест.
const modal = '[role="dialog"][aria-modal="true"]';
const form = (name, path, button) => ({
  name, path, selector: modal, scope: modal,
  prepare: button && (page => page.locator(button).filter({ visible: true }).first().click()),
});

const financePath = ids => "/cabinet/finances?p=custom&from=" + ids.to.slice(0, 7) + "-01&to=" + ids.to;

export function workingScreens(ids, tier, enabled) {
  const pro = tier === "pro";
  const client = "/cabinet/clients/" + ids.client;
  const catalog = "/cabinet/settings/services";
  const finance = financePath(ids);
  const analytics = "/cabinet/analytics?p=custom&from=" + ids.from + "&to=" + ids.to;
  const today = "/cabinet?day=" + ids.day;
  const view = (name, path, id) => ({ name: name + "-" + id, path: path + "?view=" + id, selector: '.cl-main[data-view="' + id + '"]' });
  const tab = (name, path, id) => ({ name: name + "-" + id, path: path + "#" + id, selector: "#panel-" + id + ":not([hidden])", expand: true });
  const analyticsTabs = ["months", "prices", "month-part", "week", "people", "services"].flatMap(id => {
    const chart = tab("analytics", analytics, id);
    const selector = "#panel-" + id + " .an-table-wrap:not([hidden])";
    return [chart, {
      name: chart.name + "-table", path: chart.path, selector,
      async prepare(page) {
        const panel = page.locator(chart.selector);
        await panel.getByRole("button", { name: "Таблица", exact: true }).click();
      },
    }];
  });
  return [
    { name: "login", path: "/login", selector: "form input[type=password]" },
    { name: "register", path: "/register", selector: "form input[type=password]" },
    { name: "welcome", path: "/welcome", selector: "#owner_name", expand: true },
    { name: "pro-overview", path: "/cabinet/pro", selector: 'h1:text-is("Что даёт Pro")', expand: true },
    { name: "settings", path: "/cabinet/settings", selector: "main h1", expand: true },
    { name: "settings-version", path: "/cabinet/settings#version", selector: '[data-tier="' + tier + '"][aria-checked="true"]' },
    { name: "today", path: today, selector: "#agreements", expand: true },
    { name: "week", path: today + "&view=week", selector: ".wk" },
    { name: "month", path: today + "&view=month", selector: ".ml" },
    form("quick-appointment", today + "#quick-appointment"),
    form("profile", today, '[aria-label="Профиль и настройки"]'),
    ...[["profile-edit", /Имя и кабинет/, "Имя и кабинет"], ["profile-exit", /^Выйти$/, "Выйти из Glow Data?"]].map(
      ([name, action, heading]) => ({
        ...form(name, today),
        selector: modal + ':has(h2:text-is("' + heading + '"))',
        async prepare(page) {
          await page.locator('[aria-label="Профиль и настройки"]').filter({ visible: true }).first().click();
          await page.getByRole("dialog", { name: "Профиль", exact: true }).getByRole("button", { name: action }).click();
        },
      })),
    ...["list", "gallery", ...(pro ? ["table", "board"] : [])].map(id => view("clients", "/cabinet/clients", id)),
    form("new-client", "/cabinet/clients#new-client"),
    form("client-filters", "/cabinet/clients", 'button[aria-label="Фильтры"]'),
    form("client-display", "/cabinet/clients", 'button[aria-label^="Вид:"]'),
    ...["overview", "history", "plan", "photos", "money"].map(id => tab("client", client, id)),
    { name: "photo", path: "/cabinet/photos/" + ids.photo, selector: ".pv img", scope: ".pv" },
    { name: "open-visit", path: "/cabinet/appointments/" + ids.open, selector: "#finish", expand: true },
    { name: "closed-visit", path: "/cabinet/appointments/" + ids.closed, selector: '[data-testid="received-now"]', expand: true },
    ...["products", "batches", "expiry", ...(pro ? ["moves"] : [])].map(id => ({ ...view("stock", "/cabinet/stock", id), expand: id === "products" })),
    form("stock-receive", "/cabinet/stock#receive"),
    { name: "finances", path: finance, selector: '[data-testid="compare-line"]', expand: true },
    { name: "finance-operations", path: finance + "&ops=1#operations", selector: '#operations h2:text-is("Все операции")' },
    form("finance-period", finance, "button.period-trigger"),
    ...(pro ? analyticsTabs
      : [{ name: "analytics-basic", path: analytics, selector: 'section h2:text-is("За последние 12 месяцев")', expand: true }]),
    { name: "services", path: catalog, selector: ".price-row", expand: true },
    { name: "new-service", path: catalog + "?service=new", selector: ".service-editor", expand: true },
    { name: "passport", path: catalog + "?service=" + ids.service, selector: ".service-editor", expand: true },
    { name: "retention", path: "/cabinet/retention", selector: pro ? '[aria-label="Причина"]' : ".pro-lock, .pro-more", expand: true },
    ...(pro ? [form("retention-message", "/cabinet/retention", 'button[aria-label^="Написать:"]')] : []),
  ].filter(screen => {
    if (["week", "month"].includes(screen.name)) return enabled.schedule;
    if (["services", "new-service", "passport"].includes(screen.name)) return enabled.services;
    if (screen.name.startsWith("retention")) return enabled.retention;
    return true;
  });
}

// У выключенной функции допустим 404 без видимой ссылки. Платный раздел
// может открываться по прямому адресу, даже когда на выбранный день нет подходящего действия.
export async function publishedModules(page, ids) {
  await page.goto("/cabinet?day=" + ids.day);
  await page.locator("#agreements").waitFor();
  const schedule = await page.locator(".schedule-views").count() > 0;
  const retentionLink = await page.locator('a[href="/cabinet/retention"]').count() > 0;
  await page.goto("/cabinet/settings#version");
  await page.locator('[data-tier="pro"][aria-checked="true"]').waitFor();
  const catalogLink = await page.locator('a[href="/cabinet/settings/services"]').count() > 0;
  const available = async (path, linked) => {
    const response = await page.request.get(path, { maxRedirects: 0 });
    if (response.status() === 200) return true;
    if (response.status() === 404 && !linked) return false;
    throw new Error("Не открылся раздел " + path + " (HTTP " + response.status() + ")");
  };
  const services = await available("/cabinet/settings/services", catalogLink);
  const retention = await available("/cabinet/retention", retentionLink);
  if (process.env.N2_LAYOUT_CANDIDATES === "1" && !(schedule && retention && services)) {
    throw new Error("На копии с кандидатами отсутствует вход в расписание, услуги или возврат");
  }
  return { schedule, retention, services };
}

// Третья волна появляется под флажками. Берём только входы, доступные данной версии.
// Объявленная рабочая ссылка всегда попадает в матрицу, даже если переход затем упадёт.
export async function additionalScreens(page, ids, enabled) {
  const routes = new Map();
  const links = async (path, selector) => {
    const response = await page.goto(path, { waitUntil: "load" });
    if (response?.status() !== 200 || new URL(page.url()).pathname !== path.split("?")[0]) {
      throw new Error("Не открылся источник списка экранов: " + path);
    }
    return page.locator(selector).evaluateAll(items => items.map(a => {
      const url = new URL(a.href);
      return url.pathname + url.search;
    }));
  };
  const growth = "/cabinet/growth";
  const settingsLinks = await links("/cabinet/settings", 'a[href^="/cabinet/growth"]');
  const groups = await page.locator('nav[aria-label="Группы настроек"] a[href^="#"]').evaluateAll(items =>
    items.map(link => link.hash.slice(1)));
  for (const id of groups.filter(id => id !== "version")) {
    routes.set(id, { name: id, path: "/cabinet/settings#" + id, selector: "#panel-" + id + ":not([hidden])", expand: true });
  }
  const today = "/cabinet?day=" + ids.day;
  await links(today, 'a[href^="/cabinet/growth"]');
  if (await page.locator('[href="#day-notifications"]').count()) {
    routes.set("notifications", form("notifications", today + "#day-notifications"));
  }
  if (await page.locator(".growth-search-trigger").count()) {
    routes.set("growth-search", form("growth-search", today, ".growth-search-trigger"));
  }
  await page.locator('[aria-label="Профиль и настройки"]').filter({ visible: true }).first().click();
  const profile = page.getByRole("dialog", { name: "Профиль", exact: true });
  await profile.waitFor();
  if (await profile.locator('a[href="/cabinet/growth"]').count()) settingsLinks.push(growth);
  if (settingsLinks.length) {
    const pages = new Set([growth, ...settingsLinks, ...await links(growth, 'a[href^="/cabinet/growth/"]')]);
    for (const path of pages) {
      const name = path.replace("/cabinet/", "").split("/").join("-");
      const poster = /\/(windows|price)$/.test(path);
      routes.set(name, { name, path, selector: poster ? ".growth-poster img" : "main h1", expand: true });
      if (path === growth + "/import") routes.set("growth-import-preview", {
        name: "growth-import-preview", path, selector: '[aria-label="Предпросмотр списка"]',
        async prepare(page) {
          const field = page.locator('textarea[name="contacts"]');
          const button = page.getByRole("button", { name: "Предпросмотр", exact: true });
          await field.fill(ids.sampleContacts);
          // Если WebKit успел заполнить серверный HTML до подключения обработчика,
          // повторяем только ввод текста. Запрос предпросмотра отправляется один раз.
          if (!await button.click({ trial: true, timeout: 1500 }).then(() => true, () => false)) {
            await field.fill("");
            await field.fill(ids.sampleContacts);
          }
          await button.click();
        },
      });
    }
  }
  for (const path of ["/cabinet/clients/" + ids.client, "/cabinet/appointments/" + ids.closed]) {
    const medical = await links(path, 'a[href^="/medical/"]');
    for (const path of medical) {
      const name = path.split("?")[0].replace(/\/[0-9a-f-]{36}/g, "").slice(1).replaceAll("/", "-");
      routes.set(name, { name, path, selector: "h1" });
      if (name === "medical-show") routes.set("medical-show-exit", {
        ...form("medical-show-exit", path),
        prepare: page => page.getByRole("button", { name: "Завершить показ", exact: true }).click(),
      });
    }
  }
  const tabGroups = [{ prefix: "finance", path: financePath(ids), ready: 'main [role="tablist"][aria-label="Разделы финансов"] [role="tab"]' }];
  if (enabled.retention) tabGroups.push({ prefix: "retention", path: "/cabinet/retention", ready: "main h1" });
  for (const group of tabGroups) {
    await links(group.path, 'a[href^="/cabinet/"]');
    await page.locator(group.ready).first().waitFor();
    const tabs = await page.locator('main [role="tab"][aria-controls]').evaluateAll(items =>
      items.map(el => ({ id: el.id.replace(/^tab-/, ""), panel: el.getAttribute("aria-controls") })));
    for (const tab of tabs) {
      const name = group.prefix + "-tab-" + tab.id;
      routes.set(name, { name, path: group.path + "#" + tab.id, selector: "#" + tab.panel + ":not([hidden])", expand: true });
    }
  }
  return [...routes.values()];
}
