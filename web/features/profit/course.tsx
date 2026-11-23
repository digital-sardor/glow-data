import { randomUUID } from "node:crypto";
import { ActionLink, Field, Input, MoneyInput, Section, Select } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { cabinet, dateText, money } from "../../lib/practice";
import type { SlotProps } from "../tier/slots";
import { saveDeposit, saveInstallments } from "./advanced-actions";
import { DuePayment } from "./payments";

export async function Installments({ clientId, date }: SlotProps["client"]) {
  const { plans, dues } = await cabinet(async (sql) => ({
    plans: await sql<
      { id: string; name: string; amount: string }[]
    >`select p.id,p.name,glow.course_to_finance(p.id)::text as amount
      from glow.plans p where p.client_id=${clientId} and p.status='active' and glow.course_to_finance(p.id)>0
      and not exists(select from glow.installment_schedules sc where sc.plan_id=p.id) order by p.name,p.id`,
    dues: await sql<
      {
        id: string;
        planId: string;
        name: string;
        position: number;
        day: string;
        sum: string;
        remaining: string;
        status: string;
      }[]
    >`
      select d.id,p.id as "planId",p.name,d.position,d.due_on::text as day,d.due_sum::text as sum,d.remaining::text,p.status
      from glow.profit_open_dues d join glow.plans p on p.id=d.plan_id where d.client_id=${clientId}
      order by d.due_on,d.id`,
  }));
  if (!plans.length && !dues.length) return null;
  const schedules = new Map<string, (typeof dues)[number][]>();
  for (const due of dues) {
    const rows = schedules.get(due.planId) ?? [];
    rows.push(due);
    schedules.set(due.planId, rows);
  }
  return (
    <Section
      id="installments"
      title="Рассрочка по курсу"
      description="Даты взносов появятся в договорённостях клиентки.">
      {plans.map((p) => (
        <details className="profit-fold" key={p.id}>
          <summary>
            {p.name} · разделить {money(p.amount)}
          </summary>
          <MutationForm save={saveInstallments} submit="Создать график взносов" done="График сохранён">
            <input type="hidden" name="plan" value={p.id} />
            <input type="hidden" name="key" value={randomUUID()} />
            <Input type="number" name="count" min={2} max={24} label="Сколько взносов" required />
            <Input type="date" name="start" defaultValue={date} label="Первый взнос" required />
            <Input type="number" name="interval" min={1} max={365} label="Дней между взносами" required />
          </MutationForm>
        </details>
      ))}
      {Array.from(schedules.entries()).map(([id, terms]) => {
        const next = terms.find((t) => Number(t.remaining) > 0);
        const paid = terms.filter((t) => Number(t.remaining) === 0).length;
        return (
          <div className="ui-stack" key={id}>
            <h3>{terms[0].name}</h3>
            <p>
              Получено взносов: {paid} из {terms.length}.
            </p>
            {next && next.status !== "stopped" && (
              <div>
                <p>
                  <b>{money(next.remaining)}</b> до {dateText(next.day)}
                </p>
                <details className="profit-fold">
                  <summary>Записать ближайший взнос</summary>
                  <DuePayment id={next.id} kind="installment" />
                </details>
              </div>
            )}
            {next?.status === "stopped" && <p>Курс остановлен. Проверьте итоговые расчёты с клиенткой.</p>}
            <details className="profit-fold">
              <summary>Весь график взносов</summary>
              <ol className="list">
                {terms.map((d) => (
                  <li className="lrow lrow-wrap" key={d.id}>
                    <span className="lrow-main">
                      {dateText(d.day)}
                      <small className="lrow-sub">
                        Взнос {d.position} ·{" "}
                        {Number(d.remaining) ? `осталось ${money(d.remaining)}` : "получен"}
                      </small>
                    </span>
                    <b className="money">{money(d.sum)}</b>
                  </li>
                ))}
              </ol>
            </details>
          </div>
        );
      })}
    </Section>
  );
}

export async function Deposit({ appointmentId, clientId, visitId, status }: SlotProps["appointment"]) {
  const entries = await cabinet(
    (sql) => sql<{ id: string; amount: string; day: string; reversed: boolean }[]>`
    select p.id,p.amount_sum::text as amount,p.recorded_on::text as day,
      exists(select from glow.payments where reversal_of=p.id) as reversed
    from glow.booking_deposits b join glow.payments p on p.id=b.payment_id
    where b.appointment_id=${appointmentId} order by p.recorded_on desc,p.id`
  );
  if ((visitId || status !== "booked") && !entries.length) return null;
  const active = entries.find((p) => !p.reversed);
  return (
    <Section id="booking-deposit" title="Бронь с предоплатой">
      {active && (
        <p>
          <b>{money(active.amount)}</b> получено {dateText(active.day)}. Платёж учтён на общем балансе клиентки.
        </p>
      )}
      {!active && entries.length > 0 && <p>Предыдущая предоплата отменена.</p>}
      {!active && !visitId && status === "booked" && (
        <details className="profit-fold">
          <summary>Внести предоплату за бронь</summary>
          <MutationForm save={saveDeposit} submit="Записать предоплату" done="Предоплата сохранена">
            <input type="hidden" name="booking" value={appointmentId} />
            <input type="hidden" name="key" value={randomUUID()} />
            <MoneyInput
              label="Получено за бронь"
              name="amount"
              hint="Платёж сразу попадёт на общий баланс клиентки."
              required
            />
            <Field label="Способ предоплаты">
              <Select name="method">
                <option value="transfer">Перевод</option>
                <option value="cash">Наличные</option>
                <option value="card">Карта</option>
              </Select>
            </Field>
          </MutationForm>
        </details>
      )}
      {entries.length > 0 && (
        <ActionLink href={`/cabinet/clients/${clientId}#finances`}>Расчёты клиентки</ActionLink>
      )}
    </Section>
  );
}
