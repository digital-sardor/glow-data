import sharp from "sharp";
import { rgbaToThumbHash } from "thumbhash";

export async function makeThumbnail(bytes: Uint8Array, type: string) {
  const image = sharp(bytes, { limitInputPixels: 40_000_000 });
  const { format, pages } = await image.metadata();
  if (type !== "image/" + format || (pages ?? 1) > 1) return null;
  const thumbnail = await image.rotate().resize(320, 320, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 78 }).toBuffer();
  const { data, info } = await sharp(thumbnail).resize(96, 96, { fit: "inside", withoutEnlargement: true })
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const hash = Buffer.from(rgbaToThumbHash(info.width, info.height, data)).toString("base64");
  return { thumbnail, hash };
}
