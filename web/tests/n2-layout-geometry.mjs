// Геометрия стража. Данные синтетические, сервер и кабинет не нужны.
import assert from "node:assert/strict";
import { browserForTest } from "./local.mjs";
import { audit } from "./n2-layout.mjs";

const browser = await browserForTest();
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  await page.setContent(`<style>
    * {box-sizing:border-box} body {color:black;background:white;margin:0;font:16px/1.2 sans-serif}
    button {width:44px;height:44px} #strip {width:100px;overflow:auto;white-space:nowrap}
    #neighbor {position:absolute;left:160px;top:60px} #inside {display:inline-block;margin-left:160px}
  </style>
  <div role="grid"><div role="row"><span role="gridcell"><button>1</button></span><span role="gridcell"><button>2</button></span></div></div>
  <div id="strip"><button id="inside">Три</button></div><button id="neighbor">Тут</button>`);
  const check = () => page.evaluate(audit, { touch: true, scope: null });
  assert.deepEqual(await check(), [], "Соседние ячейки и прокручиваемый ряд");
  await page.locator("#strip").evaluate(el => { el.style.overflow = "visible"; });
  assert.ok((await check()).some(p => p.kind === "Кнопки наезжают"), "Видимое пересечение обязательно обнаруживается");
  await page.locator('[role="gridcell"] button').last().evaluate(el => { el.style.transform = "translateX(-8px)"; });
  assert.ok((await check()).some(p => p.kind === "Кнопки наезжают" && p.text.includes("«1»")), "Ячейки не могут перекрываться");
  await page.locator('[role="gridcell"] button').first().evaluate(el => { el.style.width = "20px"; });
  assert.ok((await check()).some(p => p.kind === "Мелкая цель"), "Размер ячейки остаётся обязательным");
  await page.setContent(`<nav class="seg"><button style="width:60px;height:44px">День</button><button
    style="width:60px;height:44px;transform:translateX(-12px)">Неделя</button></nav>`);
  assert.ok((await check()).some(p => p.kind === "Кнопки наезжают"), "Даже в группе видимые кнопки не перекрываются");
  console.log("Геометрия стража: прокрутка, пересечение и размер целей проверены.");
} finally { await browser.close(); }
