import Link from "next/link";
import { Section, Stack } from "../../../components/ui";
import { MutationForm } from "../../../components/ui/mutation-form";
import { cabinet } from "../../../lib/practice";
import { saveClient } from "../actions";
import { ClientFields } from "./client-fields";

export default async function ClientsPage() {
  const clients = await cabinet(sql => sql<{ id: string; name: string }[]>`
    select id, name from glow.clients order by name, id`);
  return <Stack>
    <h1>Клиенты</h1>
    {clients.length ? <ul>{clients.map(client => <li key={client.id}>
      <Link href={`/cabinet/clients/${client.id}`}>{client.name}</Link>
    </li>)}</ul> : <p>Клиентов пока нет.</p>}
    <Section title="Новый клиент">
      <MutationForm save={saveClient.bind(null, null)} submit="Добавить клиента"><ClientFields /></MutationForm>
    </Section>
  </Stack>;
}
