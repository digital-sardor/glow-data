import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { S3Client, DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { query } from "./local.mjs";

const { PHOTO_ENDPOINT, PHOTO_REGION, PHOTO_ACCESS_KEY, PHOTO_SECRET_KEY, PHOTO_BUCKET } = process.env;
assert.equal(PHOTO_ENDPOINT, "http://127.0.0.1:54332");
assert.equal(PHOTO_BUCKET, "demo-photos");
export const storage = new S3Client({
  endpoint: PHOTO_ENDPOINT, region: PHOTO_REGION, forcePathStyle: true,
  credentials: { accessKeyId: PHOTO_ACCESS_KEY, secretAccessKey: PHOTO_SECRET_KEY },
});
export const demoImage = await readFile(new URL("./fixtures/demo-photo.png", import.meta.url));
export const uploadFixture = key => storage.send(new PutObjectCommand({
  Bucket: PHOTO_BUCKET, Key: key, Body: demoImage, ContentType: "image/png",
}));
export const removeObject = key => storage.send(new DeleteObjectCommand({ Bucket: PHOTO_BUCKET, Key: key }));
export const publicObjectUrl = key => `${PHOTO_ENDPOINT}/${PHOTO_BUCKET}/${key}`;

export async function removeCabinetPhotos(email) {
  assert.match(email, /^[a-z\d-]+@example\.test$/);
  const keys = query(`select object_key from glow.photos where cabinet_id =
    (select cabinet_id from glow.accounts where email='${email}');`);
  for (const key of keys.split("\n").filter(Boolean)) await removeObject(key);
}
