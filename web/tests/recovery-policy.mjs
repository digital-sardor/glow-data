import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {makeThumbnail} from "../lib/photo-thumbnail.ts";
import {mirrorHealthy,requiresNewSnapshot} from "../lib/mirror-policy.ts";

const first=Date.parse("2026-12-16T22:00:00Z");
const ready={copies:1,age:5,nightAge:null,auditAge:1,auditOk:true,headroom:40000000};
assert.equal(mirrorHealthy(ready,first-1),true);
assert.equal(mirrorHealthy(ready,first),false);
assert.equal(mirrorHealthy({...ready,nightAge:3},first),true);
for(const bad of [{age:2160},{age:-1},{age:null},{copies:0},{nightAge:2160},{nightAge:-1}]){
  assert.equal(mirrorHealthy({...ready,nightAge:1,...bad},first),false);
}
assert.equal(requiresNewSnapshot(false,2*3600000),false);
assert.equal(requiresNewSnapshot(true,2*3600000),true);
assert.equal(requiresNewSnapshot(true,2000),false);
assert.equal(requiresNewSnapshot(false,13*3600000),true);
const sample=readFileSync(new URL("./fixtures/demo-photo.png",import.meta.url));
const thumb=(await makeThumbnail(sample,"image/png")).thumbnail;
for(const file of [sample,thumb]){
  const hash=createHash("sha256").update(file).digest("hex");
  assert.ok(readFileSync(new URL("../lib/cloud-mirror.ts",import.meta.url),"utf8").includes(hash));
}
console.log("PASS first night deadline, missing and stale copies, duplicate prevention and two fixture hashes");
