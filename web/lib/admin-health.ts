import "server-only";
import { HeadBucketCommand, S3Client } from "@aws-sdk/client-s3";

let probeClient: S3Client | undefined;

export async function storageHealth(): Promise<"ready" | "unavailable" | "unconfigured"> {
  const { PHOTO_ENDPOINT, PHOTO_BUCKET, PHOTO_REGION, PHOTO_ACCESS_KEY, PHOTO_SECRET_KEY } = process.env;
  if (!PHOTO_ENDPOINT || !PHOTO_BUCKET || !PHOTO_REGION || !PHOTO_ACCESS_KEY || !PHOTO_SECRET_KEY)
    return "unconfigured";
  const client = probeClient ??= new S3Client({
    endpoint: PHOTO_ENDPOINT, region: PHOTO_REGION, forcePathStyle: true, maxAttempts: 1,
    credentials: { accessKeyId: PHOTO_ACCESS_KEY, secretAccessKey: PHOTO_SECRET_KEY },
  });
  try {
    // Bucket availability only. This check neither enumerates objects nor reads an object.
    await client.send(new HeadBucketCommand({ Bucket: PHOTO_BUCKET }), { abortSignal: AbortSignal.timeout(2000) });
    return "ready";
  } catch {
    return "unavailable";
  }
}
