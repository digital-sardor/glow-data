import { readDashboard } from "../../../features/admin/data";
import { Directory } from "../../../features/admin/directory";
import { Frame } from "../../../features/admin/parts";
import { today } from "../../../features/admin/model";
export default async function Page({ searchParams }: { searchParams: Promise<{ set?: string }> }) {
  const [{cabinets:rows, filters:saved},params] = await Promise.all([readDashboard("cabinets","filters"), searchParams]);
  return (
    <Frame section="cabinets">
      <Directory rows={rows} saved={saved} date={today()} initial={params.set} />
    </Frame>
  );
}
