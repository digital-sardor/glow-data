import Link from "next/link";
import { notFound } from "next/navigation";
import { Stack } from "../../../../components/ui";
import { cabinet, requireId } from "../../../../lib/practice";
import { photoLabels, type Photo } from "../../../../lib/photo-metadata";

export default async function PhotoPage({ params }: { params: Promise<{ id: string }> }) {
  const id = requireId((await params).id);
  const photo = await cabinet(async sql => {
    const [found] = await sql<(Photo & { client_id: string; appointment_id: string | null })[]>`
      select id, kind, angle, client_id, appointment_id from glow.photos where id = ${id} and uploaded_at is not null`;
    if (!found) notFound();
    return found;
  });
  const label = photoLabels[photo.kind];
  return <Stack>
    <h1>{label}</h1>
    {photo.angle && <p>{photo.angle}</p>}
    <img src={`/api/records/photos/${id}`} alt={label} />
    <Link href={photo.appointment_id ? `/cabinet/appointments/${photo.appointment_id}` : `/cabinet/clients/${photo.client_id}`}>Назад</Link>
  </Stack>;
}
