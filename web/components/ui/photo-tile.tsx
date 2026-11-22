import Link from "next/link";
import { Icon } from ".";
import { photoLabels, type Photo } from "../../lib/photo-metadata";

/** Плитка фото: снимок подгружается лениво через сервер после проверки прав, подпись типа — поверх. */
export function PhotoTile({ photo, href }: { photo: Photo; href: string }) {
  return <Link className="photo-tile" data-kind={photo.kind} href={href}>
    <Icon name="image" />
    <img className="photo-thumb" src={`/api/records/photos/${photo.id}`} alt="" loading="lazy" decoding="async" />
    <span>{photoLabels[photo.kind]}{photo.angle && ` · ${photo.angle}`}</span>
  </Link>;
}
