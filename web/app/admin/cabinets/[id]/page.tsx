import { notFound } from "next/navigation";
import { reportsFor } from "../../../../features/admin/data";
import { type System } from "../../../../features/admin/model";
import { CabinetScreen } from "../../../../features/admin/cabinet";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const { id } = await params;
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) notFound();
  const [{cabinet:c, system:sys},query] = await Promise.all([reportsFor(id,"cabinet","system"), searchParams]);
  if (!c) notFound();
  return <CabinetScreen c={c} settings={sys.settings} editSubscription={query.edit === "subscription"} grantPro={query.edit === "pro"} />;
}
