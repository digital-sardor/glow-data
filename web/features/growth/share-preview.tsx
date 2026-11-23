"use client";

import { useEffect, useState } from "react";
import { ActionLink, Notice } from "../../components/ui";
import { paintPosters } from "./poster-image";
import type { Poster } from "./share-data";

function png(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (blob) resolve(blob);
    else reject(new Error("PNG недоступен"));
  }, "image/png"));
}

export function SharePreview({ poster }: { poster: Poster }) {
  const [urls, setUrls] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let mounted = true;
    let revision = 0;
    let images: string[] = [];
    const root = document.documentElement;
    async function update() {
      const ticket = ++revision;
      try {
        await document.fonts.ready;
        if (!mounted || ticket !== revision) return;
        const blobs = await Promise.all(paintPosters(poster).map(png));
        if (!mounted || ticket !== revision) return;
        images.forEach(url => URL.revokeObjectURL(url));
        images = blobs.map(blob => URL.createObjectURL(blob));
        setUrls(images);
        setFailed(false);
      } catch {
        if (mounted && ticket === revision) setFailed(true);
      }
    }
    const observer = new MutationObserver(update);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    void update();
    return () => {
      mounted = false;
      observer.disconnect();
      images.forEach(url => URL.revokeObjectURL(url));
    };
  }, [poster]);

  if (failed) return <Notice error>Картинка не открылась. Обновите страницу и попробуйте ещё раз.</Notice>;
  if (!urls.length) return <p className="muted" role="status">Готовим картинку…</p>;
  const title = poster.title.replace("\n", " ");
  return <div className="growth-posters">
    {urls.map((url, i) => {
      const number = urls.length > 1 ? i + 1 : null;
      const name = poster.kind === "price" ? "glow-price" : "glow-free-windows";
      return <figure className="growth-poster" key={i}>
        <ActionLink href={url} download={`${name}${number ? "-" + number : ""}.png`} icon="download">
          {number ? `Скачать PNG ${number}` : "Скачать PNG"}
        </ActionLink>
        {/* Размер растрового файла уже задан; это снимок из canvas, а не сетевой ресурс. */}
        <img src={url} width={1080} height={1920} alt={number ? `${title}, страница ${number}` : title} />
      </figure>;
    })}
  </div>;
}
