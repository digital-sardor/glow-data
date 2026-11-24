import { ProductScreen } from "../../../features/admin/product";

export default async function Page({ searchParams }: { searchParams: Promise<{ feature?: string; idea?: string }> }) {
  return <ProductScreen params={await searchParams} />;
}
