import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { localStorage } from "../scripts/local-s3.mjs";
import { query } from "./local.mjs";

const { storage, bucket, endpoint } = localStorage();
export { storage };
export const demoImage = await readFile(new URL("./fixtures/demo-photo.png", import.meta.url));
export const removeObject = key => storage.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
export const publicObjectUrl = key => `${endpoint}/${bucket}/${key}`;

export async function removeCabinetPhotos(email) {
  assert.match(email, /^[a-z\d-]+@example\.test$/);
  const keys = query(`select object_key from glow.photos where cabinet_id =
    (select cabinet_id from glow.accounts where email='${email}');`);
  for (const key of keys.split("\n").filter(Boolean)) await removeObject(key);
}
