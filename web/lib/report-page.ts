import { headers } from "next/headers";
import type { ReactElement } from "react";
import { loadCabinetPage } from "./session";

export type ReportBody = ((load: () => Promise<ReactElement>) => Promise<ReactElement>) | null;

function deferredElement() {
  let resolve!: (value: ReactElement) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<ReactElement>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

// A report has one Suspense boundary. Its header can stream as soon as access and the
// filters are checked. Its body uses the same page transaction and becomes visible after commit.
export function loadReportPage<P>(prepare: (props: P, body: ReportBody) => Promise<ReactElement>) {
  const complete = loadCabinetPage((props: P) => prepare(props, null));
  return async (props: P) => {
    // The previous report stays intact during a transition. Commit its replacement
    // together with the new filters, never a new name above old amounts.
    if ((await headers()).get("sec-fetch-dest") !== "document") return complete(props);
    const header = deferredElement();
    const body = deferredElement();
    // React receives the original rejected promise even if the browser disconnects before reading the slot.
    void body.promise.catch(() => {});
    let stream: (() => Promise<ReactElement>) | undefined;
    let headerSent = false;
    const finished = loadCabinetPage(async (input: P) => {
      const page = await prepare(input, load => {
        stream = load;
        return body.promise;
      });
      if (!stream) return { page };
      headerSent = true;
      header.resolve(page);
      return { page, content: await stream() };
    })(props).then(result => {
      if (result.content) body.resolve(result.content);
      return result.page;
    }, error => {
      if (headerSent) body.reject(error);
      throw error;
    });
    return Promise.race([header.promise, finished]);
  };
}
