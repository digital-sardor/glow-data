import { Button, Empty, Input, PageHeader, Section } from "../../../components/ui";
import { readAdmin } from "../../../features/admin/data";
import { cabinetName, cabinetUrl, day, money, type Billing, type Cabinet, type Sales } from "../../../features/admin/model";
import { Frame, ListRow } from "../../../features/admin/parts";

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const raw = (await searchParams).q;
  const query = typeof raw === "string" ? raw.trim().slice(0, 120) : "";
  const [cabinets, sales, billing] = query.length >= 2 ? await Promise.all([
    readAdmin<Cabinet[]>("cabinets"), readAdmin<Sales>("sales"), readAdmin<Billing>("payments"),
  ]) : [[], { leads: [] }, { payments: [] }] as const;
  const match = (...values: (string | number | null)[]) => values.some(value =>
    value != null && String(value).toLocaleLowerCase("ru").includes(query.toLocaleLowerCase("ru")));
  const names = new Map(cabinets.map(c => [c.cabinet_id, cabinetName(c)]));
  const results = [
    { title: "Кабинеты", rows: cabinets.filter(c => match(c.cabinet_title, c.owner_name, c.email, c.contact))
      .map(c => ({ id: c.cabinet_id, title: cabinetName(c), sub: c.owner_name || c.email, href: cabinetUrl(c.cabinet_id) })) },
    { title: "Лиды", rows: sales.leads.filter(l => match(l.name, l.contact, l.source))
      .map(l => ({ id: l.id, title: l.name, sub: l.source || l.contact, href: "/admin/sales/leads/" + l.id })) },
    { title: "Оплаты", rows: billing.payments.filter(p => match(p.id, p.promo_code ?? null, p.amount_sum, money(p.amount_sum), p.paid_on, names.get(p.cabinet_id) ?? null))
      .map(p => ({ id: p.id, title: money(p.amount_sum), sub: (names.get(p.cabinet_id) || "Кабинет") + " · " + day(p.paid_on), href: "/admin/billing?entry=" + p.id + "#ledger" })) },
  ];
  return <Frame section="overview">
    <PageHeader title="Поиск по панели" />
    <form className="adm-journal-filters" method="get">
      <Input label="Запрос" type="search" name="q" defaultValue={query} minLength={2} maxLength={120} required />
      <Button type="submit">Найти</Button>
    </form>
    {query.length >= 2 && (results.some(group => group.rows.length) ? results.map(group => group.rows.length > 0 &&
      <Section key={group.title} title={group.title} count={group.rows.length}>
        <ul className="list">{group.rows.slice(0, 20).map(row => <ListRow key={row.id} {...row} />)}</ul>
        {group.rows.length > 20 && <p className="small muted">Первые 20 совпадений. Уточните запрос.</p>}
      </Section>) : <Empty title="Совпадений нет">Попробуйте имя, почту, номер оплаты или сумму.</Empty>)}
  </Frame>;
}
