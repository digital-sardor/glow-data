// Two sessions issue more parallel document requests than the five DB connections.
import assert from "node:assert/strict";
import { authenticate, browserForTest, mobileContext } from "../../tests/local.mjs";
import { withTestCabinet } from "../../tests/helpers/n2-cabinet.mjs";

await withTestCabinet("parallel-a", first => withTestCabinet("parallel-b", async second => {
  const browser = await browserForTest();
  try {
    const sessions = await Promise.all([first, second].map(async (user, index) => {
      const name = "Учебная карточка " + user.id;
      await user.inCabinet(sql => sql`insert into glow.clients (name) values (${name})`);
      const context = await mobileContext(browser);
      await authenticate(await context.newPage(), user, false);
      return { context, name, index };
    }));
    const start = performance.now();
    await Promise.all(Array.from({ length: 12 }, async (_, i) => {
      const { context, name, index } = sessions[i % 2];
      const response = await context.request.get("/cabinet/clients");
      assert.equal(response.status(), 200);
      const html = await response.text();
      assert.ok(html.includes(name) && !html.includes(sessions[1 - index].name));
      await response.dispose();
    }));
    console.log("12 параллельных открытий в двух кабинетах, все списки свои:", Math.round(performance.now() - start), "мс.");
  } finally { await browser.close(); }
}));
