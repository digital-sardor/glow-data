import assert from "node:assert/strict";
import {CreateBucketCommand, DeleteBucketCommand, DeleteObjectCommand, GetObjectCommand,
  ListObjectsV2Command, PutObjectCommand} from "@aws-sdk/client-s3";
import {each,hash} from "./archive-parts.mjs";

// Restore the whole file set before checking it. Keep the original bucket untouched.
export async function restoreObjects(storage, name, objects, decrypt){
  assert.match(name,/^drill_[a-f0-9]{32}$/);
  const Bucket=name.replace("_","-");
  const keys=new Set(objects.map(o=>o.key));
  assert.equal(keys.size,objects.length,"Duplicate object keys");
  await storage.send(new CreateBucketCommand({Bucket}));
  const written=[];
  try{
    await each(objects,async(item,i)=>{
      const Body=await decrypt(i);
      assert.equal(hash(Body),item.sha);
      if(item.bytes!==null)assert.equal(Body.length,Number(item.bytes));
      // Include in cleanup even if the response is lost after a successful PUT.
      written.push(item.key);
      await storage.send(new PutObjectCommand({Bucket,Key:item.key,Body}));
    });
    let ContinuationToken;
    do{
      const page=await storage.send(new ListObjectsV2Command({Bucket,ContinuationToken}));
      for(const file of page.Contents??[])assert.ok(keys.delete(file.Key),"Unexpected object");
      ContinuationToken=page.NextContinuationToken;
      if(page.IsTruncated)assert.ok(ContinuationToken);
    }while(ContinuationToken);
    assert.equal(keys.size,0,"Incomplete restore");
    await each(objects,async item=>{
      const r=await storage.send(new GetObjectCommand({Bucket,Key:item.key}));
      assert.equal(hash(await r.Body.transformToByteArray()),item.sha);
    });
  }finally{
    const failures=[];
    await each(written,async Key=>{
      try{await storage.send(new DeleteObjectCommand({Bucket,Key}))}catch{failures.push(true)}
    });
    assert.equal(failures.length,0,"Temporary file cleanup failed");
    await storage.send(new DeleteBucketCommand({Bucket}));
  }
}
