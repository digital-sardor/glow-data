import Link from "next/link";
import { Stack } from "../../components/ui";
import type { Visit } from "../../lib/history";
import { photoLabels, type Photo } from "../../lib/photo-metadata";
import { dateText, money } from "../../lib/practice";

export function PhotoLinks({ photos }: { photos: Photo[] }) {
  if (!photos.length) return null;
  return <ul>{photos.map(photo => <li key={photo.id}>
    <Link href={`/cabinet/photos/${photo.id}`}>{photoLabels[photo.kind]}{photo.angle && ` · ${photo.angle}`}</Link>
  </li>)}</ul>;
}

export function VisitDetails({ visit }: { visit: Visit }) {
  return <Stack>
    <p>{dateText(visit.day)}</p>
    {visit.services.length > 0 && <ul>{visit.services.map(service => <li key={service.id}>
      {service.name} · {money(service.amount)}{service.reversed && " · Отменено"}
    </li>)}</ul>}
    {visit.stock.length > 0 && <ul>{visit.stock.map(item => <li key={item.id}>
      {item.name} · Партия {item.series} · {item.quantity} ({item.unit}){item.reversed && " · Списание отменено"}
    </li>)}</ul>}
    {visit.notes && <p>{visit.notes}</p>}
    <PhotoLinks photos={visit.photos} />
  </Stack>;
}
