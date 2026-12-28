import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { SessionBoundary } from "../../components/ui/session-boundary";
import { currentSessionMarker } from "../../lib/session";

// Passport and presentation pages perform their own scoped data reads.
export default async function MedicalLayout({ children }: { children: ReactNode }) {
  const marker = await currentSessionMarker();
  if (!marker) redirect("/login");
  return <><SessionBoundary marker={marker} />{children}</>;
}
