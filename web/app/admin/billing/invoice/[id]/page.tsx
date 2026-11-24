import { notFound } from "next/navigation";
import { ActionLink, PageHeader, Section } from "../../../../../components/ui";
import { readAdmin } from "../../../../../features/admin/data";
import { cabinetName, cabinetUrl, day, money, tiers, today, type Billing, type CabinetDetail, type System } from "../../../../../features/admin/model";
import { Frame } from "../../../../../features/admin/parts";
import { PrintInvoice } from "../../../../../features/admin/print-invoice";

export default async function Page({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ annual?: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const [cabinet, { settings }, billing, query] = await Promise.all([
    readAdmin<CabinetDetail | null>("cabinet", id), readAdmin<System>("system"), readAdmin<Billing>("payments"), searchParams,
  ]);
  if (!cabinet) notFound();
  const tariff = billing.tariffs.find(row => row.tier === cabinet.assigned_tier);
  const annual = query.annual === "1" && tariff?.annual_price_sum != null;
  const amount = annual ? tariff.annual_price_sum : cabinet.price_sum ?? tariff?.price_sum ?? null;
  const months = annual ? 12 : cabinet.period_months ?? tariff?.period_months;
  const ready = amount != null && !!settings.invoice_details.trim();
  return <Frame section="billing">
    <div className="adm-print-controls stack-sm">
      <PageHeader title="Счёт на оплату" back={cabinetUrl(id)} backLabel="К кабинету" actions={ready && <PrintInvoice />} />
      {!ready && <p className="small muted">Для печати укажите реквизиты исполнителя и цену тарифа.</p>}
      {(!ready || tariff?.annual_price_sum != null) && <div className="row">
        {tariff?.annual_price_sum != null && <ActionLink href={annual ? "?" : "?annual=1"} size="sm">
          {annual ? "Текущий период" : "На год"}
        </ActionLink>}
        {!ready && <ActionLink href="/admin/system?view=settings#service" size="sm">Реквизиты исполнителя</ActionLink>}
      </div>}
    </div>
    <Section title={"Счёт на оплату от " + day(today())} className="invoice">
      <div className="invoice-parties">
        <div>
          <h3>Исполнитель</h3>
          <p>{settings.service_name}</p>
          {settings.invoice_details && <p className="admin-text">{settings.invoice_details}</p>}
          {settings.owner_contact && <p>{settings.owner_contact}</p>}
        </div>
        <div>
          <h3>Плательщик</h3>
          <p>{cabinetName(cabinet)}</p>
          {cabinet.owner_name && cabinet.owner_name !== cabinetName(cabinet) && <p>{cabinet.owner_name}</p>}
        </div>
      </div>
      <table className="diff"><thead><tr><th scope="col">Услуга</th><th scope="col">Сумма</th></tr></thead>
        <tbody><tr><th scope="row">Подписка {tiers[cabinet.assigned_tier]}{months ? " · " + months + " мес." : ""}</th><td>{money(amount)}</td></tr></tbody>
      </table>
      <p><strong>Итого · {money(amount)}</strong></p>
    </Section>
  </Frame>;
}
