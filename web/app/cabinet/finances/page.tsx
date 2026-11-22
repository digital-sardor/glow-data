import { notFound } from "next/navigation";
import { Button, Field, Input, Notice, Row, Section, Stack } from "../../../components/ui";
import { totalsFor } from "../../../lib/balances";
import { businessClock, cabinet, identifier, validDay } from "../../../lib/practice";
import { FinanceValues } from "../finance-values";

export default async function FinancesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const data = await cabinet(async sql => {
    const { day } = await businessClock(sql);
    const from = params.from ?? day.slice(0, 7) + "-01";
    const to = params.to ?? day;
    const client = params.client || null;
    const clients = await sql<{ id: string; name: string }[]>`select id, name from glow.clients order by name, id`;
    if (client !== null && (typeof client !== "string" || !identifier(client) || !clients.some(item => item.id === client))) notFound();
    const validFrom = typeof from === "string" && validDay(from) ? from : "";
    const validTo = typeof to === "string" && validDay(to) ? to : "";
    const valid = validFrom && validTo && validFrom <= validTo;
    return {
      from: validFrom, to: validTo, client, clients,
      totals: valid ? await totalsFor(sql, client, validFrom, validTo) : null,
    };
  });
  return <Stack>
    <h1>Финансы</h1>
    <form action="/cabinet/finances" method="get" className="ui-stack">
      <Row>
        <Input label="Период с" type="date" name="from" defaultValue={data.from} required />
        <Input label="Период по" type="date" name="to" defaultValue={data.to} required />
      </Row>
      {data.clients.length > 0 && <Field label="По клиенту"><select name="client" defaultValue={data.client ?? ""}>
        <option value="">Весь кабинет</option>
        {data.clients.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}
      </select></Field>}
      <div><Button>Показать финансы</Button></div>
    </form>
    {data.totals ? <Section title="Сводка за период"><FinanceValues totals={data.totals} period /></Section> :
      <Notice error>Проверьте даты. Начало периода должно быть раньше окончания или совпадать с ним.</Notice>}
  </Stack>;
}
