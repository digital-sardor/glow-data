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
import { PREF, parsePreferences } from "../../lib/prefs";
import { HintsProvider } from "../../components/ui/once-hint";
import { SessionBoundary } from "../../components/ui/session-boundary";
import { hadSession, inCabinet, sessionMarker } from "../../lib/session";
import { accessFor, openFeatures } from "../../lib/features";
import { FeatureProvider } from "../../features/tier/client";
import type { CabinetPolicy } from "../../lib/admin-cabinet";
import { Banner } from "../../components/ui";
import { logout } from "../auth-actions";

export default async function CabinetLayout({ children }: { children: ReactNode }) {
  const account = await inCabinet(async (sql, current, token) => {
    // One statement snapshot for the shell. No client rows or photos leave the database.
    const [row] = await sql<{
      policy: CabinetPolicy; prefs: {key:string;value:string}[];
      today:number; clients:number; active:number; done:number;
      name:string|null; title:string|null;
    }[]>`select glow.panel_policy() as policy,
      (select coalesce(json_agg(json_build_object('key',key,'value',value)), '[]') from glow.cabinet_prefs) as prefs,
      (select count(*) from glow.appointments_in_period(glow.business_date(),glow.business_date()) d
        join glow.appointments a on a.id=d.appointment_id where a.status='booked')::int as today,
      c.clients, c.active, p.owner_name as name, p.cabinet_title as title,
      ((c.clients>0)::int + exists(select from glow.batches)::int +
       exists(select from glow.visits)::int + exists(select from glow.agreements)::int) as done
      from (select count(*)::int as clients, (count(*) filter(where archived_at is null))::int as active from glow.clients) c
      left join glow.profiles p on p.cabinet_id=glow.current_cabinet()`;
    const prefs = parsePreferences(row.prefs);
    const {policy} = row;
    const counts = {today:row.today, clients:accessFor("growthTools",policy.tier,policy.flags)==="open" ? row.active : row.clients};
    const steps = {done:row.done + Number(prefs.get(PREF.financesSeen)==="1"),total:5};
    const profile = {name:row.name,title:row.title};
    return { ...current, marker: sessionMarker(token), seed:createHmac("sha256",token).update("glow.drafts.v1").digest("hex"), counts, policy, hints: prefs.hints, steps, profile };
  });
  if (!account) redirect(await hadSession() ? "/login?expired=1" : "/login");
  return <DraftVault seed={account.seed}><SessionBoundary marker={account.marker} /><ProfileProvider value={{ tier: account.policy.tier, selfTier: account.policy.self_tier, email: account.email, name: account.profile?.name ?? null, title: account.profile?.title ?? null,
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
