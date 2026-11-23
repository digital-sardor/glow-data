import { features } from "../../lib/features";
import { randomUUID } from "node:crypto";
import { Banner, Disclosure, Field, Input, MoneyInput, Section, Select, Tag } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { PaymentMethod } from "../../app/cabinet/payment-fields";
import { cabinet, money } from "../../lib/practice";
import type { SlotProps } from "../tier/slots";
import { saveReminder, startCourse } from "./course-actions";

export async function coursePreview({ clientId }: SlotProps["client"]) {
  const [row] = await cabinet(
    (sql) => sql`select count(*)::int as count from glow.service_courses where client_id=${clientId}`,
  );
  return { label: "Курсов в карте клиентки", value: row.count };
}

export async function Courses({ clientId, date }: SlotProps["client"]) {
  const { courses, options } = await cabinet(async (sql) => ({
    courses:
      await sql`select sc.plan_id,p.name,p.status,count(st.id)::int as total,count(st.id) filter(where st.status='done')::int as done,
      case when pay.id is not null and not exists(select from glow.payments r where r.reversal_of=pay.id)
        then pay.amount_sum else 0 end as prepaid
      from glow.service_courses sc join glow.plans p on p.id=sc.plan_id left join glow.plan_steps st on st.plan_id=p.id
      left join glow.payments pay on pay.id=sc.payment_id where sc.client_id=${clientId}
      group by sc.plan_id,p.id,pay.id order by (p.status='active') desc,p.name,sc.plan_id`,
    options:
      await sql`select s.id,s.name,p.course_count,coalesce(p.course_price_sum,${features.plannedPrices.ready ? sql`glow.service_price_on(s.id,glow.business_date())` : sql`s.price_sum`}) as price
      from glow.services s join glow.service_passports p on p.service_id=s.id
      where p.course_count is not null and coalesce(p.course_price_sum,${features.plannedPrices.ready ? sql`glow.service_price_on(s.id,glow.business_date())` : sql`s.price_sum`}) is not null order by s.name`,
  }));
  if (!courses.length && !options.length) return null;
  return (
    <Section title="Курсы процедур" id="service-course" icon="course">
      {courses.map((c) => (
        <div className="lrow lrow-wrap" key={c.plan_id}>
          <div>
            <b>{c.name}</b>
            <p className="field-hint">Предоплата за курс · {money(c.prepaid)}</p>
          </div>
          <Tag tone={c.done === c.total ? "good" : "neutral"}>
            {c.done} из {c.total}
          </Tag>
        </div>
      ))}
      {options.length > 0 ? (
        <Disclosure summary="Начать курс" icon="plus">
          <MutationForm save={startCourse} submit="Создать курс" variant="primary" done="Курс сохранён">
            <input type="hidden" name="client" value={clientId} />
            <input type="hidden" name="key" value={randomUUID()} />
            <Field label="Услуга для курса">
              <Select name="service">
                {options.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {s.course_count} × {money(s.price)}
                  </option>
                ))}
              </Select>
            </Field>
            <Input label="Дата первой процедуры" type="date" name="start" defaultValue={date} required />
            <MoneyInput label="Предоплата за курс" name="prepaid" />
            <PaymentMethod />
            <p className="field-hint">Шаги появятся в плане клиентки. Предоплата поступит в её общий аванс.</p>
          </MutationForm>
        </Disclosure>
      ) : (
        <p className="field-hint">Для нового курса укажите в паспорте услуги число процедур, интервал и цену.</p>
      )}
    </Section>
  );
}
async function clientReminder(clientId: string) {
  const [row] = await cabinet(
    (sql) => sql`select note from glow.service_client_reminders where client_id=${clientId}`,
  );
  return String(row?.note ?? "");
}
export async function ReminderEditor({ clientId }: SlotProps["client"]) {
  const note = await clientReminder(clientId);
  return (
    <Disclosure id="service-reminder" summary="Вспомнить перед приёмом" icon="edit">
      <MutationForm save={saveReminder} submit="Сохранить заметку" done="Заметка сохранена">
        <input type="hidden" name="client" value={clientId} />
        <Field label="Напоминание специалисту" hint="Появится перед следующим приёмом этой клиентки.">
          <textarea name="note" maxLength={1000} defaultValue={note} />
        </Field>
      </MutationForm>
    </Disclosure>
  );
}
export async function Reminder({ clientId, visitId, status }: SlotProps["appointment"]) {
  if (visitId || status !== "booked") return null;
  const note = await clientReminder(clientId);
  return (
    note && (
      <div className="service-visit-field">
        <Banner icon="info">
          <b>Вспомнить перед приёмом.</b> {note}
        </Banner>
      </div>
    )
  );
}
