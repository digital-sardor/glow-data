import assert from "node:assert/strict";
import { authenticate } from "../local.mjs";
import { withTestCabinet } from "./n2-cabinet.mjs";

export async function checkPhotos({ page, user, f, layouts, panel, preview }) {
  const editor = "/cabinet/settings/services?service=" + f.service;
  const appointment = "/cabinet/appointments/" + f.apt,
    card = "/cabinet/clients/" + f.client;
  const show = "/medical/show/" + f.client + "?course=" + f.plan;
  await page.goto(editor);
  if (!(await page.locator("#medical-angles").count())) {
    assert.ok(!preview, "Флажок фото должен быть открыт в проверочной копии");
    assert.equal((await page.goto(show)).status(), 404);
    return;
  }
  const angles = await panel(page, "medical-angles");
  await angles.getByLabel("Какие ракурсы снять").fill("Анфас");
  await angles.getByRole("button", { name: "Сохранить ракурсы" }).click();
  await page.waitForURL((url) => url.hash === "#medical-angles");
  await layouts(page, "#medical-angles", "angles");

  await page.goto("/cabinet/appointments/" + f.prior);
  const old = await panel(page, "medical-camera");
  await old.getByLabel("Выбрать готовый кадр").setInputFiles("tests/fixtures/demo-photo.png");
  await old.getByText("Кадр сохранён · Анфас").waitFor();

  await page.waitForLoadState("networkidle"); // Дождаться обновления карточки после загрузки.
  await page.goto(appointment);
  await page.locator("#finish").getByRole("button", { name: "Завершить", exact: true }).click();
  await page.getByText("Для этой услуги добавьте фото: Анфас.").waitFor();
  assert.equal(
    (await user.inCabinet((sql) => sql`select id from glow.visits where appointment_id=${f.apt}`)).length,
    0,
  );

  const camera = await panel(page, "medical-camera");
  // Тестовый поток с холста; физическая камера не открывается.
  await page.evaluate(() => {
    window.testCameraStream = null;
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: async () => {
        const c = document.createElement("canvas");
        c.width = 240;
        c.height = 320;
        const ctx = c.getContext("2d");
        let frame = 0;
        const draw = () => {
          ctx.fillStyle = "#718793";
          ctx.fillRect(0, 0, 240, 320);
          ctx.fillStyle = "#364754";
          ctx.fillRect(70 + (frame++ % 2), 80, 100, 110);
        };
        draw();
        const s = c.captureStream(10);
        window.testCameraStream = s;
        const timer = setInterval(() => {
          if (s.getVideoTracks()[0].readyState === "ended") clearInterval(timer);
          else draw();
        }, 100);
        return s;
      },
    });
  });
  await camera.getByRole("button", { name: "Открыть камеру" }).click();
  await camera.getByAltText("Прошлый кадр этого ракурса").waitFor();
  await page.waitForFunction(() => document.querySelector(".medical-camera video")?.videoWidth > 0);
  await camera.getByLabel("Видимость прошлого кадра").fill("60");
  assert.equal(
    await camera.getByAltText("Прошлый кадр этого ракурса").evaluate((el) => el.style.opacity),
    "0.6",
  );
  await layouts(page, "#medical-camera", "camera");
  await camera.getByRole("button", { name: "Сохранить кадр" }).click();
  await camera.getByText("Кадр сохранён · Анфас").waitFor();
  await camera.getByRole("button", { name: "Закрыть камеру" }).click();
  assert.equal(await page.evaluate(() => window.testCameraStream.getTracks()[0].readyState), "ended");
  await page.locator("#finish").getByRole("button", { name: "Завершить", exact: true }).click();
  await page.getByRole("heading", { name: "Приём завершён" }).waitFor();

  await page.goto(card);
  const progress = await panel(page, "medical-progress");
  await progress.locator("summary").filter({ hasText: "Тестовый курс" }).click();
  await progress.getByText("Процедура 2", { exact: true }).waitFor();
  await layouts(page, "#medical-progress", "course");
  const next = page.waitForEvent("popup");
  await progress.getByRole("link", { name: "Показать клиентке" }).click();
  const tab = await next;
  try {
    await tab.getByRole("heading", { name: "Сравнение снимков" }).waitFor();
    await tab.waitForFunction(
      () =>
        [...document.querySelectorAll("main img")].length === 2 &&
        [...document.querySelectorAll("main img")].every((i) => i.naturalWidth > 0),
    );
    assert.equal(await tab.locator("nav").count(), 0);
    assert.doesNotMatch(
      await tab.locator("body").innerText(),
      /Отметка специалиста|Тестовая запись об аллергии/,
    );
    const img = await tab.locator("main img").first().getAttribute("src");
    const signed = await tab.request.get(img, { maxRedirects: 0 });
    assert.equal(signed.status(), 307);
    assert.match(signed.headers().location, /expires=\d+&signature=/);
    assert.equal((await tab.request.get(signed.headers().location)).status(), 200);
    await layouts(tab, "main", "show");
    await tab.getByRole("button", { name: "Завершить показ" }).click();
    await tab.getByRole("button", { name: "Продолжить показ" }).click();
    assert.equal(new URL(tab.url()).pathname, "/medical/show/" + f.client);
    await tab.evaluate(() => history.back());
    await tab.getByRole("dialog", { name: "Завершить показ?" }).waitFor();
    await tab.getByRole("button", { name: "Вернуться в карточку" }).click();
    await tab.waitForURL((u) => u.pathname === card);
    await withTestCabinet("medical-viewer", async (other) => {
      const isolated = await page.context().browser().newPage({ baseURL: page.url() });
      try {
        const guest = await isolated.goto(show);
        assert.equal(new URL(guest.url()).pathname, "/login");
        await authenticate(isolated, other, false);
        const r = await isolated.goto(show);
        assert.equal(r.status(), 404);
        assert.equal((await isolated.request.get(signed.headers().location)).status(), 404);
      } finally {
        await isolated.close();
      }
    });
  } finally {
    await tab.close();
  }
  console.log(
    "Фото: обязательный ракурс, камера с прошлым кадром, курс, подтверждение выхода и закрытая выдача прошли.",
  );
}
