import { Banner, Section } from "../../components/ui";
import { cabinet, money } from "../../lib/practice";
import type { SlotProps } from "../tier/slots";
import { DiscountField } from "./visit-inputs";

export function DiscountInput() {
  return <DiscountField />;
}

async function monthlyDiscounts({ to: date, clientId }: SlotProps["finances"]) {
  const [s] = await cabinet(
    (sql) => sql`select coalesce(sum(c.discount_sum),0)::text as total,count(*)::int as count
    from glow.charges c where c.recorded_on>=date_trunc('month',${date}::date)
    and c.recorded_on < date_trunc('month',${date}::date)+interval '1 month'
    and (${clientId}::uuid is null or c.client_id=${clientId}::uuid) and c.discount_sum>0
    and c.reversal_of is null and not exists(select from glow.charges r where r.reversal_of=c.id)`,
  );
  return s;
}
export async function discountsPreview(props: SlotProps["finances"]) {
  const s = await monthlyDiscounts(props);
  return { label: "Приёмов со скидкой за выбранный месяц", value: s.count };
}
export async function DiscountSummary(props: SlotProps["finances"]) {
  const s = await monthlyDiscounts(props);
  const date = props.to;
  const month = new Intl.DateTimeFormat("ru-RU", { year: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(date + "T00:00:00Z"),
  );
  return (
    <Section title="Скидки за месяц" id="service-discounts" icon="tag" description={month}>
      <b className="money">{money(s.total)}</b>
      <p className="field-hint">Приёмов со скидкой · {s.count}</p>
    </Section>
  );
}
export async function ClosedDiscount({ visitId }: SlotProps["appointment"]) {
  if (!visitId) return null;
  const [row] = await cabinet(
    (sql) =>
      sql`select discount_reason from glow.service_visit_details where visit_id=${visitId} and discount_reason<>''`,
  );
  return (
    row && (
      <div className="service-visit-field">
        <Banner icon="tag">
          <b>Причина скидки.</b> {row.discount_reason}
        </Banner>
      </div>
    )
  );
}
export async function UsageReceipt({ visitId }: SlotProps["appointment"]) {
  if (!visitId) return null;
  const [row] = await cabinet(
    (sql) => sql`select t.name,t.unit,d.norm_milli,-sum(m.quantity_milli) as actual
    from glow.service_visit_details d join glow.products t on t.id=d.product_id join glow.batches b on b.product_id=t.id
    join glow.stock_movements m on m.batch_id=b.id and m.visit_id=d.visit_id
    where d.visit_id=${visitId} group by t.id,d.norm_milli having -sum(m.quantity_milli)>d.norm_milli`,
  );
  if (!row) return null;
  const qty = (m: number) => (Number(m) / 1000).toLocaleString("ru-RU", { maximumFractionDigits: 3 });
  return (
    <div className="service-visit-field">
      <Banner tone="warn" icon="syringe">
        <b>Перерасход · {row.name}.</b> Использовано {qty(row.actual)} {row.unit}, норма на момент приёма —{" "}
        {qty(row.norm_milli)} {row.unit}.
      </Banner>
    </div>
  );
}
