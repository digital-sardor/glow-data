import { createHmac, timingSafeEqual } from "node:crypto";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";

const lifetime = 60;
function signature(id: string, expiry: string, session: string) {
  return createHmac("sha256", session).update(`photo:${id}:${expiry}`).digest("hex");
}

export function photoQuery(id: string, session: string) {
  const expiry = String(Math.floor(Date.now() / 1000) + lifetime);
  return new URLSearchParams({ expires: expiry, signature: signature(id, expiry, session) });
}

export function validPhotoQuery(id: string, query: URLSearchParams, session: string) {
  const expiry = query.get("expires") ?? "";
  const supplied = query.get("signature") ?? "";
  if (!/^\d{10}$/.test(expiry) || Number(expiry) <= Date.now() / 1000 ||
      !/^[a-f0-9]{64}$/.test(supplied)) return false;
  return timingSafeEqual(Buffer.from(supplied, "hex"), Buffer.from(signature(id, expiry, session), "hex"));
}

let storage: S3Client | undefined;
export async function readPhoto(key: string) {
  const { PHOTO_ENDPOINT, PHOTO_REGION, PHOTO_ACCESS_KEY, PHOTO_SECRET_KEY, PHOTO_BUCKET } = process.env;
  if (!PHOTO_ENDPOINT || !PHOTO_REGION || !PHOTO_BUCKET || !PHOTO_ACCESS_KEY || !PHOTO_SECRET_KEY)
    throw new Error("Private photo storage is not configured");
  storage ??= new S3Client({
    endpoint: PHOTO_ENDPOINT, region: PHOTO_REGION, forcePathStyle: true,
    credentials: { accessKeyId: PHOTO_ACCESS_KEY, secretAccessKey: PHOTO_SECRET_KEY },
  });
  try {
    const object = await storage.send(new GetObjectCommand({ Bucket: PHOTO_BUCKET, Key: key }));
    if (!object.Body) return null;
    const type = object.ContentType ?? "";
    return new Response(object.Body.transformToWebStream(), { headers: {
      "Content-Type": ["image/jpeg", "image/png", "image/webp"].includes(type) ? type : "application/octet-stream",
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    } });
  } catch (error) {
    if ((error as { name?: string }).name === "NoSuchKey") return null;
    throw error;
  }
}
