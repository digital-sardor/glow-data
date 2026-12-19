import { initialPhotos } from "../../../../lib/initial-photos";
import { loadCabinetPage } from "../../../../lib/session";
import { notFound } from "next/navigation";
import { PhotoViewer, type ViewerPhoto } from "../../../../components/ui/photo-viewer";
import { cabinet, identifier, requireId } from "../../../../lib/practice";
import { dateText } from "../../../../lib/dates";
import { type PhotoKind } from "../../../../lib/photo-metadata";

/* Фото во весь экран (D-043): открытое фото и соседние фото того же клиента по порядку визитов.
   Сами снимки, как и раньше, — только через /api/records/photos после проверки кабинета, по короткой ссылке. */
const short: Record<PhotoKind, string> = { before: "До", after: "После", control: "Контроль" };
const long: Record<PhotoKind, string> = { before: "Фото до", after: "Фото после", control: "Контрольное фото" };

async function PhotoPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ back?: string }>;
}) {
  const id = requireId((await params).id);
  const data = await cabinet(async sql => {
    const [found] = await sql<{ client_id: string; appointment_id: string | null }[]>`
      select client_id, appointment_id from glow.photos where id = ${id} and uploaded_at is not null`;
    if (!found) notFound();
    const photos = await sql<{ id: string; kind: PhotoKind; angle: string; day: string }[]>`
      select p.id, p.kind, p.angle,
        coalesce(v.visited_on, a.scheduled_on, (p.created_at at time zone 'Asia/Tashkent')::date)::text as day
      from glow.photos p left join glow.visits v on v.id = p.visit_id left join glow.appointments a on a.id = p.appointment_id
      where p.client_id = ${found.client_id} and p.uploaded_at is not null
      order by 4, case p.kind when 'before' then 0 when 'after' then 1 else 2 end, p.angle, p.created_at, p.id`;
    return { ...found, photos };
  });
  const { back } = await searchParams;
  const parts = typeof back === "string" ? /^\/cabinet\/(?:appointments|clients)\/([a-f0-9-]+)(?:#(?:photos|history))?$/i.exec(back) : null;
  const fallback = data.appointment_id ? `/cabinet/appointments/${data.appointment_id}` : `/cabinet/clients/${data.client_id}`;
  const returnTo = parts && identifier(parts[1]) ? back! : fallback;
  const start = Math.max(0,data.photos.findIndex(photo=>photo.id===id));
  const links = await initialPhotos(data.photos.slice(Math.max(0,start-1),start+2).map(photo=>photo.id),false);
  const list: ViewerPhoto[] = data.photos.map(photo => ({
    id: photo.id, query: links[photo.id],
    caption: [short[photo.kind], photo.angle, dateText(photo.day)].filter(Boolean).join(" · "),
    alt: [long[photo.kind], photo.angle, dateText(photo.day)].filter(Boolean).join(", "),
  }));
  return <PhotoViewer photos={list} start={start} back={returnTo} />;
}

export default loadCabinetPage(PhotoPage);
