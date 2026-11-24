import assert from "node:assert/strict";
import { S3Client } from "@aws-sdk/client-s3";

export function localStorage() {
  // DEMO_TARGET=cloud: закрытое хранилище тестового проекта Supabase (настройки CLOUD_PHOTO_* в .env.local).
  if (process.env.DEMO_TARGET === "cloud") {
    const { CLOUD_PHOTO_ENDPOINT, CLOUD_PHOTO_REGION, CLOUD_PHOTO_ACCESS_KEY, CLOUD_PHOTO_SECRET_KEY, CLOUD_PHOTO_BUCKET } = process.env;
    assert.ok(CLOUD_PHOTO_ENDPOINT && CLOUD_PHOTO_ACCESS_KEY && CLOUD_PHOTO_SECRET_KEY, "CLOUD_PHOTO_* не заданы в .env.local");
    assert.equal(CLOUD_PHOTO_BUCKET, "demo-photos");
    const storage = new S3Client({
      endpoint: CLOUD_PHOTO_ENDPOINT, region: CLOUD_PHOTO_REGION, forcePathStyle: true, requestChecksumCalculation: "WHEN_REQUIRED",
      credentials: { accessKeyId: CLOUD_PHOTO_ACCESS_KEY, secretAccessKey: CLOUD_PHOTO_SECRET_KEY },
    });
    return { storage, bucket: CLOUD_PHOTO_BUCKET, endpoint: CLOUD_PHOTO_ENDPOINT };
  }
  const { PHOTO_ENDPOINT, PHOTO_REGION, PHOTO_ACCESS_KEY, PHOTO_SECRET_KEY, PHOTO_BUCKET } = process.env;
  assert.equal(PHOTO_ENDPOINT, "http://127.0.0.1:54332");
  assert.equal(PHOTO_BUCKET, "demo-photos");
  const storage = new S3Client({
    endpoint: PHOTO_ENDPOINT, region: PHOTO_REGION, forcePathStyle: true,
    credentials: { accessKeyId: PHOTO_ACCESS_KEY, secretAccessKey: PHOTO_SECRET_KEY },
  });
  return { storage, bucket: PHOTO_BUCKET, endpoint: PHOTO_ENDPOINT };
}
