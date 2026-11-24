import { SalesScreen } from "../../../features/admin/sales";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <SalesScreen params={await searchParams} />;
}
