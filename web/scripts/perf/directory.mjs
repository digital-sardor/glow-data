import {median} from "./statistics.mjs";
import assert from "node:assert/strict";
import { withTestCabinet } from "../../tests/helpers/n2-cabinet.mjs";
import { authenticate,base,browserForTest } from "../../tests/local.mjs";

const browser=await browserForTest();
const repeats=Number(process.env.DIRECTORY_ROUNDS || 30);
assert.ok(Number.isInteger(repeats)&&repeats>=1&&repeats<=50);
const stats=s=>{s.sort((a,b)=>a-b);return {median:median(s),p95:s[Math.ceil(.95*s.length)-1]}};
try {
  for(const count of [150,2000,10000]){
    await withTestCabinet("scale",async user=>{
      const plan=await user.inCabinet(async sql=>{
        await sql`insert into glow.clients(name,source,tags) select 'Учебный '||to_char(n,'FM00000'),'Источник '||(n%5),array['Тест'] from generate_series(1,${count}::int) n`;
        const [row]=await sql`explain (analyze,buffers,format json) select * from glow.client_directory(true)`;
        const p=row["QUERY PLAN"][0];
        return {rows:p.Plan["Actual Rows"],time:p["Execution Time"],reads:p.Plan["Shared Hit Blocks"]};
      });
      const p=await browser.newPage({baseURL:base.href});
      await authenticate(p,user,false);
      for(const port of [process.env.PERF_BASELINE_PORT,base.port].filter(Boolean)){
        assert.match(port,/^\d+$/);
        const url=new URL("/api/clients/page",base);url.port=port;
        const series={first:[],next:[],search:[],table:[],name:[],latin:[],reverse:[]};
        for(let i=0;i<=repeats;i++){
          let revision,ids;
          for(const [action,key] of [["first",""],["next",""],["search","q=00015"],["table","view=table"],["name","q=Учебный"],["latin","q=Uchebniy"],["reverse","sort=name&dir=desc"]]){
            const start=performance.now();
            const response=await p.request.post(url.href,{data:{key,...action==="next"?{offset:50,revision}:{}}});
            assert.equal(response.status(),200);
            const data=await response.json();
            if(i)series[action].push(Math.round(performance.now()-start));
            await response.dispose();
            assert.equal(data.total,action==="search"?1:count,action);
            if(action==="reverse")assert.equal(data.rows[0][1],"Учебный "+String(count).padStart(5,"0"));
            if(action==="first"){revision=data.revision;ids=new Set(data.rows.map(r=>r[0]))}
            if(action==="next"){assert.ok(data.append);assert.ok(data.rows.every(r=>!ids.has(r[0])))}
          }
        }
        console.log(JSON.stringify({count,port,repeats,plan,...Object.fromEntries(Object.entries(series).map(([k,s])=>[k,stats(s)]))}));
      }
      await p.close();
    });
  }
}finally{await browser.close()}
