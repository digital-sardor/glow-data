// Временная локальная копия полного учебного кабинета для измерения экранов.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { credentials, query } from "../local.mjs";
import { disposeTestCabinet } from "./n2-cabinet.mjs";
import { demoSnapshot } from "../../scripts/demo-cabinet-data.mjs";

const web = fileURLToPath(new URL("../../", import.meta.url));
const uuid = /^[a-f0-9-]{36}$/;

export async function withDemoCabinet(label, work) {
  assert.notEqual(process.env.DEMO_TARGET, "cloud", "Копии для тестов создаются только локально");
  const user = credentials("n2-" + label);
  try {
    execFileSync(process.execPath, ["scripts/load-demo-cabinet.mjs"], {
      cwd: web, env: { ...process.env, DEMO_CABINET_EMAIL: user.email, DEMO_CABINET_PASSWORD: user.password }, stdio: "pipe",
    });
    const id = query(`select cabinet_id from glow.accounts where email='${user.email}'`);
    assert.match(id, uuid);
    const snapshot = demoSnapshot(query(`select demo_as_of::text from glow.cabinets where id='${id}'`));
    return await work(user, id, snapshot);
  } finally {
    await disposeTestCabinet(user.email);
  }
}

export function withLayoutCabinet(work) {
  return withDemoCabinet("layout", async (user, id, { data }) => {
    const ids = JSON.parse(query(`select json_build_object(
      'client',(select id from glow.clients where cabinet_id='${id}' and name='Дилноза Юсупова'),
      'photo',(select id from glow.photos where cabinet_id='${id}' and uploaded_at is not null limit 1),
      'service',(select service_id from glow.service_passports where cabinet_id='${id}' and norm_milli>0 limit 1),
      'closed',(select appointment_id from glow.visits where cabinet_id='${id}' order by visited_on desc limit 1),
      'open',(select a.id from glow.appointments a where a.cabinet_id='${id}' and not exists
        (select 1 from glow.visits v where v.cabinet_id=a.cabinet_id and v.appointment_id=a.id) order by a.scheduled_on limit 1))`));
    for (const value of Object.values(ids)) assert.match(value, uuid);
    const sampleContacts = data.clients.filter(c => c.phone).slice(0, 2).map(c => c.name + " " + c.phone).join("\n");
    await work(user, id, { ...ids, sampleContacts, day: data.meta.scenarioDay, from: data.meta.period.from, to: data.meta.today });
  });
}
