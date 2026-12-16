"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {queueThumbnail} from "./thumbnail-queue";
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
  const [requested,setRequested]=useState<string|null>(null);
  const release=useRef<(()=>void)|undefined>(undefined);
  useEffect(()=>{
    const node=image.current;
    if(!node || failed===path)return;
    let timer:ReturnType<typeof setTimeout>|undefined;
    let started=false;
    const show=()=>{
      if(started)return;
      started=true;
      if(hash)timer=setTimeout(()=>{if(!node.complete || !node.currentSrc)setWaiting(path)},100);
      // Оригиналы нужны только у видимой пары. До гидратации ошибка загрузки
      // не попала бы в обработчик, а спрятанная вкладка скачала бы вторую копию.
      if(full)setRequested(path);
      else release.current=queueThumbnail(()=>setRequested(path));
    };
    const observer=typeof IntersectionObserver==="undefined" ? null : new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){observer?.disconnect();show()}
    },{rootMargin:"160px"});
    if(observer)observer.observe(node);
    else show();
    return ()=>{
      observer?.disconnect();
      clearTimeout(timer);
      release.current?.();
      release.current=undefined;
    };
  },[path,full,failed,hash]);
  // Do not embed large data URLs for off-screen thumbnails in the server document.
  const needed=waiting===path || failed===path;
  const preview = useMemo(() => needed ? placeholder(hash) : undefined, [hash,needed]);
  if (failed === path && (full || !preview)) {
    return unavailable ? <span className="photo-unavailable">Снимок недоступен</span> : null;
  }
  const ready=requested===path;
  return <img {...props} key={path} ref={image} onLoad={event=>{release.current?.();setWaiting(null);props.onLoad?.(event)}} alt={alt} draggable={false} decoding="async"
    src={failed === path ? preview : ready ? path : undefined} onError={event => {release.current?.();setFailed(path);props.onError?.(event)}}
    style={{ ...style, backgroundImage: preview ? `url("${preview}")` : undefined,
      backgroundSize: "cover", backgroundPosition: "center" }} />;
}
