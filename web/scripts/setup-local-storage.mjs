import { PutBucketCorsCommand } from "@aws-sdk/client-s3";
import { localStorage } from "./local-s3.mjs";

if (process.env.DEMO_TARGET === "cloud") throw new Error("Настройка доступна только на локальном стенде.");
const { storage, bucket } = localStorage();
try {
  await storage.send(new PutBucketCorsCommand({
    Bucket: bucket,
    CORSConfiguration: { CORSRules: [{
      AllowedMethods: ["PUT"],
      AllowedOrigins: ["http://127.0.0.1:*", "http://localhost:*", "https://127.0.0.1:*", "https://localhost:*"],
      AllowedHeaders: ["Content-Type", "If-None-Match"],
      MaxAgeSeconds: 300,
    }] },
  }));
  // An existing bucket may still have the HTTP-only policy from before
  // the HTTPS mobile tests. Check both origins on the actual S3 gateway.
  for (const scheme of ["http", "https"]) {
    const origin = scheme + "://127.0.0.1:3100";
    const preflight = await fetch("http://127.0.0.1:54332/" + bucket + "/incoming/preflight", {
      method:"OPTIONS", redirect:"error", signal: AbortSignal.timeout(5000),
      headers:{Origin:origin, "Access-Control-Request-Method":"PUT",
        "Access-Control-Request-Headers":"content-type,if-none-match"}
    });
    await preflight.body?.cancel();
    const allow = name => (preflight.headers.get("access-control-allow-" + name) ?? "")
      .toLowerCase().split(",").map(word => word.trim());
    if (!preflight.ok || preflight.headers.get("access-control-allow-origin") !== origin ||
        !allow("methods").includes("put") || !["content-type","if-none-match"].every(h=>allow("headers").includes(h))) {
      throw new Error("Хранилище не подтвердило загрузку фото для " + origin);
    }
  }
  console.log("Локальное хранилище принимает загрузки из браузера по временным ссылкам.");
} finally {
  storage.destroy();
}
