import { InboxScreen } from "../../../features/admin/inbox";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <InboxScreen params={await searchParams} />;
}
