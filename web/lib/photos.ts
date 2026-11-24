import { createHmac, timingSafeEqual } from "node:crypto";
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const lifetime = 60;
const types = ["image/jpeg", "image/png", "image/webp"];

export function isPhotoType(type: string) {
  return types.includes(type);
}

function signature(id: string, expiry: string, session: string, thumbnail: boolean) {
  return createHmac("sha256", session).update(`photo:${id}:${expiry}${thumbnail ? ":thumb" : ""}`).digest("hex");
}

export function photoQuery(id: string, session: string, thumbnail = false) {
  const expiry = String(Math.floor(Date.now() / 1000) + lifetime);
  return new URLSearchParams({ expires: expiry, signature: signature(id, expiry, session, thumbnail), ...(thumbnail ? { size: "thumb" } : {}) });
}

export function validPhotoQuery(id: string, query: URLSearchParams, session: string) {
  const expiry = query.get("expires") ?? "";
  const supplied = query.get("signature") ?? "";
  if (!/^\d{10}$/.test(expiry) || Number(expiry) <= Date.now() / 1000 ||
      !/^[a-f0-9]{64}$/.test(supplied)) return false;
  return timingSafeEqual(Buffer.from(supplied, "hex"), Buffer.from(signature(id, expiry, session, query.get("size") === "thumb"), "hex"));
}

let storage: S3Client | undefined;
function storageConfig() {
  const { PHOTO_ENDPOINT, PHOTO_REGION, PHOTO_ACCESS_KEY, PHOTO_SECRET_KEY, PHOTO_BUCKET } = process.env;
  if (!PHOTO_ENDPOINT || !PHOTO_REGION || !PHOTO_BUCKET || !PHOTO_ACCESS_KEY || !PHOTO_SECRET_KEY)
    throw new Error("Private photo storage is not configured");
  storage ??= new S3Client({
    endpoint: PHOTO_ENDPOINT, region: PHOTO_REGION, forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    credentials: { accessKeyId: PHOTO_ACCESS_KEY, secretAccessKey: PHOTO_SECRET_KEY },
  });
  return { storage, bucket: PHOTO_BUCKET };
}

function missing(error: unknown) {
  return (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404;
}

export async function photoUploadUrl(key: string, type: string, size: number) {
  const { storage, bucket } = storageConfig();
  return getSignedUrl(storage, new PutObjectCommand({
    Bucket: bucket, Key: key, ContentType: type, ContentLength: size, IfNoneMatch: "*",
  }), {
    expiresIn: lifetime,
    signableHeaders: new Set(["content-type", "content-length", "if-none-match"]),
  });
}

export async function confirmPhotoObject(key: string, type: string, size: number) {
  const { storage, bucket } = storageConfig();
  try {
    const object = await storage.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    if (object.ContentType !== type || object.ContentLength !== size) return false;
    const prefix = await storage.send(new GetObjectCommand({ Bucket: bucket, Key: key, Range: "bytes=0-15" }));
    if (!prefix.Body) return false;
    const bytes = Buffer.from(await prefix.Body.transformToByteArray());
    switch (type) {
      case "image/jpeg": return bytes.subarray(0, 3).toString("hex") === "ffd8ff";
      case "image/png": return bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
      case "image/webp": return bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
      default: return false;
    }
  } catch (error) {
    if (missing(error)) return false;
    throw error;
  }
}

export async function readPhoto(key: string, thumbnail = false) {
  const { storage, bucket } = storageConfig();
  try {
    const object = await storage.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if (!object.Body) return null;
    const type = object.ContentType ?? "";
    let body: BodyInit;
    let contentType = isPhotoType(type) ? type : "application/octet-stream";
    if (thumbnail) {
      if (!isPhotoType(type)) {
        await object.Body.transformToWebStream().cancel();
        return null;
      }
      const original = await object.Body.transformToByteArray();
      try {
        const { default: sharp } = await import("sharp");
        sharp.cache(false);
        const reduced = await sharp(original, { limitInputPixels: 64_000_000 })
          .rotate().resize(320, 320, { fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
        body = new Uint8Array(reduced);
        contentType = "image/webp";
      } catch {
        // A missing preview must not send the original to a photo list.
        return null;
      }
    } else {
      body = object.Body.transformToWebStream();
    }
    return new Response(body, { headers: {
      "Content-Type": contentType,
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    } });
  } catch (error) {
    if (missing(error)) return null;
    throw error;
  }
}
