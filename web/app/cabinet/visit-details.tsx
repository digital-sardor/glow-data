"use client";

import { formatQty } from "../../features/stock2/quantity";
import { Icon, Money, Tag } from "../../components/ui";
import type { Visit } from "../../lib/history";
import type { Photo } from "../../lib/photo-metadata";
import { PhotoTile } from "../../components/ui/photo-tile";
import { dateText } from "../../lib/dates";

export function PhotoLinks({ photos, back }: { photos: Photo[]; back?: string }) {
  if (!photos.length) return null;
  return <ul className="photos">{photos.map(photo => <li key={photo.id}>
    <PhotoTile photo={photo} href={`/cabinet/photos/${photo.id}${back ? "?" + new URLSearchParams({ back }) : ""}`} />
  </li>)}</ul>;
}

export function VisitDetails({ visit, back, showDate = true }: { visit: Visit; back?: string; showDate?: boolean }) {
  return <div className="stack-sm">
    {showDate && <p className="t-date">{dateText(visit.day)}</p>}
    {(visit.services.length > 0 || visit.stock.length > 0) && <ul className="lines">
      {visit.services.map(service => <li key={service.id} className={service.reversed ? "reversed" : undefined}>
        <Icon name="sparkle" />
        <span>{service.name} · <Money value={service.amount} /></span>
        {service.reversed && <Tag tone="outline">Отменено</Tag>}
      </li>)}
      {visit.stock.map(item => <li key={item.id} className={item.reversed ? "reversed" : undefined}>
        <Icon name="syringe" />
        <span>{item.name} · <span className="nowrap">Партия {item.series}</span> · {formatQty(Math.round(item.quantity * 1000), item.unit)}{item.reversed && " · Списание отменено"}</span>
      </li>)}
    </ul>}
    {visit.notes && <p className="small muted">{visit.notes}</p>}
    <PhotoLinks photos={visit.photos} back={back} />
  </div>;
}
