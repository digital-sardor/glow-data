import Link from "next/link";
import { Icon } from ".";
import { photoLabels, type Photo } from "../../lib/photo-metadata";

/** Плитка фото: снимок подгружается лениво через сервер после проверки прав, подпись типа — поверх. */
export function PhotoTile({ photo, href }: { photo: Photo; href: string }) {
  const label = `${photoLabels[photo.kind]}${photo.angle ? ` · ${photo.angle}` : ""}`;
  // На плитке коротко («После · Учебный кадр»), полное имя — для экранного диктора и поиска.
  const short = label.replace(/^Фото (\S)/, (_, letter: string) => letter.toUpperCase());
  return <Link className="photo-tile" data-kind={photo.kind} href={href} aria-label={label} title={label}>
    <Icon name="image" />
    <img className="photo-thumb" src={`/api/records/photos/${photo.id}`} alt="" loading="lazy" decoding="async" />
    <span aria-hidden="true">{short}</span>
  </Link>;
}
