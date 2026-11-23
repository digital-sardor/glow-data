import { Disclosure, Input, MoneyInput, Section } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { can } from "../../lib/features";
import { cabinet, dateText, money } from "../../lib/practice";
import { schedulePrice } from "./template-actions";
import { TemplateEditor } from "./template-editor";
import type { Template } from "./template-types";
import { TemplateVisit } from "./template-visit";
import type { SlotProps } from "../tier/slots";

export async function ExtraSettings({ id }: { id: string }) {
  const protocols = await can("protocols"),
    timers = await can("timers"),
    prices = await can("plannedPrices");
  if (!protocols && !timers && !prices) return null;
  const { template, planned } = await cabinet(async (sql) => ({
    template:
      protocols || timers
        ? (await sql<Template[]>`select fields,timers from glow.service_templates where service_id=${id}`)[0]
        : undefined,
    planned: prices
      ? await sql`select effective_on::text as day,price_sum from glow.service_prices
      where service_id=${id} and effective_on>glow.business_date() order by effective_on`
      : [],
  }));
  return (
    <div className="col">
      {protocols && (
        <Disclosure summary="Поля протокола" id="protocols" icon="edit">
          <TemplateEditor service={id} mode="protocols" fields={template?.fields ?? []} timers={[]} />
        </Disclosure>
      )}
      {timers && (
        <Disclosure summary="Таймеры процедуры" id="timers" icon="clock">
          <TemplateEditor service={id} mode="timers" timers={template?.timers ?? []} fields={[]} />
        </Disclosure>
      )}
      {prices && (
        <Disclosure summary="Повышение цены" id="plannedPrices" icon="cash">
          {planned.map((row) => (
            <MutationForm key={row.day} save={schedulePrice} submit="Отменить повышение">
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="cancel" value="1" />
              <input type="hidden" name="effective" value={row.day} />
              <p className="small">
                С {dateText(row.day)} · <b>{money(row.price_sum)}</b>
              </p>
            </MutationForm>
          ))}
          <MutationForm save={schedulePrice} submit="Запланировать повышение" done="Новая цена запланирована">
            <input type="hidden" name="id" value={id} />
            <Input type="date" name="effective" label="Дата новой цены" required />
            <MoneyInput label="Новая разовая цена" name="price" required />
          </MutationForm>
        </Disclosure>
      )}
    </div>
  );
}
async function FormTemplate({ mode }: { mode: "protocols" | "timers" }) {
  const items = await cabinet(
    (sql) => sql<Template[]>`select s.id,s.name,t.revision,
    ${mode === "protocols" ? sql`t.fields` : sql`'[]'::jsonb`} as fields,
    ${mode === "timers" ? sql`t.timers` : sql`'[]'::jsonb`} as timers
    from glow.service_templates t join glow.services s on s.id=t.service_id
    where jsonb_array_length(${mode === "protocols" ? sql`t.fields` : sql`t.timers`})>0`,
  );
  return <TemplateVisit items={[...items]} mode={mode} />;
}
export function ProtocolForm() {
  return <FormTemplate mode="protocols" />;
}
export function TimerForm() {
  return <FormTemplate mode="timers" />;
}
export async function ProtocolReceipt({ visitId }: SlotProps["appointment"]) {
  if (!visitId) return null;
  const [row] = await cabinet(
    (sql) =>
      sql<
        { answers: { label: string; value: string }[] }[]
      >`select answers from glow.service_protocol_results where visit_id=${visitId}`,
  );
  return (
    row && (
      <Section className="service-visit-field" title="Протокол процедуры" icon="edit">
        <dl className="facts">
          {row.answers.map((a, i) => (
            <div key={i}>
              <dt>{a.label}</dt>
              <dd>{a.value}</dd>
            </div>
          ))}
        </dl>
      </Section>
    )
  );
}
