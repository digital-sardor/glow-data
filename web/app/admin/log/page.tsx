import { JournalScreen } from "../../../features/admin/journal";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <JournalScreen params={await searchParams} />;
}
