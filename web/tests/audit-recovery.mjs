import assert from "node:assert/strict";
import {test} from "node:test";
import {randomBytes,randomUUID} from "node:crypto";
import * as format from "../lib/recovery-format.ts";
import {mirrorHealthy} from "../lib/mirror-policy.ts";
import {spawnSync} from "node:child_process";
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

test("G12-01 · общий размер свыше 64 МиБ, повтор, пропажа части и старый формат",async()=>{
 const key=randomBytes(32);
 const entries=Array.from({length:9},()=>({name:randomUUID(),size:String(8*1024*1024)}));
 const sections=["glow.clients","glow.photos","glow.visits","glow.charges","glow.payments","glow.stock_movements","admin.flags","admin.cabinet_notes","files","sequences"].map(section=>({section,payload:section==='files'?JSON.stringify(entries):'[]'}));
 assert.equal(format.inventory(sections).length,9);
 const files=entries.map((_,i)=>{const bytes=randomBytes(8*1024*1024);return {sha256:format.digest(bytes),data:bytes.toString('base64')}});
 const store=new Map(),save=async(id,body)=>{if(!store.has(id))store.set(id,body);return store.get(id)};
 const src={version:1,date:'2026-12-26',sections,files};
 const first=await format.pack(src,key,'first',save);
 assert.ok(store.size>=2);
 const n=store.size;
 const second=await format.pack(src,key,'second',save);
 assert.equal(store.size,n);
 const read=async id=>store.get(id);
 const result=await format.unpack(second,key,'second',read);
 assert.deepEqual(result.files.map(f=>f.sha256),files.map(f=>f.sha256));
 const part=store.keys().next().value;
 store.delete(part);
 await assert.rejects(format.unpack(first,key,'first',read));
 const small={...src,sections:sections.map(v=>v.section==='files'?{...v,payload:JSON.stringify(entries.slice(0,1))}:v),files:files.slice(0,1)};
 assert.deepEqual(await format.unpack(format.encode(small,key,'old'),key,'old',read),small);
});
test("G12-03 · недавняя копия не заменяет контроль целостности",()=>{
 const sample={copies:3,age:10,nightAge:15,headroom:40000000};
 assert.equal(mirrorHealthy({...sample,auditOk:true,auditAge:5,headroom:10}),false);
 assert.equal(mirrorHealthy({...sample,auditOk:false,auditAge:1}),false);
 assert.equal(mirrorHealthy({...sample,auditOk:true,auditAge:721}),false);
 assert.equal(mirrorHealthy({...sample,auditOk:true,auditAge:5}),true);
});
test("G12-02 · пропуск расписания должен завершать проверку ошибкой",()=>{
 const dir=mkdtempSync(join(tmpdir(),'glow-cadence-'));
 try{
  writeFileSync(join(dir,'gh'),'#!/bin/sh\necho \'{"workflow_runs":[]}\'\n',{mode:0o700});
  const r=spawnSync(process.execPath,['scripts/check-schedule.mjs'],{env:{PATH:dir,GITHUB_REPOSITORY:'test/check'},encoding:'utf8'});
  assert.equal(r.status,1);
  assert.match(r.stdout,/::error/);
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test("Снимок v1 до миграции · отсутствующие поля, точность сумм и сохранение уже заполненных значений",async()=>{
  const key=randomBytes(32),bytes=Buffer.from("sample");
  const sections=["glow.clients","glow.photos","glow.visits","glow.charges","glow.payments","glow.stock_movements","admin.flags","admin.cabinet_notes","sequences"].map(section=>({section,payload:"[]"}));
  sections.push({section:"files",payload:JSON.stringify([{name:randomUUID(),size:String(bytes.length),type:null}])},
    {section:"glow.appointments",payload:'[{"id":"a","amount":9007199254740993},{"released_step_id":"known"}]'},
    {section:"glow.service_courses",payload:'[{"id":"b"},{"request_details":{"amount":9007199254740995}}]'});
  const snapshot={version:1,date:new Date().toISOString(),sections,files:[{sha256:format.digest(bytes),data:bytes.toString("base64")}]};
  const old=format.encode(snapshot,key,"legacy");
  const restored=await format.unpack(old,key,"legacy",async()=>assert.fail("В старой копии нет отдельных частей"));
  const rows=Object.fromEntries(restored.sections.map(s=>[s.section,s.payload]));
  assert.equal(JSON.parse(rows["glow.appointments"])[0].released_step_id,null);
  assert.equal(JSON.parse(rows["glow.service_courses"])[0].request_details,null);
  assert.match(rows["glow.appointments"],/9007199254740993/);
  assert.match(rows["glow.service_courses"],/9007199254740995/);
  assert.equal(JSON.parse(rows["glow.appointments"])[1].released_step_id,"known");
  assert.deepEqual(format.decode(old,key,"legacy"),snapshot);
});

test("Большая опись БД · индекс и все блоки сохраняют точный текст разделов",async()=>{
  const bytes=Buffer.from("tiny"),key=randomBytes(32);
  const sections=["glow.clients","glow.photos","glow.visits","glow.charges","glow.payments","glow.stock_movements","admin.flags","admin.cabinet_notes","sequences"].map(section=>({section,payload:"[]"}));
  sections.push({section:"files",payload:JSON.stringify([{name:randomUUID(),size:String(bytes.length),type:null}])});
  sections[0].payload='[{"sum":9007199254740993,"note":"'+'Карта 😀'.repeat(3400000)+'"}]';
  const src={version:1,date:new Date().toISOString(),sections,files:[{sha256:format.digest(bytes),data:bytes.toString("base64")}]};
  const blocks=new Map(),write=async(k,b)=>{if(!blocks.has(k))blocks.set(k,b);return blocks.get(k)};
  const root=await format.pack(src,key,"wide",write);
  const ids=format.chunkIds(root,key,"wide");
  assert.ok(ids.length>2,"Database sections must not stay in the photo index");
  assert.deepEqual(new Set(ids),new Set(blocks.keys()));
  const snapshot=await format.unpack(root,key,"wide",async k=>blocks.get(k));
  assert.ok(snapshot.sections.every((s,i)=>s.section===sections[i].section && s.payload===sections[i].payload));
  assert.equal(snapshot.sections.length,sections.length);
  const again=await format.pack(src,key,"again",write);
  assert.deepEqual(format.chunkIds(again,key,"again"),ids);
  for(const missing of new Set(ids))await assert.rejects(format.unpack(root,key,"wide",async k=>k===missing?null:blocks.get(k)));
});
