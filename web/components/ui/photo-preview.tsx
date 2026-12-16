"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  const image = useRef<HTMLImageElement>(null);
  const [waiting,setWaiting]=useState<string|null>(null);
  useEffect(()=>{
    const node=image.current;
    if(!node || !hash || failed===path || node.complete)return;
    let timer:ReturnType<typeof setTimeout>|undefined;
    function show(){
      timer=setTimeout(()=>{if(!node?.complete)setWaiting(path)},100);
    }
    const observer=typeof IntersectionObserver==="undefined"?null:new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){observer?.disconnect();show()}
    },{rootMargin:"160px"});
    if(observer)observer.observe(node);
    else show();
    return ()=>{observer?.disconnect();clearTimeout(timer)};
  },[hash,path,failed]);
  // Do not embed large data URLs for off-screen thumbnails in the server document.
  const needed=waiting===path || failed===path;
  const preview = useMemo(() => needed ? placeholder(hash) : undefined, [hash,needed]);
  if (failed === path && !preview) {
    return unavailable ? <span className="photo-unavailable">Снимок недоступен</span> : null;
  }
  return <img {...props} ref={image} onLoad={event=>{setWaiting(null); props.onLoad?.(event)}} alt={alt} draggable={false} decoding="async" loading={full ? undefined : "lazy"}
    src={failed === path ? preview : path} onError={() => setFailed(path)}
    style={{ ...style, backgroundImage: preview ? `url("${preview}")` : undefined,
      backgroundSize: "cover", backgroundPosition: "center" }} />;
}
