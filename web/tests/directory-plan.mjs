import { readFileSync } from "node:fs";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import assert from "node:assert/strict";

// Тот же параметризованный запрос, фиктивное время и значения параметров не попадают в лог.
const source=readFileSync(new URL("../lib/directory-sql.ts",import.meta.url),"utf8");
const sqlText=source.split("const [win]=await sql<Window[]>`")[1].split("`;")[0];
const vars={active:true,day:"2026-12-14",key:"",previous:"",offset:0,PAGE_SIZE:50,selecting:false};
const args=[];
const statement=sqlText.replace(/\$\{([^}]+)\}/g,(_,v)=>{
  const fragments={searchFields:"",match:"true",orderBy:'name collate "ru-x-icu",id'};
  if(Object.hasOwn(fragments,v))return fragments[v];
  assert.ok(Object.hasOwn(vars,v),v);
  args.push(vars[v]);return "$"+args.length;
});
await withTestCabinet("directory-plan",async user=>{
 await user.inCabinet(async sql=>{
  await sql`insert into glow.clients(name) select 'Учебная запись '||i from generate_series(1,2000) i`;
  for(const mode of ["on","off"]){
    await sql`select set_config('enable_nestloop',${mode},true),set_config('jit','off',true)`;
    const [report]=await sql.unsafe("explain(analyze,buffers,format json) "+statement,args);
    function walk(node){
      if(node["Actual Total Time"]*node["Actual Loops"]>5)console.log(mode,node["Node Type"],node["Relation Name"]??node["CTE Name"]??"",node["Actual Rows"],node["Actual Loops"],node["Actual Total Time"],node["Rows Removed by Join Filter"]??"");
      node.Plans?.forEach(walk);
    }
    walk(report["QUERY PLAN"][0].Plan);
  }
 });
});
