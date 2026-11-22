import { Field, Input } from "../../../components/ui";

export type Client = { id: string; name: string; phone: string; source: string; contraindications: string; notes: string };

export function ClientFields({ client }: { client?: Client }) {
  return <>
    <Input label="Имя клиента" name="name" defaultValue={client?.name} maxLength={160} required />
    <Input label="Телефон" type="tel" name="phone" defaultValue={client?.phone} maxLength={64} />
    <Input label="Источник" name="source" defaultValue={client?.source} maxLength={160} />
    <Field label="Противопоказания"><textarea name="contraindications" defaultValue={client?.contraindications} maxLength={1000} /></Field>
    <Field label="Заметки"><textarea name="notes" defaultValue={client?.notes} maxLength={1000} /></Field>
  </>;
}
