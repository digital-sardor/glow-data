import { localTLS } from "./local.mjs";
import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { maintenance, localPanel } from "../scripts/admin-local.mjs";
import { browserForTest } from "./local.mjs";
const digest = (v) => createHash("sha256").update(v).digest("hex");
export async function withAdminBrowser(work, fixture) {
  const base = fixture?.base ?? new URL(process.env.ADMIN_TEST_BASE || process.env.TEST_BASE_URL || "http://127.0.0.1:3000");
  assert.ok(["127.0.0.1", "localhost"].includes(base.hostname));
  const root = fixture ? null : maintenance(),
    panel = fixture?.owner ?? localPanel(),
    token = randomBytes(32).toString("hex");
  const email = "ab-" + randomUUID() + "@example.test",
    invite = randomUUID();
  let browser;
  try {
    if (fixture) {
      fixture.fixture("select admin.issue_setup('" + email + "','" + digest(invite) + "')");
      const [r] = await panel`select admin.setup(${digest(invite)},${digest(randomUUID())},${digest(token)}) ok`;
      assert.equal(r.ok, true);
    } else {
      // Для просмотра экранов создаём временную тестовую пару в одной транзакции.
      // Настоящий вход проверяет n3-admin-auth. Снимки экрана не заполняют журнал событиями установки пароля.
      await root`with account as (insert into admin.owners(email) values(${email}) returning id)
        insert into admin.sessions(digest,owner_id,expires_at) select ${digest(token)},id,now()+interval '30 minutes' from account`;
    }
    browser = await browserForTest();
    async function context(width, theme = "light") {
      const ctx = await browser.newContext({
        baseURL:base.href, ...localTLS(base),
        viewport: { width, height: ({1093:540, 1720:926, 390:750})[width] ?? (width < 800 ? 812 : 900) },
        deviceScaleFactor: width === 1093 ? 1.25 : 1,
        hasTouch: width < 1024,
        isMobile: width < 1024,
        locale: "ru-RU",
        timezoneId: "Asia/Tashkent",
        reducedMotion: "reduce",
        colorScheme: theme,
      });
      await ctx.addInitScript(({ origin, theme }) => {
        if (location.origin === origin) localStorage.setItem("glow-theme", theme);
      }, { origin: base.origin, theme });
      await ctx.addCookies([
        {
          name: "glow_owner_session",
          value: token,
          domain: base.hostname,
          path: "/admin",
          httpOnly: true,
          sameSite: "Strict",
        },
      ]);
      return ctx;
    }
    const report = (name, id = null) =>
      panel.begin(async (tx) => {
        await tx`select set_config('admin.session_digest',${digest(token)},true)`;
        const [row] = await tx`select admin.report(${name},${id}) result`;
        return row.result;
      });
    await work({ context, report, email, root });
  } finally {
    await browser?.close();
    if (root) await root`delete from admin.owners where email=${email}`;
    if (!fixture) await Promise.all([root.end(), panel.end()]);
  }
}
