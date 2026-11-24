// Те же страницы на одном временном кабинете G. Пароль передаётся только дочернему процессу.
import { execFileSync } from "node:child_process";
import { seedBenchmarkCabinet } from "../benchmark-demo-cabinet.mjs";
import { withTestCabinet } from "../../tests/helpers/n2-cabinet.mjs";

await withTestCabinet("perf-large", async user => {
  await seedBenchmarkCabinet(user.inCabinet);
  const env = { ...process.env, DEMO_CABINET_EMAIL: user.email, DEMO_CABINET_PASSWORD: user.password };
  for (const script of ["tables", "pages", "db"]) {
    console.log("### " + script);
    execFileSync(process.execPath, ["scripts/perf/" + script + ".mjs"], { env, stdio: "inherit" });
  }
});
