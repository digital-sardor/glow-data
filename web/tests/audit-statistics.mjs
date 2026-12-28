import {readFileSync} from "node:fs";
import {strict as assert} from "node:assert";
import {spawnSync} from "node:child_process";
import {median,checkBudget} from "../scripts/perf/statistics.mjs";

assert.equal(median([300,900,100,200]),250);
assert.equal(median([14,3,200]),14);
assert.equal(median([11,12]),11.5);
const separate=[];
for(const file of ["cabinets","directory","ramp","desktop-delivery","navigation"]){
  const script=readFileSync(new URL("../scripts/perf/"+file+".mjs",import.meta.url),"utf8");
  if(!/import\s*\{[^}]*\bmedian\b[^}]*\}\s*from\s*["']\.\/statistics\.mjs["']/.test(script) || !/\bmedian\(/.test(script))separate.push(file);
}
assert.deepEqual(separate,[],"Продолжительность во всех отчётах должна считаться одной функцией");
assert.throws(()=>median([]));
assert.throws(()=>checkBudget("",999999,{today:230000}),/today/);
checkBudget("",229999,{today:230000});
for(const name of ["region","flow"]){
  // This guard must run before launching a browser. No credentials passed.
  const r=spawnSync(process.execPath,["scripts/perf/"+name+".mjs","--cloud"],{env:{},encoding:"utf8"});
  assert.notEqual(r.status,0);
  assert.match(r.stderr,/локальную базу/);
}
console.log("PASS G10-03 G13-03 G13-05");
