import Link from "next/link";
import { notFound } from "next/navigation";
import { Stack } from "../../../../components/ui";
import { cabinet, identifier, requireId } from "../../../../lib/practice";
import { photoLabels, type Photo } from "../../../../lib/photo-metadata";

export default async function PhotoPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ back?: string }>;
}) {
  const id = requireId((await params).id);
  const photo = await cabinet(async sql => {
    const [found] = await sql<(Photo & { client_id: string; appointment_id: string | null })[]>`
      select id, kind, angle, client_id, appointment_id from glow.photos where id = ${id} and uploaded_at is not null`;
    if (!found) notFound();
    return found;
  });
  const label = photoLabels[photo.kind];
  const { back } = await searchParams;
  const parts = typeof back === "string" ? /^\/cabinet\/(?:appointments|clients)\/([a-f0-9-]+)$/i.exec(back) : null;
  const fallback = photo.appointment_id ? `/cabinet/appointments/${photo.appointment_id}` : `/cabinet/clients/${photo.client_id}`;
  const returnTo = parts && identifier(parts[1]) ? back : fallback;
  return <Stack>
    <h1>{label}</h1>
    {photo.angle && <p>{photo.angle}</p>}
    <img src={`/api/records/photos/${id}`} alt={label} />
    <Link href={returnTo ?? fallback}>Назад</Link>
  </Stack>;
}
