import { notFound } from "next/navigation";
import { can } from "../../../../lib/features";
import { cabinet, identifier, requireId } from "../../../../lib/practice";
import { progressPhotos } from "../../../../features/medical/progress-data";
import { PhotoPresentation } from "../../../../features/medical/presentation";

export const dynamic = "force-dynamic";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ course?: string }>;
}) {
  const id = requireId((await params).id),
    course = (await searchParams).course;
  if (!course || (course !== "other" && !identifier(course))) notFound();
  const photos = await cabinet(async (sql) => {
    if (!(await can("coursePhotos", sql))) notFound();
    const rows = await progressPhotos(sql, id);
    return rows.filter((p) => p.groupId === (course === "other" ? null : course));
  });
  if (!photos.length) notFound();
  return <PhotoPresentation clientId={id} photos={photos} />;
}
