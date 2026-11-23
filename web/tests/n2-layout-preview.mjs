// Из web: node --env-file=.env.local tests/n2-layout-preview.mjs
// --current сохраняет рабочие флажки. Без него проверяются также кандидаты к включению K/F.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { constants, existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const web = fileURLToPath(new URL("../", import.meta.url));
const folder = await mkdtemp(join(tmpdir(), "glow-layout-preview-"));
const copy = join(folder, "web");
const current = process.argv.includes("--current");
const candidates = [
  "services", "servicePassport", "repeatVisit", "discounts", "courses", "visitNotes", "protocols", "timers", "plannedPrices",
  "stock2", "openVials", "stockForecast", "inventory", "suppliers", "batchReactions",
  "schedule", "capacity", "waitlist", "clientReliability", "courseBooking", "scheduleGaps", "workplaces", "calendar", "tomorrow",
  "retention", "templates", "followup", "referrals", "campaigns",
  "expenses", "profit", "incomeGoal", "forecast", "cashCheck", "installments", "paymentPromises", "marginAlerts", "usdPurchases", "bookingDeposits",
  "dayplan", "closeDay", "advisor", "pulse", "weekSummary", "notifications",
  "growthStart", "growthTools", "growthShare", "healthForm", "faceMap", "coursePhotos", "procedurePassport",
];

let server;
try {
  await mkdir(copy);
  for (const file of ["app", "components", "features", "lib", ...(existsSync(join(web, "public")) ? ["public"] : []), "next.config.ts", "tsconfig.json", "package.json", "node_modules"]) {
    await cp(join(web, file), join(copy, file), { recursive: true, mode: constants.COPYFILE_FICLONE, verbatimSymlinks: true });
  }
  await symlink(join(web, ".env.local"), join(copy, ".env.local"));
  await mkdir(join(folder, "docs"));
  await symlink(join(web, "../docs/demo-data"), join(folder, "docs/demo-data"));
  if (!current) {
    const registry = join(copy, "lib/features.ts");
    const source = await readFile(registry, "utf8");
    const marker = "} satisfies Record<string, Feature>;";
    assert.ok(source.includes(marker), "Изменился формат реестра функций");
    await writeFile(registry, source.replace(marker,
      marker + "\nfor (const key of " + JSON.stringify(candidates) + " as const) Object.assign(features[key], { ready: true });\n"));
  }

  const reserve = createServer().listen(0, "127.0.0.1");
  await once(reserve, "listening");
  const port = reserve.address().port;
  await new Promise(resolve => reserve.close(resolve));
  const url = "http://127.0.0.1:" + port;
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", String(port)],
    { cwd: copy, stdio: "ignore", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } });
  const deadline = Date.now() + 120000;
  while (!(await fetch(url + "/login", { signal: AbortSignal.timeout(8000) }).then(r => r.ok, () => false))) {
    assert.ok(server.exitCode === null && !server.signalCode && Date.now() < deadline, "Локальная копия не запустилась");
    await delay(500);
  }
  process.env.TEST_BASE_URL = url;
  process.env.N2_LAYOUT_CANDIDATES = current ? "0" : "1";
  const { audit, checkLayoutSuite } = await import("./n2-layout.mjs");
  if (current) {
    await checkLayoutSuite();
  } else {
    const { checkWorkingLayout } = await import("./n2-layout-working.mjs");
    await checkWorkingLayout(audit);
  }
} finally {
  if (server && server.exitCode === null && !server.signalCode) {
    const closed = once(server, "exit");
    server.kill("SIGTERM");
    await closed;
  }
  await rm(folder, { recursive: true, force: true });
}
