import { readAdmin } from "../../../features/admin/data";
import { Directory } from "../../../features/admin/directory";
import { Frame } from "../../../features/admin/parts";
import { type Cabinet, type SavedFilter, today } from "../../../features/admin/model";
export default async function Page({ searchParams }: { searchParams: Promise<{ set?: string }> }) {
  const [rows, saved, params] = await Promise.all([
    readAdmin<Cabinet[]>("cabinets"),
    readAdmin<SavedFilter[]>("filters"),
    searchParams,
  ]);
  return (
    <Frame section="cabinets">
      <Directory rows={rows} saved={saved} date={today()} initial={params.set} />
    </Frame>
  );
}
