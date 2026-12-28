// Separate local database and web server: settings changes in browser tests never reach a working cabinet.
import { randomUUID } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { cp, mkdtemp, readdir, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer, createConnection } from "node:net";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import postgres from "postgres";
import { maintenance } from "../scripts/admin-local.mjs";

const web=fileURLToPath(new URL("../",import.meta.url));
const infra=fileURLToPath(new URL("../../infra/",import.meta.url));
const compose=["compose","--env-file",join(infra,".env.local"),"-f",join(infra,"compose.yaml"),"exec","-T","db"];
function scopedUrl(value,name,role) {
  const url=new URL(value);
  if (url.hostname!=="127.0.0.1" || url.port!=="54333" || url.username!==role || url.pathname!=="/glow")
    throw new Error("Для теста нужна локальная база Glow Data.");
  url.pathname="/"+name;
  return url.href;
}

async function freePort(){
  const listener=createServer();
  listener.listen(0,"127.0.0.1");
  await once(listener,"listening");
  const {port}=listener.address();
  await new Promise((res,rej)=>listener.close(err=>err?rej(err):res()));
  return port;
}

export async function isolatedPanel(work) {
  const name="aa_test_"+randomUUID().replaceAll("-","");
  const adminUrl=scopedUrl(process.env.ADMIN_DATABASE_URL,name,"glow_admin");
  const authUrl=scopedUrl(process.env.AUTH_DATABASE_URL,name,"glow_auth");
  const appUrl=scopedUrl(process.env.APP_DATABASE_URL,name,"glow_app");
  const folder=await mkdtemp(join(tmpdir(),"glow-aa-"));
  const root=maintenance();
  const owner=postgres(adminUrl,{max:4,prepare:false,onnotice(){}});
  const app=postgres(appUrl,{max:3,prepare:false,onnotice(){}});
  let child,created=false;
  try {
    await root.unsafe("create database "+name+" template template0"); created=true;
    // Same ordered schema files as migrate-local.sh, without altering shared login roles/passwords.
    const {readdirSync,readFileSync}=await import("node:fs");
    const migrations=["cabinets.sql","practice.sql","ledger.sql","clients.sql",
      ...readdirSync(infra).filter(f=>/^n[23]-.*\.sql$/.test(f)).sort()];
    for(const filename of migrations) {
      execFileSync("docker",[...compose,"psql","-Xq","-v","ON_ERROR_STOP=1","-U","postgres","-d",name],
        {input:readFileSync(join(infra,filename)),stdio:["pipe","ignore","pipe"]});
    }
    const fixture=text=>execFileSync("docker",[...compose,"psql","-XqAt","-v","ON_ERROR_STOP=1","-U","postgres","-d",name],
      {input:text,encoding:"utf8",stdio:["pipe","pipe","pipe"]}).trim();
    async function start({standalone=false,onSpawn}={}) {
      // The browser suites may reuse one local Next build. Each process still has a fresh database.
      const built = process.env.ADMIN_TEST_BUILD_DIR;
      if (built) {
        const entries = await readdir(built);
        if (entries.some(entry => /^\.env(?:$|\.(?:local|production(?:\.local)?))$/.test(entry))) {
          throw new Error("Каталог тестовой сборки должен быть без файлов окружения Next.");
        }
      } else if (standalone) {
        // Use the existing production build without inheriting any of the
        // working site's .env files. The benchmark never starts a dev server.
        for (const path of [".next","public","package.json","next.config.ts"])
          await symlink(join(web,path),join(folder,path));
        await symlink(join(web,"node_modules"),join(folder,"node_modules"),"dir");
      } else {
        for(const path of ["app","components","features","lib","package.json","tsconfig.json","next.config.ts","proxy.ts","next-env.d.ts","instrumentation.ts"])
          await cp(join(web,path),join(folder,path),{recursive:true});
        await symlink(join(web,"node_modules"),join(folder,"node_modules"),"dir");
      }
      const port=await freePort(), baseURL="http://127.0.0.1:"+port;
      const command = built ? ["start"] : ["dev","--webpack"];
      // The temporary working directory has no .env file. Only local DB URLs reach it.
      const entry = standalone ? [resolve(web,"server.mjs")] : [resolve(web,"node_modules/next/dist/bin/next"),...command];
      onSpawn?.();
      child=spawn(process.execPath,[...entry,"-H","127.0.0.1","-p",String(port)],
        {cwd:built || folder,detached:true,env:{PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:process.env.TMPDIR,
          NODE_ENV:built || standalone ? "production" : "development",NEXT_TELEMETRY_DISABLED:"1",APP_DATABASE_URL:appUrl,AUTH_DATABASE_URL:authUrl,ADMIN_DATABASE_URL:adminUrl},stdio:"ignore"});
      for(let i=0;i<(onSpawn ? 1200 : 120);i++) {
        if(child.exitCode!==null) throw new Error("Изолированный веб-сервер остановился.");
        if (onSpawn && standalone) {
          // A readiness request to a page would already initialize Next.
          const socket=createConnection({host:"127.0.0.1",port});
          try { await once(socket,"connect"); return baseURL; }
          catch { await delay(5); continue; }
          finally { socket.destroy(); }
        }
        try {if((await fetch(baseURL+"/admin/login",{signal:AbortSignal.timeout(12000)})).ok) return baseURL;}catch{}
        await delay(250);
      }
      throw new Error("Изолированный веб-сервер не ответил.");
    }
    await work({owner,app,fixture,start,database:name});
  } finally {
    try {
      if (child?.pid && child.exitCode===null) {
        const stopped=once(child,"exit");
        try {process.kill(-child.pid,"SIGTERM");}catch{}
        await Promise.race([stopped,delay(2500)]);
        if(child.exitCode===null && child.signalCode===null) {try {process.kill(-child.pid,"SIGKILL");} catch{}}
      }
      await Promise.all([owner.end(),app.end()]);
      if(created) await root.unsafe("drop database "+name+" with (force)");
    } finally {await root.end(); await rm(folder,{recursive:true,force:true});}
  }
}
