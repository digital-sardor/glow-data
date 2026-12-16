import {gzip} from "node:zlib";
import {promisify} from "node:util";
import { inCabinet } from "../../../../lib/session";
import { readCabinetPolicy } from "../../../../lib/admin-cabinet";
import { can } from "../../../../lib/features";
import { clientChoices } from "../../../../lib/client-choice";

// Only the open picker needs the complete, deduplicated directory.
export async function GET(request: Request) {
  const use = new URL(request.url).searchParams.get("use");
  const headers = { "Cache-Control": "private, no-store", "Vary": "Cookie, Accept" };
  if (use !== "booking" && use !== "finance") return Response.json(null, {status:400,headers});
  const rows = await inCabinet(async sql => {
    if ((await readCabinetPolicy(sql)).blocked) return null;
    return clientChoices(sql, use === "booking" && await can("growthTools",sql));
  });
  if(!rows)return Response.json(null,{status:404,headers});
  // Explicit media type: no double decoding by proxies that compress JSON themselves.
  if(request.headers.get("accept")==="application/gzip"){
    const payload=await promisify(gzip)(JSON.stringify(rows),{level:3});
    return new Response(new Uint8Array(payload),{headers:{...headers,"Content-Type":"application/gzip"}});
  }
  return Response.json(rows,{headers});
}
