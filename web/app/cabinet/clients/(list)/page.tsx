import { FeatureSlot } from "../../../../features/tier/outlet";
import { Reveal } from "../../../../components/ui/reveal";
import { ActionLink, PageHeader } from "../../../../components/ui";
import { HashSheet } from "../../../../components/ui/hash-sheet";
import { ProfileButton } from "../../../../components/ui/profile-menu";
import { MutationForm } from "../../../../components/ui/mutation-form";
import { ClientsWorkspace } from "../../../../components/clients/workspace";
import { ClientProfileFields } from "../../../../components/clients/fields";
import { clientsText } from "../../../../components/clients/format";
import { cabinetTags, clientPulse, clientSummaries } from "../../../../lib/clients";
import { businessClock, cabinet } from "../../../../lib/practice";
import { saveClientProfile } from "../actions";

export default async function ClientsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const initial = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]));
  const data = await cabinet(async sql => {
    const clock = await businessClock(sql);
    return {
      clock,
      clients: await clientSummaries(sql, clock.day),
      pulse: await clientPulse(sql, clock.day),
      tags: await cabinetTags(sql),
    };
  });
  const due = data.clients.filter(client => client.status === "due").length;
  const debts = data.clients.filter(client => Number(client.balance) < 0).length;
  const subtitle = data.clients.length
    ? [`В базе ${clientsText(data.clients.length)}`, due && `${due} пора написать`, debts && `${debts} с долгом`].filter(Boolean).join(" · ")
    : "База пока пустая";
  return <div className="page">
    <Reveal />
    <PageHeader title="Клиенты" subtitle={subtitle}
      actions={<><ActionLink href="#new-client" variant="primary" size="sm" icon="plus">Новый клиент</ActionLink><ProfileButton place="head" /></>} />
    <FeatureSlot name="clients" context={{ date: data.clock.day }} />
    <ClientsWorkspace clients={data.clients} pulse={data.pulse} today={data.clock.day} tags={data.tags} initial={initial} />
    {/* «Новый клиент» — по кнопке в шапке, листом (на ноутбуке — окном), а не формой внизу страницы. */}
    <HashSheet hash="#new-client" title="Новый клиент">
      <p className="sheet-lead">Хватит имени. Остальное можно добавить потом.</p>
      <MutationForm save={saveClientProfile.bind(null, null)} submit="Добавить клиента" variant="primary" icon="check" block>
        <ClientProfileFields tags={data.tags} compact />
      </MutationForm>
    </HashSheet>
  </div>;
}
