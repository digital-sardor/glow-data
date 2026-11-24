import { BillingScreen } from "../../../features/admin/billing";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <BillingScreen params={await searchParams} />;
}
