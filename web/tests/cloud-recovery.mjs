import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {randomBytes,randomUUID} from "node:crypto";
import {encode,decode,digest,inventory} from "../lib/recovery-format.ts";

const key=randomBytes(32),path="glow/v1/test.enc",name=randomUUID();
const data=Buffer.from("synthetic photo");
const sections=["glow.clients","glow.photos","glow.visits","glow.charges","glow.payments","glow.stock_movements","admin.flags","admin.cabinet_notes","files","sequences"].map(section=>({section,payload:"[]"}));
sections[0].payload='[{"id":9007199254740993}]';
sections[1].payload=JSON.stringify([{object_key:name,byte_size:data.length,uploaded_at:"2026-12-16"}]);
sections[8].payload=JSON.stringify([{name,size:String(data.length)}]);
const snapshot={version:1,date:new Date().toISOString(),sections,files:[{sha256:digest(data),data:data.toString("base64")}]};
const bytes=encode(snapshot,key,path);
assert.deepEqual(decode(bytes,key,path),snapshot);
assert.throws(()=>decode(bytes,key,path+"2"));
assert.throws(()=>decode(bytes,randomBytes(32),path));
assert.throws(()=>decode(bytes.subarray(0,-1),key,path));
bytes[28]^=1;
assert.throws(()=>decode(bytes,key,path));
assert.throws(()=>inventory(sections.slice(1)));
snapshot.files[0].sha256=digest(Buffer.from("other"));
assert.throws(()=>decode(encode(snapshot,key,path),key,path));
sections[8].payload="[]";
assert.throws(()=>inventory(sections));
console.log("PASS encrypted snapshot, exact large integers, key/path binding, corrupted file, missing source");

// postgres.js serializes a string parameter for jsonb twice unless it is explicitly text.
assert.match(readFileSync(new URL("../app/api/ops/backup/route.ts",import.meta.url),"utf8"),/rehearse_v1\(\$\{payload\}::text::jsonb\)/);
