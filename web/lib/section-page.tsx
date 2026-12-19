import { headers } from "next/headers";
import { Suspense, type ReactElement } from "react";
import { Skeleton } from "../components/ui/skeleton";

// A direct visit has no previous content to display. For in-app navigation
// keep the current screen and Pending indicator until the destination is ready.
// This avoids a second React commit delayed by the fallback reveal throttle.
export function sectionPage<P>(kind: "today" | "clients" | "stock" | "report", load: (props: P) => Promise<ReactElement>) {
  return async function Page(props: P) {
    const document = (await headers()).get("sec-fetch-dest") === "document";
    if (!document) return load(props);
    return <Suspense fallback={<Skeleton kind={kind} />}>{load(props)}</Suspense>;
  };
}
