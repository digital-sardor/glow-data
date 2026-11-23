import { Reveal } from "../../../../components/ui/reveal";
import { ActionLink, Empty, PageHeader, Section } from "../../../../components/ui";
import { ProfileButton } from "../../../../components/ui/profile-menu";
import { ClientList, type ClientRow } from "../../../../components/ui/client-list";
import { MutationForm } from "../../../../components/ui/mutation-form";
import { cabinet } from "../../../../lib/practice";
import { saveClient } from "../../actions";
import { ClientFields } from "../client-fields";

export default async function ClientsPage() {
  const clients = await cabinet(sql => sql<ClientRow[]>`
    select c.id, c.name, c.phone,
      (select max(v.visited_on)::text from glow.visits v where v.client_id = c.id) as last,
      (select count(*)::int from glow.visits v where v.client_id = c.id) as visits,
      ((select coalesce(sum(case when p.kind = 'receipt' then p.amount_sum else -p.amount_sum end), 0) from glow.payments p where p.client_id = c.id)
        - (select coalesce(sum(ch.amount_sum), 0) from glow.charges ch where ch.client_id = c.id))::text as balance
    from glow.clients c order by c.name, c.id`);
  return <div className="page">
    <Reveal />
    <PageHeader title="Клиенты" subtitle={clients.length ? `В базе ${clients.length}` : "База пока пустая"}
      actions={<><ActionLink href="#new-client" variant="primary" size="sm" icon="plus">Новый клиент</ActionLink><ProfileButton place="head" /></>} />
    <div className="cols">
      <Section title="Все клиенты" icon="clients" count={clients.length}>
        {clients.length ? <ClientList clients={[...clients]} /> :
          <Empty icon="clients" title="Пока никого.">Запишите клиента на «Сегодня» — карточка создастся сама. Или добавьте вручную в форме «Новый клиент».</Empty>}
      </Section>
      <Section title="Новый клиент" id="new-client" icon="plus" className="col-sticky">
        <MutationForm save={saveClient.bind(null, null)} submit="Добавить клиента" variant="primary" icon="check"><ClientFields /></MutationForm>
      </Section>
    </div>
  </div>;
}
