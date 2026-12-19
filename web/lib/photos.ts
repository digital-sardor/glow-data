import { randomUUID } from "node:crypto";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { makeThumbnail } from "./photo-thumbnail";
import { isSupportedPhotoType, photoLimit } from "./photo-metadata";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const lifetime = 60;
export { isSupportedPhotoType as isPhotoType };

export { photoQuery, validPhotoQuery } from "./photo-links";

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

export const incomingPhotoKey = (key: string) => `incoming/${key}`;

export async function discardPhotoObjects(...keys: string[]) {
  const { storage, bucket } = storageConfig();
  // A cleanup failure must never turn a saved photo into a failed confirmation.
  await Promise.allSettled(keys.map(Key => storage.send(new DeleteObjectCommand({ Bucket: bucket, Key }))));
}

export type ThumbnailSource = {
  object_key: string; thumbnail_key: string; content_type: string | null; byte_size: number | null;
  prepared: boolean; failed: boolean;
};

type ThumbnailResult = { status: "ready"; hash: string | null } | { status: "invalid" } | { status: "missing" };

async function preparePhotoFile(key: string, photo: ThumbnailSource) {
  const { storage, bucket } = storageConfig();
  try {
    const object = await storage.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if (!object.Body) return { status: "missing" } as const;
    const actualType = object.ContentType ?? "";
    const length = object.ContentLength ?? 0;
    if (!isSupportedPhotoType(actualType) || length < 16 || length > photoLimit ||
        (photo.content_type !== null && actualType !== photo.content_type) ||
        (photo.byte_size !== null && length !== photo.byte_size)) {
      await object.Body.transformToWebStream().cancel();
      return { status: "invalid" } as const;
    }
    const original = await object.Body.transformToByteArray();
    const reduced = await makeThumbnail(original, actualType).catch(() => null);
    if (!reduced) return { status: "invalid" } as const;
    return { status: "ready", original, actualType, ...reduced } as const;
  } catch (error) {
    if (missing(error)) return { status: "missing" } as const;
    throw error;
  }
}

export async function storeThumbnail(photo: ThumbnailSource): Promise<ThumbnailResult> {
  if (photo.prepared) return { status: "ready", hash: null };
  if (photo.failed) return { status: "invalid" };
  const file = await preparePhotoFile(photo.object_key, photo);
  if (file.status !== "ready") return file;
  const { storage, bucket } = storageConfig();
  await storage.send(new PutObjectCommand({
    Bucket: bucket, Key: photo.thumbnail_key, Body: file.thumbnail, ContentType: "image/webp",
  }));
  return { status: "ready", hash: file.hash };
}

export async function sealPhotoUpload(photo: ThumbnailSource) {
  const stagedKey = incomingPhotoKey(photo.object_key);
  const staged = await preparePhotoFile(stagedKey, photo);
  // An upload that started on the previous release used the old reservation key.
  const file = staged.status === "missing" ? await preparePhotoFile(photo.object_key, photo) : staged;
  if (file.status !== "ready") return file;
  const { storage, bucket } = storageConfig();
  const originalKey = randomUUID();
  const thumbnailKey = randomUUID();
  const results = await Promise.allSettled([
    storage.send(new PutObjectCommand({ Bucket: bucket, Key: originalKey, Body: file.original, ContentType: file.actualType })),
    storage.send(new PutObjectCommand({ Bucket: bucket, Key: thumbnailKey, Body: file.thumbnail, ContentType: "image/webp" })),
  ]);
  const failed = results.find(result => result.status === "rejected");
  if (failed) {
    await discardPhotoObjects(originalKey, thumbnailKey);
    throw failed.reason;
  }
  return { status: "ready", originalKey, thumbnailKey, hash: file.hash } as const;
}

export async function readPhoto(key: string) {
  const { storage, bucket } = storageConfig();
  try {
    const object = await storage.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if (!object.Body) return null;
    const type = object.ContentType ?? "";
    return new Response(object.Body.transformToWebStream(), { headers: {
      "Content-Type": isSupportedPhotoType(type) ? type : "application/octet-stream",
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    } });
  } catch (error) {
    if (missing(error)) return null;
    throw error;
  }
}
