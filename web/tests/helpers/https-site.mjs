// WebKitGTK должен получить Secure-cookie и при навигации между вкладками.
// Одноразовый сертификат используется только в этом тестовом процессе.
import { createServer } from "node:https";
import { request } from "node:http";
import { once } from "node:events";
import { execFileSync } from "node:child_process";
import next from "next";
import { directoryHandler } from "../../lib/directory-http.mjs";

import { getCACertificates, setDefaultCACertificates } from "node:tls";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "glow-local-https-"));
const file = join(dir,"key.pem");
let key, cert;
try {
  const config = join(dir,"cert.cnf");
  writeFileSync(config,`[req]
distinguished_name = dn
x509_extensions = ext
[dn]
[ext]
subjectAltName = IP:127.0.0.1,DNS:localhost
`);
  cert = execFileSync("openssl", [
    "req","-x509","-newkey","rsa:2048","-nodes","-days","1","-subj","/CN=127.0.0.1",
    "-config",config,"-keyout",file
  ],{stdio:["ignore","pipe","pipe"]});
  key = readFileSync(file);
} finally {
  rmSync(dir,{recursive:true,force:true});
}
// Next follows server action redirects inside this same process.
setDefaultCACertificates([...getCACertificates(),cert.toString()]);
const hostname = "127.0.0.1";
const port = Number(process.env.LOCAL_TLS_PORT || 3100);
// WebKit blocks mixed content. Terminate TLS only on loopback, keeping the
// original Host/path and signed headers intact for the local object store.
const storage = createServer({key,cert},(req,res)=>{
  if(!req.url?.startsWith("/demo-photos/") || !["HEAD","GET","PUT","DELETE","OPTIONS"].includes(req.method)){
    res.writeHead(404);res.end();return;
  }
  const headers={...req.headers};
  delete headers.cookie;
  const upstream=request({hostname,port:54332,method:req.method,path:req.url,headers},reply=>{
    res.writeHead(reply.statusCode??502,reply.headers);
    reply.pipe(res);
  });
  upstream.on("error",()=>{if(!res.headersSent)res.writeHead(502);res.end()});
  req.on("aborted",()=>upstream.destroy());
  req.pipe(upstream);
});
storage.listen(0,hostname);
await once(storage,"listening");
process.env.PHOTO_ENDPOINT="https://"+hostname+":"+storage.address().port;
const app = next({dev:false,hostname,port});
await app.prepare();
createServer({ key, cert },directoryHandler(app.getRequestHandler())).listen(port,hostname,()=>console.log("Ready"));
