import {execFileSync} from "node:child_process";
import assert from "node:assert/strict";
const ref=process.env.GD_DR_REF;
assert.match(ref??"",/^[a-z]{20}$/);
assert.notEqual(ref,"omvegxoyyvfyorehybag");
assert.equal(new URL(process.env.GD_MIRROR_URL).username,"gd_mirror."+ref);
try{
  const raw=execFileSync('npx',['--yes','supabase@latest','db','query','--remote='+ref,'--file','../infra/recovery-isolation.sql','--yes','-o','json'],{encoding:"utf8",stdio:["ignore","pipe","pipe"],timeout:60000});
  const data=Object.values(JSON.parse(raw.slice(raw.indexOf("{"))).rows[0])[0];
  const {cabinets,matches,foreignPhotos,clientsSeen}=typeof data==="string"?JSON.parse(data):data;
  assert.ok(cabinets>=2&&matches===cabinets&&foreignPhotos===0&&clientsSeen>0);
  console.log(JSON.stringify({ok:true,cabinets,matches,foreignPhotos,clientsSeen}));
}catch(e){console.log("Fail",String(e.stderr).match(/ERROR: +[0-9A-Z]{5}/)?.[0]??e.name);process.exitCode=1}
