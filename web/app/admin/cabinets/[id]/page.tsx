import { notFound } from "next/navigation";
import { readAdmin } from "../../../../features/admin/data";
import { type CabinetDetail } from "../../../../features/admin/model";
import { CabinetScreen } from "../../../../features/admin/cabinet";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) notFound();
  const c = await readAdmin<CabinetDetail | null>("cabinet", id);
  if (!c) notFound();
  return <CabinetScreen c={c} />;
}
