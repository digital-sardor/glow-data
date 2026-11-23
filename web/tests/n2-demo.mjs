import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { HeadObjectCommand } from "@aws-sdk/client-s3";
import { localStorage } from "../scripts/local-s3.mjs";
import { credentials, query } from "./local.mjs";
import { disposeTestCabinet } from "./helpers/n2-cabinet.mjs";

const args = process.argv.slice(2);

async function testDemoData() {
  const { email, password } = credentials("n2-demo-data");
  const cwd = fileURLToPath(new URL("../", import.meta.url));
  const env = { ...process.env, DEMO_CABINET_EMAIL: email, DEMO_CABINET_PASSWORD: password };
  const run = (script, extra = []) => execFileSync(process.execPath, [`scripts/${script}.mjs`, ...extra],
    { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
  const findPhoto = id => query(`select object_key from glow.photos where cabinet_id = '${id}' order by id limit 1`);
  const cabinetId = () => query(`select cabinet_id from glow.accounts where email = '${email}'`);
  const { storage, bucket } = localStorage();
  const headPhoto = key => storage.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
  try {
    execFileSync(process.execPath, ["../docs/demo-data/generate.mjs", "--check"], { cwd, stdio: "pipe" });
    const loaded = run("load-demo-cabinet");
    assert.match(loaded, /Сошлись все \d+ проверок/);
    console.log(loaded.trim());
    const first = cabinetId();
    assert.match(first, /^[0-9a-f-]{36}$/);
    const firstPhoto = findPhoto(first);
    assert.equal((await headPhoto(firstPhoto)).ContentType, "image/webp");
    assert.match(run("load-demo-cabinet"), /уже есть/);
    assert.equal(cabinetId(), first);
    assert.match(run("load-demo-cabinet", ["--replace"]), /Сошлись все \d+ проверок/);
    const second = cabinetId();
    assert.notEqual(second, first);
    assert.equal((await headPhoto(findPhoto(second))).ContentType, "image/webp");
    await assert.rejects(() => headPhoto(firstPhoto), error => error.$metadata?.httpStatusCode === 404);
    assert.equal(query(`select count(*) from glow.clients where cabinet_id = '${first}'`), "0");
    assert.match(run("check-demo-cabinet"), /Сошлись все \d+ проверок/);

    if (args.includes("--layout")) {
      execFileSync(process.execPath, ["tests/n2-layout.mjs"], {
        cwd, stdio: "inherit", env: {
          ...env, N2_LAYOUT_CABINET: "1", N2_LAYOUT_WIDTHS: "375,1440", N2_LAYOUT_THEMES: "light,dark",
          N2_LAYOUT_PATHS: "/cabinet,/cabinet/clients,/cabinet/stock,/cabinet/finances,/cabinet/analytics",
        },
      });
    }

    query(`update glow.profit_goals set target_sum = target_sum + 1 where cabinet_id = '${cabinetId()}'`);
    const mismatch = () => execFileSync(process.execPath, ["scripts/check-demo-cabinet.mjs"],
      { cwd, env, encoding: "utf8", stdio: "pipe" });
    assert.throws(mismatch, error => error.status === 1 && error.stderr.includes("Цель месяца"));
    console.log("Независимая сверка обнаружила изменение суммы цели.");
  } finally {
    storage.destroy();
    await disposeTestCabinet(email);
    assert.equal(cabinetId(), "");
  }
}

if (!args.includes("--speed-only")) await testDemoData();
if (!args.includes("--data-only")) {
  const { benchmarkDemoCabinet } = await import("../scripts/benchmark-demo-cabinet.mjs");
  await benchmarkDemoCabinet({ explain: args.includes("--explain"), sqlOnly: args.includes("--sql-only") });
}
