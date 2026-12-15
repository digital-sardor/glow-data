import { createHmac } from "node:crypto";
import { DraftVault } from "../../components/ui/draft-vault";
import { NetworkState } from "../../components/ui/network-state";
import { GrowthTools } from "../../features/growth/launcher";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { CabinetNav } from "../../components/ui/shell";
import { ProfileProvider } from "../../components/ui/profile-menu";
import { Reveal, STREAMED } from "../../components/ui/reveal";
import { Toaster } from "../../components/ui/toast";
import { Suspense } from "react";
import { firstSteps } from "../../lib/first-steps";
import { PREF, readPrefs } from "../../lib/prefs";
import { HintsProvider } from "../../components/ui/once-hint";
import { hadSession, inCabinet } from "../../lib/session";
import { profileOf } from "../../lib/profile";
import { accessFor, openFeatures } from "../../lib/features";
import { FeatureProvider } from "../../features/tier/client";
import { readCabinetPolicy } from "../../lib/admin-cabinet";
import { Banner } from "../../components/ui";
import { logout } from "../auth-actions";

export default async function CabinetLayout({ children }: { children: ReactNode }) {
  const account = await inCabinet(async (sql, current, token) => {
    const [prefs, policy] = await Promise.all([readPrefs(sql), readCabinetPolicy(sql)]);
    const activeClients = accessFor("growthTools", policy.tier, policy.flags) === "open";
    const [[counts], steps, profile] = await Promise.all([
      sql<{ today: number; clients: number }[]>`select
      (select count(*) from glow.scheduled_rows(glow.business_date(),glow.business_date()) where status='booked')::int as today,
      (select count(*) from glow.clients ${activeClients ? sql`where archived_at is null` : sql``})::int as clients`,
      firstSteps(sql, prefs.get(PREF.financesSeen) === "1"), profileOf(sql),
    ]);
    return { ...current, seed:createHmac("sha256",token).update("glow.drafts.v1").digest("hex"), counts, policy, hints: prefs.hints, steps, profile };
  });
  if (!account) redirect(await hadSession() ? "/login?expired=1" : "/login");
  return <DraftVault seed={account.seed}><ProfileProvider value={{ tier: account.policy.tier, selfTier: account.policy.self_tier, email: account.email, name: account.profile?.name ?? null, title: account.profile?.title ?? null,
    logout, steps: { done: account.steps.done, total: account.steps.total } }}>
    <FeatureProvider open={openFeatures(account.policy)}><HintsProvider seen={account.hints}><div className="app">
      <a className="skip-link" href="#content">Перейти к содержимому</a>
      {/* Панель разделов стоит фиксированно, поэтому в разметке она после содержимого (находка T2-22):
          клавиша Tab идёт шапка → содержимое → разделы, а не через пять ссылок панели. */}
      <main className="app-main" id="content" tabIndex={-1}>
        <NetworkState />
        {account.policy.announcement && <div className="page"><Banner>{account.policy.announcement}</Banner></div>}
        {children}
      </main>
      <GrowthTools />
      <CabinetNav counts={account.counts} />
      <Reveal skip={STREAMED} />
      <Suspense fallback={null}><Toaster /></Suspense>
    </div></HintsProvider></FeatureProvider>
  </ProfileProvider></DraftVault>;
}
