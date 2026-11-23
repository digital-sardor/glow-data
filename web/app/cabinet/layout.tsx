import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { CabinetNav } from "../../components/ui/shell";
import { ProfileProvider } from "../../components/ui/profile-menu";
import { Reveal, STREAMED } from "../../components/ui/reveal";
import { Toaster } from "../../components/ui/toast";
import { Suspense } from "react";
import { FINANCES_SEEN, firstSteps } from "../../lib/first-steps";
import { hadSession, inCabinet } from "../../lib/session";
import { profileOf } from "../../lib/profile";
import { logout } from "../auth-actions";

export default async function CabinetLayout({ children }: { children: ReactNode }) {
  const seen = (await cookies()).get(FINANCES_SEEN)?.value === "1";
  const account = await inCabinet(async (sql, current) => ({ ...current, steps: await firstSteps(sql, seen), profile: await profileOf(sql) }));
  if (!account) redirect(await hadSession() ? "/login?expired=1" : "/login");
  return <ProfileProvider value={{ email: account.email, name: account.profile?.name ?? null, title: account.profile?.title ?? null,
    logout, steps: { done: account.steps.done, total: account.steps.total } }}>
    <div className="app">
      <a className="skip-link" href="#content">Перейти к содержимому</a>
      {/* Панель разделов стоит фиксированно, поэтому в разметке она после содержимого (находка T2-22):
          клавиша Tab идёт шапка → содержимое → разделы, а не через пять ссылок панели. */}
      <main className="app-main" id="content" tabIndex={-1}>{children}</main>
      <CabinetNav />
      <Reveal skip={STREAMED} />
      <Suspense fallback={null}><Toaster /></Suspense>
    </div>
  </ProfileProvider>;
}
