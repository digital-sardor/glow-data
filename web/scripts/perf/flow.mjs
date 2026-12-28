// Opening the dashboard can post expenses. Never use a shared demo for a read-only run.
// Output contains only labels and timing/size counters, never cookies or URLs.
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { withAdminBrowser } from "../../tests/n3-admin-browser-fixture.mjs";
const cloud=process.argv.includes("--cloud"), admin=process.argv.includes("--admin");
if(cloud) throw new Error("На общем демо возможны проводки. Используйте выделенную локальную базу.");
const site=cloud?"https://glow-data-test.vercel.app":process.env.TEST_BASE_URL||"http://127.0.0.1:3400";
const mobile=process.env.TEST_BROWSER==="webkit";
const rounds=Number(process.env.PERF_ROUNDS||5);
assert.ok(rounds>=1 && rounds<=15 && Number.isInteger(rounds));
assert.ok(!admin||!cloud);
assert.ok(cloud||new URL(site).hostname==="127.0.0.1");
const sections=[
 ["today","", ".agenda-toolbar"],["clients","/clients",".cl-rows"],
 ["stock","/stock",".st-root"],["finances","/finances",".kpi-block"],
 ["analytics","/analytics",".an-answers"],["settings","/settings","h1"],
 ["retention","/retention",'[aria-label="Причина"]'],["pro","/pro","h1"],
 ["services","/settings/services","h1"],["growth","/growth","h1"]
];
const panel=["","cabinets","sales","billing","inbox","product","system","log","search"].map(s=>[s||"overview",s?"/"+s:"","h1"]);
async function benchmark(ctx,routes){
 const page=await ctx.newPage();
 const errors=[];
 page.on("pageerror",e=>errors.push(e.name));
 page.setDefaultTimeout(20000);
 const root=admin?"/admin":"/cabinet";
 if(!admin){
   await page.goto("/login",{waitUntil:"networkidle"});
   assert.equal(new URL(page.url()).origin,site);
   await page.locator("#email").fill(process.env.DEMO_CABINET_EMAIL);
   await page.locator("#password").fill(process.env.DEMO_CABINET_PASSWORD);
   await page.getByRole("button",{name:"Войти",exact:true}).click();
   await page.waitForURL(u=>u.pathname==="/cabinet");
   await page.waitForLoadState("networkidle");
 }
 for(let round=0;round<=rounds;round++){
   for(const [label,path,selector] of routes){
     const url=root+path;
     const r=await page.goto(url,{waitUntil:"domcontentloaded"});
     assert.ok(r.ok()&&new URL(page.url()).pathname===url,label);
     await page.locator(selector).first().waitFor();
     await page.waitForLoadState("load");
     const sample=await page.evaluate(()=>{
       const n=performance.getEntriesByType("navigation")[0];
       return {ttfb:Math.round(n.responseStart),finalHeaders:n.finalResponseHeadersStart>0?Math.round(n.finalResponseHeadersStart):null,end:Math.round(n.responseEnd),dcl:Math.round(n.domContentLoadedEventEnd),
        load:Math.round(n.loadEventEnd),html:n.decodedBodySize,wire:n.encodedBodySize,
        nodes:document.querySelectorAll("*").length};
     });
     console.log(JSON.stringify({label,round,...sample}));
     if(round===0&&label==="clients"){
       const link=await page.locator("a.cl-row").first().getAttribute("href");
       assert.ok(link.startsWith("/cabinet/clients/"));
       routes.push(["client",link.slice(root.length).split("?")[0],"#tab-history"]);
     }
     if(round===0&&label==="today"){
       const link=await page.locator('a.appt[href*="/appointments/"]').first().getAttribute("href",{timeout:1000}).catch(()=>null);
       if(link)routes.push(["visit",link.slice(root.length).split("?")[0],"h1"]);
     }
   }
 }
 if(!admin){
   await page.goto(root,{waitUntil:"networkidle"});
   for(let round=0;round<=rounds;round++) for(const [label,path,selector] of [...sections.slice(1,5),sections[0]]){
     const link=page.locator('.nav a[href="'+root+path+'"]:visible').first();
     await link.waitFor();
     await page.evaluate(sel=>{
       window.__ms=null;
       document.addEventListener("click",()=>{
         const start=performance.now();
         const tick=()=>{if(document.querySelector(sel)?.getClientRects().length)window.__ms=Math.round(performance.now()-start);else requestAnimationFrame(tick)};
         requestAnimationFrame(tick);
       },{once:true,capture:true});
     },selector);
     if(mobile)await link.tap();else await link.click();
     await page.waitForFunction(()=>window.__ms!==null);
     console.log(JSON.stringify({label:"nav-"+label,round,ms:await page.evaluate(()=>window.__ms)}));
     await page.waitForTimeout(400);
   }
 }
 assert.deepEqual(errors,[]);
}
if(admin)await withAdminBrowser(async({context})=>benchmark(await context(1093),panel));
else{
 const b=mobile?await webkit.launch():await chromium.launch({channel:"chrome"});
 try{await benchmark(await b.newContext({baseURL:site,...(await import("../../tests/local.mjs")).localTLS(new URL(site)),viewport:mobile?{width:402,height:874}:{width:1728,height:1117},isMobile:mobile,hasTouch:mobile,timezoneId:"Asia/Tashkent",locale:"ru-RU"}),sections)}
 finally{await b.close()}
}
