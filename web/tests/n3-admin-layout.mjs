import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { withAdminBrowser } from "./n3-admin-browser-fixture.mjs";
import { compactHeights } from "./helpers/layout-heights.mjs";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";

export async function checkAdminLayout(check, pathsToCheck) {
  const auditPage = check ?? (await import("./n2-layout.mjs")).audit;
  const problems = [];
  let checked = 0;
  const widths = (process.env.N2_LAYOUT_WIDTHS || "375,440,768,1440").split(",").map(Number);
  const themes = (process.env.N2_LAYOUT_THEMES || "light,dark").split(",");
  await withTestCabinet("ab-layout", async (user) =>
    withAdminBrowser(async ({ context, report, root }) => {
      const rows = await report("cabinets");
      const card = rows.find((c) => c.panel_kind === "training" && c.cabinet_title && c.visits > 0) ?? rows[0];
      if (!card) {
        // Fresh local databases have no admin:demo. Expose this fixture only until withTestCabinet removes it.
        await root`update glow.cabinets set panel_kind='training' where id=${user.id} and panel_kind='internal'`;
        assert.equal((await report("cabinet", user.id))?.cabinet_id, user.id);
      }
      const lead = (await report("sales")).leads.find(item => item.contact.endsWith("@aa-demo.example.test"));
      const routes = {
        "/admin": "Обзор",
        "/admin/cabinets": "Кабинеты",
        ["/admin/cabinets/" + (card?.cabinet_id || user.id)]: "Активация",
        "/admin/sales": "Продажи",
        "/admin/billing": "Оплаты и тарифы",
        "/admin/inbox": "Сообщения",
        "/admin/product": "Продукт",
        "/admin/system": "Система",
        "/admin/log": "Журнал",
        "/admin/search?q=мята": "Поиск по панели",
        ["/admin/billing/invoice/" + (card?.cabinet_id || user.id)]: "Счёт на оплату",
        ...(lead ? { ["/admin/sales/leads/" + lead.id]: lead.name } : {}),
      };
      const paths = pathsToCheck ?? (process.env.N2_LAYOUT_PATHS
        ? process.env.N2_LAYOUT_PATHS.split(",").map(p=>p.trim()).filter(p=>/^\/admin(?:[/?#]|$)/.test(p))
        : Object.keys(routes));
      for (const theme of themes)
        for (const width of widths) {
          const ctx = await context(width, theme),
            page = await ctx.newPage();
          if (compactHeights[width]) await page.setViewportSize({width, height: compactHeights[width]});
          for (const path of paths) {
            const res = await page.goto(path, { timeout: 90000, waitUntil: "domcontentloaded" });
            assert.ok(res?.ok(), path);
            assert.equal(new URL(page.url()).pathname, new URL(path, page.url()).pathname);
            await page.locator("h1").waitFor();
            if (routes[path]) await page.getByRole("heading", { name: routes[path], exact: true }).first().waitFor();
            await page.evaluate(() => document.fonts.ready);
            await page.waitForTimeout(150);
            assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), theme);
            const found = await page.evaluate(auditPage, {
              touch: width < 1024,
              viewportWidth: width,
              scope: process.env.N2_LAYOUT_SCOPE || null,
            });
            problems.push(...found.map((p) => ({ ...p, width, theme, path })));
            if (process.env.N2_LAYOUT_SHOTS) {
              await mkdir(process.env.N2_LAYOUT_SHOTS, { recursive: true });
              await page.screenshot({
                path: join(
                  process.env.N2_LAYOUT_SHOTS,
                  path.replace(/\W+/g, "-").slice(1) + "-" + width + "-" + theme + ".png",
                ),
              });
            }
            checked++;
          }
          console.log(width, theme, problems.filter((p) => p.width === width && p.theme === theme).length, "замечаний");
          await ctx.close();
        }
    }),
  );
  const report = join(tmpdir(), "n3-admin-layout-report.json");
  await writeFile(report, JSON.stringify(problems, null, 2));
  assert.ok(checked > 0);
  for (const p of [...new Map(problems.map((p) => [p.path + p.kind + p.where, p])).values()].slice(0, 35))
    console.log(p.path, p.kind, p.where, p.text);
  assert.equal(problems.length, 0, "Подробности: " + report);
  console.log("Страж панели:", checked, "проверок.");
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await checkAdminLayout();
