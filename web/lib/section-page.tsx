import { headers } from "next/headers";
import { Suspense, type ReactElement } from "react";
import { Skeleton } from "../components/ui/skeleton";

// Streaming the placeholder immediately can defer the real content by a
// full React reveal interval, even when SQL has already finished. Give the
// page a chance to render in the initial response. Slow reads still stream.
export function sectionPage<P>(kind: "today" | "clients" | "stock" | "report" | "finances", load: (props: P) => Promise<ReactElement>) {
  return async function Page(props: P) {
    const document = (await headers()).get("sec-fetch-dest") === "document";
    if (!document) return load(props);
    const content = load(props);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const page = await Promise.race([
        content,
        new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 350); }),
      ]);
      return page ?? <Suspense fallback={<Skeleton kind={kind} />}>{content}</Suspense>;
    } finally {
      clearTimeout(timer);
    }
  };
}
