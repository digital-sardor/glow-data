import { loadCabinetPage } from "../../../../lib/session";
import styles from "./list.module.css";
import { can } from "../../../../lib/features";
import { loadSlot } from "../../../../features/tier/outlet";
import { Reveal } from "../../../../components/ui/reveal";
import { ActionLink, PageHeader } from "../../../../components/ui";
import { HashSheet } from "../../../../components/ui/hash-sheet";
import { ProfileButton } from "../../../../components/ui/profile-menu";
import { MutationForm } from "../../../../components/ui/mutation-form";
import { directoryPage } from "../../../../lib/directory-page";
import { LOCAL_LIMIT, readState } from "../../../../components/clients/directory";
import { packClients } from "../../../../lib/client-list";
import { ClientsWorkspace } from "../../../../components/clients/workspace";
import { ClientProfileFields } from "../../../../components/clients/fields";
import { clientsText } from "../../../../components/clients/format";
import { cabinetTags, clientPulse, clientSummaries } from "../../../../lib/clients";
import { businessClock, cabinet } from "../../../../lib/practice";
import { saveClientProfile } from "../actions";

async function ClientsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const initial = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]));
  const data = await cabinet(async sql => {
    const clock = await businessClock(sql);
    const archive = await can("growthTools", sql);
    const summaries = clientSummaries(sql, clock.day, null, archive);
    const [clients, pulse, tags] = await Promise.all([
      summaries, clientPulse(sql, clock.day, archive, summaries), cabinetTags(sql, archive),
    ]);
    const state = readState(initial);
    if ((state.view === "table" || state.view === "board") && !await can("clientViews",sql)) state.view = "list";
    const first = clients.length > LOCAL_LIMIT ? directoryPage(clients, state, { open: initial.open }) : null;
    return { clock, archive, clients, pulse, tags, first };
  });
  const due = data.clients.filter(client => client.status === "due").length;
  const debts = data.clients.filter(client => Number(client.balance) < 0).length;
  const subtitle = data.clients.length
    ? [`В базе ${clientsText(data.clients.length)}`, due && `${due} пора написать`, debts && `${debts} с долгом`].filter(Boolean).join(" · ")
    : "База пока пустая";
  return <div className="page">
    <Reveal />
    <PageHeader title="Клиенты" subtitle={data.clients.length ? <span className="clients-summary">{subtitle}</span> : subtitle}
      actions={<>{data.archive && <ActionLink href="/cabinet/growth/archive" size="sm" variant="quiet">Архив</ActionLink>}
        <ActionLink href="#new-client" className={styles.create} variant="primary" size="sm" icon="plus" aria-label="Новый клиент" title="Новый клиент"><span>Новый клиент</span></ActionLink><ProfileButton place="head" search={false} /></>} />
    {await loadSlot({ name: "clients", context: { date: data.clock.day } })}
    <ClientsWorkspace first={data.first} rows={data.first ? [] : packClients(data.clients)} pulse={data.pulse} tags={data.tags} initial={initial} />
    {/* «Новый клиент» — по кнопке в шапке, листом (на ноутбуке — окном), а не формой внизу страницы. */}
    <HashSheet hash="#new-client" title="Новый клиент">
      <p className="sheet-lead">Хватит имени. Остальное можно добавить потом.</p>
      <MutationForm save={saveClientProfile.bind(null, null)} submit="Добавить клиента" variant="primary" icon="check" block>
        <ClientProfileFields tags={data.tags} compact />
      </MutationForm>
    </HashSheet>
  </div>;
}

export default loadCabinetPage(ClientsPage);
