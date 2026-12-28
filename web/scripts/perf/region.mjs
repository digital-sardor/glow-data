// Dashboard and finance can post recurring expenses. Use a disposable local cabinet.
import assert from "node:assert/strict";
import {chromium,webkit} from "playwright";
const cloud=process.argv.includes("--cloud");
if(cloud) throw new Error("Переходы могут проводить расходы. Используйте выделенную локальную базу.");
const baseURL=cloud?"https://glow-data-test.vercel.app":process.env.TEST_BASE_URL??"http://127.0.0.1:3400";
assert.ok(cloud||new URL(baseURL).hostname==="127.0.0.1");
const phone=process.env.TEST_BROWSER==="webkit";
const rounds=Number(process.env.PERF_ROUNDS||5);
assert.ok(Number.isInteger(rounds)&&rounds>0&&rounds<=10);
const browser=phone?await webkit.launch():await chromium.launch({channel:"chrome"});
const routes=[["clients",".cl-row"],["stock",".st-card"],["finances",".kpi-block"],["analytics",".an-answers"],["",".agenda-toolbar"]];
const wait=Number(process.env.PERF_DWELL??2000);
const output=row=>console.log(JSON.stringify(row));
try {
 const p=await browser.newPage({baseURL,...(await import("../../tests/local.mjs")).localTLS(new URL(baseURL)),viewport:phone?{width:402,height:874}:{width:1728,height:1117},isMobile:phone,hasTouch:phone,locale:"ru-RU",timezoneId:"Asia/Tashkent"});
 p.setDefaultTimeout(30000);
 const errors=[];
 let requests=0,redirects=0,images=0,prefetch=0;
 const pops=new Set();
 const server=[];
 p.on("pageerror",e=>errors.push(e.name));
 p.on("response",r=>{
   const u=new URL(r.url());
   if(u.origin!==baseURL)return;
   if(r.status()>=400)errors.push(String(r.status()));
   if(u.searchParams.has("_rsc")){
     requests++;
     if(r.request().headers()["next-router-prefetch"])prefetch++;
     const pop=r.headers()["x-vercel-id"]?.split("::").filter(s=>/^[a-z]{3}\d$/.test(s)).join("-");
     if(pop)pops.add(pop);
   }
   if(u.pathname.startsWith("/api/records/photos/")){
     if(r.status()===307)redirects++;
     if(r.status()===200){
       images++;
       const timing=/access;dur=(\d+), file;dur=(\d+)/.exec(r.headers()["server-timing"]??"");
       if(timing)server.push({access:Number(timing[1]),file:Number(timing[2])});
     }
   }
 });
 await p.goto("/login",{waitUntil:"networkidle"});
 assert.equal(new URL(p.url()).origin,baseURL);
 await p.locator("#email").fill(process.env.DEMO_CABINET_EMAIL);
 await p.locator("#password").fill(process.env.DEMO_CABINET_PASSWORD);
 await p.getByRole("button",{name:"Войти",exact:true}).click();
 await p.waitForURL(u=>u.pathname==="/cabinet");
 await p.locator(".agenda-toolbar").first().waitFor();
 for(let round=0;round<=rounds;round++){
   for(const [name,selector] of routes){
     const path="/cabinet"+(name?"/"+name:"");
     const link=p.locator('.nav a[href="'+path+'"]:visible').first();
     if(!phone)await p.mouse.move(760,220);
     await p.waitForTimeout(wait);
     if(!phone&&wait>=500){await link.hover();await p.waitForTimeout(400)}
     await p.evaluate(({selector,path})=>{
       window.__run=null;
       document.addEventListener("click",()=>{
         const t=performance.now();
         function tick(){
          if(location.pathname===path && document.querySelector(selector)?.getClientRects().length){
            window.__run={ms:Math.round(performance.now()-t),t};
          }else requestAnimationFrame(tick);
         }
         requestAnimationFrame(tick);
       },{once:true,capture:true});
     },{selector,path});
     if(phone)await link.tap();else await link.click();
     await p.waitForFunction(()=>window.__run!==null);
     let photos=null,photoState="not-measured",loadedPhotos=null;
     const expectedPhotos=name==="clients"&&wait>=500?3:null;
     if(name==="clients"&&wait>=500){
       await p.waitForFunction(()=>[...document.querySelectorAll(".cl-row img")].filter(i=>i.naturalWidth>0&&i.getClientRects().length).length>=3,null,{timeout:6500}).then(()=>true,()=>false).then(async ok=>{if(ok)photos=await p.evaluate(()=>Math.round(performance.now()-window.__run.t))});
     }
     if(expectedPhotos){
       loadedPhotos=await p.evaluate(()=>[...document.querySelectorAll(".cl-row img")].filter(i=>i.naturalWidth>0&&i.getClientRects().length).length);
       photoState=photos===null?"timeout":"loaded";
       if(photoState==="timeout")errors.push("photos-timeout");
     }
     output({round,name:name||"today",ms:await p.evaluate(()=>window.__run.ms),photos,photoState,loadedPhotos,expectedPhotos});
   }
 }
 await p.waitForTimeout(1000);
 output({requests,prefetch,images,redirects,server,pops:[...pops],errors:errors.length});
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
