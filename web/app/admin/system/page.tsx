import { SystemScreen } from "../../../features/admin/system";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <SystemScreen params={await searchParams} />;
}
