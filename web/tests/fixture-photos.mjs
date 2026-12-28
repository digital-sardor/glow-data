// An interrupted upload can leave an incoming object even without a confirmed photo.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DeleteObjectCommand, HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { demoImage, storage } from "./storage.mjs";

assert.notEqual(process.env.DEMO_TARGET,"cloud");
assert.equal(process.env.PHOTO_ENDPOINT,"http://127.0.0.1:54332");
const Bucket=process.env.PHOTO_BUCKET;
assert.equal(Bucket,"demo-photos");
const id=randomUUID(), Key="incoming/"+id;
try {
  await withTestCabinet("interrupted-object",async user=>{
    await user.inCabinet(sql=>sql`with c as (insert into glow.clients(name) values('Учебный пример') returning id)
      insert into glow.photos(client_id,object_key) select id,${id} from c`);
    await storage.send(new PutObjectCommand({Bucket,Key,Body:demoImage,ContentType:"image/png"}));
    const stored=await storage.send(new HeadObjectCommand({Bucket,Key}));
    assert.equal(stored.ContentLength,demoImage.length);
  });
  await assert.rejects(storage.send(new HeadObjectCommand({Bucket,Key})),e=>e.$metadata?.httpStatusCode===404);
  console.log("PASS interrupted test upload removed");
} finally {
  await storage.send(new DeleteObjectCommand({Bucket,Key}));
  storage.destroy();
}
