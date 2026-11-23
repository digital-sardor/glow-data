import { randomUUID } from "node:crypto";
import { ActionLink, Field, Input, MoneyInput, Section, Select } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { clientBalance } from "../../lib/balances";
import { cabinet, dateText, money } from "../../lib/practice";
import type { SlotProps } from "../tier/slots";
import { cashDay } from "./cash";
import { collectDue, promiseTransfer, reconcileCash } from "./payment-actions";

export async function CashCheck({ day }: { day: string }) {
  const c = await cabinet((sql) => cashDay(sql, day));
  return (
    <Section id="cash-check" title="Сверка наличных" description={dateText(day)}>
      {Boolean(c.incoming || c.outgoing || c.expenses) && <p>
        Поступило {money(c.incoming)}, выдано клиентам {money(c.outgoing)}, оплачено расходов{" "}
        {money(c.expenses)}.
      </p>}
      {c.last && (
        <p>
          <b>
            {c.last.expected === c.last.counted
              ? "При пересчёте всё сошлось"
              : `Расхождение при пересчёте: ${money(c.last.counted - c.last.expected)}`}
          </b>
          <br />
          По учёту на момент сверки {money(c.last.expected)}, пересчитано {money(c.last.counted)}.
        </p>
      )}
      <details className="profit-fold">
        <summary>Пересчитать кассу</summary>
        <MutationForm save={reconcileCash} submit="Сохранить сверку" done="Сверка сохранена">
          <input type="hidden" name="day" value={day} />
          <input type="hidden" name="key" value={randomUUID()} />
          <MoneyInput name="opening" label="Наличные на начало дня" defaultValue={c.last?.opening} required />
          <MoneyInput name="counted" label="Наличные при пересчёте" required />
        </MutationForm>
      </details>
    </Section>
  );
}

export function FinanceCash({ to, clientId }: SlotProps["finances"]) {
  return clientId ? null : <CashCheck day={to} />;
}

export function DuePayment({ id, kind }: { id: string; kind: "promise" | "installment" }) {
  return (
    <MutationForm
      submit={kind === "promise" ? "Перевод получен" : "Принять взнос"}
      save={collectDue}
      done="Платёж записан">
      <input type="hidden" name="due" value={id} />
      <input type="hidden" name="key" value={randomUUID()} />
      {kind === "installment" && (
        <Field label="Способ оплаты">
          <Select name="method">
            <option value="transfer">Перевод</option>
            <option value="cash">Наличные</option>
            <option value="card">Карта</option>
          </Select>
        </Field>
      )}
    </MutationForm>
  );
}

export async function Promises({ clientId, date }: SlotProps["client"]) {
  const { debt, dues } = await cabinet(async (sql) => ({
    debt: Number((await clientBalance(sql, clientId)).debt),
    dues: await sql<
      { id: string; due: string; remaining: string }[]
    >`select id,due_on::text as due,remaining::text from glow.profit_open_dues
      where client_id=${clientId} and kind='promise' and remaining>0 order by due_on,id`,
  }));
  if (!debt && !dues.length) return null;
  const free = Math.max(0, debt - dues.reduce((a, d) => a + Number(d.remaining), 0));
  return (
    <Section
      id="promises"
      title="Обещанные переводы"
      description="Поступление записывается, когда деньги пришли.">
      {dues.length > 0 && (
        <ul className="list">
          {dues.map((d) => (
            <li className="lrow lrow-wrap" key={d.id}>
              <span className="lrow-main">
                <b>{money(d.remaining)}</b>
                <small className="lrow-sub">До {dateText(d.due)}</small>
              </span>
              {debt > 0 && <DuePayment id={d.id} kind="promise" />}
            </li>
          ))}
        </ul>
      )}
      {free > 0 && (
        <details className="profit-fold">
          <summary>Обещала перевести</summary>
          <MutationForm save={promiseTransfer} submit="Запомнить срок" done="Напоминание сохранено">
            <input type="hidden" name="client" value={clientId} />
            <input type="hidden" name="key" value={randomUUID()} />
            <MoneyInput name="amount" label="Обещанная сумма" defaultValue={free} required />
            <Input name="due" label="Срок перевода" type="date" defaultValue={date} required />
          </MutationForm>
        </details>
      )}
    </Section>
  );
}

export async function AppointmentPromise({ clientId, visitId }: SlotProps["appointment"]) {
  if (!visitId || !Number((await cabinet((sql) => clientBalance(sql, clientId))).debt)) return null;
  return <ActionLink href={`/cabinet/clients/${clientId}#promises`}>Указать срок перевода</ActionLink>;
}
