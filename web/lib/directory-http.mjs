import { firstDirectory } from "./directory-inputs.mjs";
import { IncomingMessage } from "node:http";
import { cachedDirectory, directoryKeyForRequest } from "./directory-cache.mjs";

// The HTTP parser dispatches headers before appending the bytes in the
// same packet. Let it finish without waiting on another network read.
// Only inspect bounded JSON already received. Other bodies stream to Next as usual.
function lookup(req) {
  if (req.method!=="POST" || req.url!=="/api/clients/page" ||
      req.headers["content-type"]?.split(";")[0]!=="application/json" ||
      req.headers["content-encoding"] || req.headers["transfer-encoding"]) return null;
  const length=Number(req.headers["content-length"]);
  if (!Number.isSafeInteger(length) || length<=0 || length>1024 || req.readableLength!==length) return null;
  const bytes=req.read(length);
  if (!bytes) return null;
  return bytes;
}

export function directoryHandler(handle) {
  return async (req,res)=>{
    try {
      if (req.method==="POST" && req.url==="/api/clients/page") {
        await new Promise(resolve => process.nextTick(resolve));
      }
      const bytes=lookup(req);
      const key=bytes && directoryKeyForRequest(req.headers.cookie,bytes);
      const body=key && (await cachedDirectory(key) ?? await firstDirectory(key,bytes));
      if (body) {
        res.writeHead(200,{
          "Content-Type":"application/json",
          "Content-Length":Buffer.byteLength(body),
          "Cache-Control":"private, no-store",
          "X-Content-Type-Options":"nosniff",
          "X-Frame-Options":"DENY",
          "Referrer-Policy":"strict-origin-when-cross-origin",
          "Permissions-Policy":"camera=(self), microphone=(), geolocation=()",
        });
        res.end(body);
        return;
      }
      if (bytes) {
        // A consumed stream cannot be converted to a Web Request. Replay the
        // original bytes on a fresh IncomingMessage for the ordinary handler.
        const copy = new IncomingMessage(req.socket);
        for (const field of ["method","url","headers","rawHeaders","httpVersion","httpVersionMajor","httpVersionMinor"]) {
          copy[field] = req[field];
        }
        copy.complete=true;
        copy.push(bytes);
        copy.push(null);
        await handle(copy,res);
      } else await handle(req,res);
    } catch {
      if (!res.headersSent) res.writeHead(503,{"Cache-Control":"no-store"});
      res.end();
    }
  };
}
