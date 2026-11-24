import Link from "next/link";
import { Icon } from ".";
import { photoLabels, type Photo } from "../../lib/photo-metadata";

/** Плитка фото: снимок подгружается лениво через сервер после проверки прав, подпись типа — поверх. */
export function PhotoTile({ photo, href }: { photo: Photo; href: string }) {
  const label = `${photoLabels[photo.kind]}${photo.angle ? ` · ${photo.angle}` : ""}`;
  // На плитке коротко: тип («До», «После») — первой строкой, ракурс — второй, мельче. Полное имя — для диктора и подсказки.
  const short = photo.kind === "control" ? "Контроль" : photoLabels[photo.kind].replace(/^Фото (\S)/, (_, letter: string) => letter.toUpperCase());
  return <Link prefetch={false} className="photo-tile" data-kind={photo.kind} href={href} aria-label={label} title={label}>
    <Icon name="image" />
    <img className="photo-thumb" src={`/api/records/photos/${photo.id}?size=thumb`} alt="" loading="lazy" decoding="async" />
    <span aria-hidden="true"><b>{short}</b>{photo.angle && <small>{photo.angle}</small>}</span>
  </Link>;
}
