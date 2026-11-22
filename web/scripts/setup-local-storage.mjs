import { PutBucketCorsCommand } from "@aws-sdk/client-s3";
import { localStorage } from "./local-s3.mjs";

const { storage, bucket } = localStorage();
try {
  await storage.send(new PutBucketCorsCommand({
    Bucket: bucket,
    CORSConfiguration: { CORSRules: [{
      AllowedMethods: ["PUT"],
      AllowedOrigins: ["http://127.0.0.1:*", "http://localhost:*"],
      AllowedHeaders: ["Content-Type", "If-None-Match"],
      MaxAgeSeconds: 300,
    }] },
  }));
  console.log("Локальное хранилище принимает загрузки из браузера по временным ссылкам.");
} finally {
  storage.destroy();
}
