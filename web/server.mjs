// The bounded directory handler needs only the database. Defer the App
// Router until its first request and share preparation across callers.
import env from "@next/env";
import { createServer } from "node:http";
import { parseArgs } from "node:util";
import { directoryHandler } from "./lib/directory-http.mjs";

const {values} = parseArgs({options:{
  hostname:{type:"string",short:"H",default:"127.0.0.1"},
  port:{type:"string",short:"p",default:process.env.PORT || "3000"},
}});
const hostname=values.hostname, port=Number(values.port);
process.env.NODE_ENV ??= "production";
// Match Next's environment precedence even before the first page request.
env.loadEnvConfig(process.cwd(),false);
let ready;
async function prepare(){
  const {default:next}=await import("next");
  const app=next({dev:false, hostname, port, dir:process.cwd()});
  await app.prepare();
  return app.getRequestHandler();
}
async function handle(req,res){
  const handler=await (ready??=prepare().catch(error=>{ready=undefined;throw error}));
  return handler(req,res);
}

createServer(directoryHandler(handle)).listen({port,host:hostname,backlog:2048});
