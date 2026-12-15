"use client";

import { useMemo, useState } from "react";
import { thumbHashToDataURL } from "thumbhash";
import type { ImgHTMLAttributes } from "react";

function placeholder(hash: string | null | undefined) {
  if (!hash) return undefined;
  try {
    return thumbHashToDataURL(Uint8Array.from(atob(hash), char => char.charCodeAt(0)));
  } catch {
    return undefined;
  }
}

export function PhotoPreview({ id, hash, full, alt, style, unavailable, ...props }: {
  id: string; hash?: string | null; full?: boolean; alt: string; unavailable?: boolean;
} & Omit<ImgHTMLAttributes<HTMLImageElement>, "id" | "src" | "alt">) {
  const [failed, setFailed] = useState<string | null>(null);
  const path = `/api/records/photos/${id}${full ? "" : "?size=thumb"}`;
  const preview = useMemo(() => placeholder(hash), [hash]);
  if (failed === path && !preview) {
    return unavailable ? <span className="photo-unavailable">Снимок недоступен</span> : null;
  }
  return <img {...props} alt={alt} draggable={false} decoding="async" loading={full ? undefined : "lazy"}
    src={failed === path ? preview : path} onError={() => setFailed(path)}
    style={{ ...style, backgroundImage: preview ? `url("${preview}")` : undefined,
      backgroundSize: "cover", backgroundPosition: "center" }} />;
}
