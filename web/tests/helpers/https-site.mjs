// WebKitGTK должен получить Secure-cookie и при навигации между вкладками.
// Одноразовый сертификат используется только в этом тестовом процессе.
import { createServer } from "node:https";
import { execFileSync } from "node:child_process";
import next from "next";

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
const app = next({dev:false,hostname,port});
await app.prepare();
createServer({ key, cert },app.getRequestHandler()).listen(port,hostname,()=>console.log("Ready"));
