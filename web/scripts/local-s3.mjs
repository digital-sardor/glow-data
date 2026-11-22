import assert from "node:assert/strict";
import { S3Client } from "@aws-sdk/client-s3";

export function localStorage() {
  const { PHOTO_ENDPOINT, PHOTO_REGION, PHOTO_ACCESS_KEY, PHOTO_SECRET_KEY, PHOTO_BUCKET } = process.env;
  assert.equal(PHOTO_ENDPOINT, "http://127.0.0.1:54332");
  assert.equal(PHOTO_BUCKET, "demo-photos");
  const storage = new S3Client({
    endpoint: PHOTO_ENDPOINT, region: PHOTO_REGION, forcePathStyle: true,
    credentials: { accessKeyId: PHOTO_ACCESS_KEY, secretAccessKey: PHOTO_SECRET_KEY },
  });
  return { storage, bucket: PHOTO_BUCKET, endpoint: PHOTO_ENDPOINT };
}
