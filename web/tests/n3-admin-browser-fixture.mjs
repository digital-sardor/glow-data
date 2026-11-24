import assert from "node:assert/strict";
import { randomUUID,randomBytes,createHash } from "node:crypto";
import { maintenance, localPanel } from "../scripts/admin-local.mjs";
import { browserForTest } from "./local.mjs";
const digest = v => createHash("sha256").update(v).digest("hex");
export async function withAdminBrowser(work) {
  const base = new URL(process.env.ADMIN_TEST_BASE || "http://127.0.0.1:3000");
  assert.ok(["127.0.0.1","localhost"].includes(base.hostname));
  const root=maintenance(), panel=localPanel(), token=randomBytes(32).toString("hex");
  const email="ab-"+randomUUID()+"@example.test", invite=randomUUID();
  let browser;
  try {
    await root`select admin.issue_setup(${email},${digest(invite)})`;
    const [r]=await panel`select admin.setup(${digest(invite)},${digest(randomUUID())},${digest(token)}) ok`;
    assert.equal(r.ok,true);
    browser=await browserForTest();
    async function context(width, theme="light") {
      const ctx=await browser.newContext({baseURL:base.href,viewport:{width,height:width<800?812:900},hasTouch:width<1024,isMobile:width<1024,
        locale:"ru-RU",timezoneId:"Asia/Tashkent",reducedMotion:"reduce",colorScheme:theme});
      await ctx.addInitScript(t=>localStorage.setItem("glow-theme",t),theme);
      await ctx.addCookies([{name:"glow_owner_session",value:token,domain:base.hostname,path:"/admin",httpOnly:true,sameSite:"Strict"}]);
      return ctx;
    }
    const report = (name,id=null) => panel.begin(async tx=>{
      await tx`select set_config('admin.session_digest',${digest(token)},true)`;
      const [row]=await tx`select admin.report(${name},${id}) result`;
      return row.result;
    });
    await work({context,report,email,root});
  } finally {
    await browser?.close();
    await root`delete from admin.owners where email=${email}`;
    await Promise.all([root.end(),panel.end()]);
  }
}
