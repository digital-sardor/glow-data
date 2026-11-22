import assert from "node:assert/strict";
import { S3Client, PutBucketCorsCommand } from "@aws-sdk/client-s3";

const { PHOTO_ENDPOINT, PHOTO_REGION, PHOTO_ACCESS_KEY, PHOTO_SECRET_KEY, PHOTO_BUCKET } = process.env;
assert.equal(PHOTO_ENDPOINT, "http://127.0.0.1:54332");
assert.equal(PHOTO_BUCKET, "demo-photos");
const s3 = new S3Client({
  endpoint: PHOTO_ENDPOINT, region: PHOTO_REGION, forcePathStyle: true,
  credentials: { accessKeyId: PHOTO_ACCESS_KEY, secretAccessKey: PHOTO_SECRET_KEY },
});
try {
  await s3.send(new PutBucketCorsCommand({
    Bucket: PHOTO_BUCKET,
    CORSConfiguration: { CORSRules: [{
      AllowedMethods: ["PUT"],
      AllowedOrigins: ["http://127.0.0.1:*", "http://localhost:*"],
      AllowedHeaders: ["Content-Type", "If-None-Match"],
      MaxAgeSeconds: 300,
    }] },
  }));
  console.log("Локальное хранилище принимает загрузки из браузера по временным ссылкам.");
} finally {
  s3.destroy();
}
