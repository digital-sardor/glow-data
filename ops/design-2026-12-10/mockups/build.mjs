// Собирает mockups.html: один файл со встроенным шрифтом и фото демо-кабинета (открывается на телефоне без сети).
// Запуск из корня репозитория: node ops/design-2026-12-10/mockups/build.mjs
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../..");
const tmp = mkdtempSync(join(tmpdir(), "glow-mock-"));
const face = name => {
  const out = join(tmp, name + ".jpg");
  execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "82", "-Z", "640", join(root, "docs/demo-data/photos", name + ".webp"), "--out", out], { stdio: "ignore" });
  return "data:image/jpeg;base64," + readFileSync(out).toString("base64");
};
let html = readFileSync(join(here, "template.html"), "utf8");
html = html.replace("{{font}}", readFileSync(join(root, "web/app/fonts/Manrope-Variable.ttf")).toString("base64"));
for (const name of new Set(html.match(/\{\{(face-[\w-]+)\}\}/g)?.map(m => m.slice(2, -2)) ?? [])) html = html.replaceAll(`{{${name}}}`, face(name));
writeFileSync(join(here, "mockups.html"), html);
console.log("mockups.html", Math.round(html.length / 1024), "КБ");
