import assert from "node:assert/strict";
import { authenticate, base, browserForTest, localTLS } from "./local.mjs";
import { withDemoCabinet } from "./helpers/n2-layout-fixture.mjs";

const browser = await browserForTest();
try {
  await withDemoCabinet("worker-navigation", async user => {
    for (const width of [402, 440]) {
      const ctx = await browser.newContext({
        baseURL: base.href, ...localTLS(base), isMobile: true, hasTouch: true,
        viewport: { width, height: width === 402 ? 874 : 956 },
      });
      try {
        const p = await ctx.newPage();
        const errors = [];
        p.on("pageerror", e => errors.push(e.name));
        p.setDefaultTimeout(12000);
        await p.addInitScript(failOnce => {
          const sw = navigator.serviceWorker;
          const register = sw.register.bind(sw);
          sw.register = (...args) => {
            const n = Number(sessionStorage.getItem("attempts")) + 1;
            sessionStorage.setItem("attempts", String(n));
            if (failOnce && n === 1) return Promise.reject(new DOMException("Interrupted","AbortError"));
            return register(...args);
          };
        }, width === 440);
        await authenticate(p, user, false);
        // Immediately replace the first document, as during an interrupted login.
        await p.reload({waitUntil:"domcontentloaded"});
        await p.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();
        if (width === 440) {
          // A cancelled unload leaves the old page visible without a pageshow.
          await p.evaluate(() => window.dispatchEvent(new Event("beforeunload", {cancelable:true})));
        }
        await p.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated");
        const expected = width === 440 ? 2 : 1;
        const attempts = () => p.evaluate(() => Number(sessionStorage.getItem("attempts")));
        assert.equal(await attempts(), expected, "Unexpected registrations across reload");
        await p.goto("/cabinet/clients",{waitUntil:"networkidle"});
        await p.locator(".cl-rows").first().waitFor();
        await p.waitForTimeout(1200);
        assert.equal(await attempts(), expected, "Active worker registered again");
        assert.deepEqual(errors, []);
        console.log("PASS", browser.browserType().name(), width, "reload, activation and reuse", expected);
      } finally { await ctx.close(); }
    }
  });
} finally { await browser.close(); }
