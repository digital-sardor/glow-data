import assert from "node:assert/strict";
import {authenticate,base,browserForTest,localTLS} from "./local.mjs";
import {withTestCabinet} from "./helpers/n2-cabinet.mjs";

const b=await browserForTest();
const entry="/cabinet#quick-appointment";
async function inspect(p,change){
  return p.evaluate(async action=>{
    const db=await new Promise((ok,fail)=>{
      const r=indexedDB.open("glow-drafts");r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);
    });
    const tx=db.transaction("pending","readwrite"),store=tx.objectStore("pending");
    let n=0;
    const read=store.openCursor();
    read.onsuccess=()=>{
      const c=read.result;
      if(!c)return;
      const v=c.value;
      if(!(v.ciphertext instanceof ArrayBuffer) || Object.keys(v).some(k=>!["iv","ciphertext","expires"].includes(k)))throw Error("unexpected fields");
      if(action==="expired")v.expires=1;
      if(action==="broken")new Uint8Array(v.ciphertext)[0]^=1;
      if(action)c.update(v);
      n++;
      c.continue();
    };
    await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onabort=fail});
    db.close();
    return n;
  },change);
}
try{
 await withTestCabinet("vault",async user=>{
   const ctx=await b.newContext({baseURL:base.href,...localTLS(base),viewport:{width:402,height:874},hasTouch:true,isMobile:true});
   const p=await ctx.newPage();
   p.setDefaultTimeout(9000);
   await authenticate(p,user,false);
   const sheet=p.getByRole("dialog",{name:"Записать клиента"});
   const input=sheet.getByRole("combobox",{name:"Клиент",exact:true});
   const save=async()=>{
     await input.fill("Учебный черновик");
     await sheet.locator('[data-draft-state="saved"]').waitFor();
   };
   await p.goto(entry,{waitUntil:"networkidle"});
   await save();
   assert.equal(await inspect(p),1);
   await p.reload({waitUntil:"networkidle"});
   await sheet.locator('[data-draft-state="saved"]').waitFor();
   assert.equal(await input.inputValue(),"Учебный черновик");
   if(process.env.PRIVATE_SHOTS)for(const width of [402,440]){
     await p.setViewportSize({width,height:width===402?874:956});
     await p.waitForTimeout(300);
     assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
     await p.screenshot({path:process.env.PRIVATE_SHOTS+"/draft-"+width+".png",scale:"css"});
   }
   const other=await ctx.newPage();
   await other.goto(entry,{waitUntil:"networkidle"});
   assert.equal(await other.getByRole("combobox",{name:"Клиент",exact:true}).inputValue(),"");
   await other.close();
   for(const action of ["broken","expired"]){
     await inspect(p,action);
     await p.reload({waitUntil:"networkidle"});
     assert.equal(await input.inputValue(),"");
     await save();
   }
   await p.goto("/cabinet/clients#new-client",{waitUntil:"networkidle"});
   const profile=p.getByRole("dialog",{name:"Новый клиент"});
   const name=profile.getByLabel("Имя клиента",{exact:true});
   await name.fill("Не сохранять");
   const cancel=p.waitForEvent("dialog").then(d=>d.dismiss());
   await p.keyboard.press("Escape");
   await cancel;
   assert.equal(await name.inputValue(),"Не сохранять");
   const accept=p.waitForEvent("dialog").then(d=>d.accept());
   await p.keyboard.press("Escape");
   await accept;
   await profile.waitFor({state:"hidden"});
   await p.goto("/cabinet",{waitUntil:"networkidle"});
   await p.getByRole("button",{name:"Профиль и настройки"}).first().click();
   await p.getByRole("button",{name:"Выйти",exact:true}).click();
   await p.getByRole("button",{name:"Выйти",exact:true}).click();
   await p.waitForURL("**/login");
   assert.equal(await inspect(p),0);
   await ctx.close();
   console.log("PASS encrypted storage, different tab, corrupt and expired copies, confirmation, logout");
 });
}finally{await b.close()}
