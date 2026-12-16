// Isolated Next process. Break only its loopback connections, never stop Docker or touch cloud services.
import {spawn} from "node:child_process";
import {createServer,connect} from "node:net";
import {once} from "node:events";
import {setTimeout as sleep} from "node:timers/promises";
import assert from "node:assert/strict";

const host="127.0.0.1";
const gates=[];
async function gate(value,port){
  const url=new URL(value);
  assert.equal(url.hostname,host);
  assert.equal(Number(url.port),port);
  const sockets=new Set();
  let up=true;
  const proxy=createServer(client=>{
    if(!up){client.destroy();return}
    const target=connect(port,host);
    for(const socket of [client,target]){
      sockets.add(socket);
      socket.on("error",()=>socket.destroy());
      socket.on("close",()=>{sockets.delete(socket);client.destroy();target.destroy()});
    }
    client.pipe(target).pipe(client);
  });
  const disconnect=()=>{up=false;for(const s of sockets)s.destroy()};
  gates.push(()=>{disconnect();proxy.close()});
  await new Promise((resolve,reject)=>proxy.once("error",reject).listen(0,host,resolve));
  url.port=String(proxy.address().port);
  return {url:url.href,disconnect,recover(){up=true}};
}
let child;
try{
  const db=await gate(process.env.APP_DATABASE_URL,54333);
  const storage=await gate(process.env.PHOTO_ENDPOINT,54332);
  const vacant=createServer();
  vacant.listen(0,host);
  await once(vacant,"listening");
  const port=vacant.address().port;
  await new Promise(resolve=>vacant.close(resolve));
  const base="http://"+host+":"+port;
  child=spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H",host,"-p",String(port)],{
    env:{...process.env,NODE_ENV:"production",APP_DATABASE_URL:db.url,PHOTO_ENDPOINT:storage.url},
    stdio:"ignore"
  });
  async function check(want,limit){
    const start=Date.now();
    const statuses=[];
    do{
      assert.equal(child.exitCode,null);
      const r=await fetch(base+"/api/health",{signal:AbortSignal.timeout(5500),redirect:"manual"}).catch(()=>null);
      if(r){
        assert.ok([200,503].includes(r.status));
        assert.deepEqual(await r.json(),{ok:r.status===200});
        assert.match(r.headers.get("cache-control"),/no-store/);
        statuses.push(r.status);
        if(r.status===want)return {status:want,elapsed:Date.now()-start,requests:statuses.length};
      }
      await sleep(500);
    }while(Date.now()-start<limit);
    throw Error("Health did not change to "+want);
  }
  await check(200,15000);
  for(const [name,service] of [["storage",storage],["database",db]]){
    service.disconnect();
    const down=await check(503,11500);
    const burst=await Promise.all(Array.from({length:16},async()=>{
      const r=await fetch(base+"/api/health",{signal:AbortSignal.timeout(5500)});
      assert.equal(r.status,503);
      assert.deepEqual(await r.json(),{ok:false});
      return r.status;
    }));
    service.recover();
    const up=await check(200,12000);
    console.log(JSON.stringify({name,down,concurrentFailures:burst.length,up}));
  }
}finally{
  if(child && child.exitCode===null)child.kill("SIGTERM");
  for(const close of gates)close();
}
