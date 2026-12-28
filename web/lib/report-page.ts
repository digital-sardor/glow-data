import type { ReactElement } from "react";
import { loadCabinetPage } from "./session";
import { sectionPage } from "./section-page";

// Keep the report header, filters and figures within one scoped transaction.
// Only the outer page controls the first-load placeholder.
export function loadReportPage<P>(kind: "report" | "finances", load: (props: P) => Promise<ReactElement>) {
  return sectionPage(kind, loadCabinetPage(load));
}
