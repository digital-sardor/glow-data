import { randomUUID } from "node:crypto";
import { Field, Input, Section, Stack } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import type { Totals } from "../../lib/balances";
import type { ClientEntry } from "../../lib/ledger-history";
import { dateText, money, paymentMethods } from "../../lib/practice";
import { adjustCharge } from "./finance-actions";
import { FinanceValues } from "./finance-values";
import { ReverseEntry } from "./ledger-controls";
import { PaymentMethod } from "./payment-fields";
import { clientPayment } from "./visit-actions";

const entryLabels = { receipt: "Поступление", refund: "Возврат", charge: "Начисление" };

export function ClientBalance({ clientId, totals, entries }: { clientId: string; totals: Totals; entries: ClientEntry[] }) {
  return <Section title="Деньги клиента" id="finances">
    <FinanceValues totals={totals} />
    <details><summary>Платёж или возврат</summary>
      <MutationForm save={clientPayment.bind(null, clientId)} submit="Сохранить платёж">
        <input type="hidden" name="key" value={randomUUID()} />
        <Field label="Операция"><select name="kind">
          <option value="receipt">Поступление</option>
          <option value="refund">Возврат</option>
        </select></Field>
        <Input label="Сумма, сум" name="amount" type="number" min={1} required />
        <PaymentMethod />
        <Input label="Примечание" name="note" maxLength={1000} />
      </MutationForm>
    </details>
    <details><summary>Корректировка начисления</summary>
      <MutationForm save={adjustCharge.bind(null, clientId)} submit="Записать корректировку">
        <input type="hidden" name="key" value={randomUUID()} />
        <Field label="Вид корректировки"><select name="direction">
          <option value="increase">Увеличить начисление</option>
          <option value="decrease">Уменьшить начисление</option>
        </select></Field>
        <Input label="Сумма корректировки, сум" name="amount" type="number" min={1} required />
        <Input label="Причина корректировки" name="note" maxLength={1000} required />
      </MutationForm>
    </details>
    <div id="client-ledger"><Stack>
      <h3>Платежи и начисления</h3>
      {entries.length ? <ul>{entries.map(entry => <li key={entry.id}>
        <p>{dateText(entry.day)} · {entry.reversal ? "Обратная запись" : entryLabels[entry.kind]} · {
          money(entry.kind === "refund" ? -BigInt(entry.amount) : entry.amount)
        }{entry.method && entry.method !== "unspecified" && ` · ${paymentMethods[entry.method]}`}</p>
        {entry.note && entry.note !== "Обратная запись" && <p>{entry.note}</p>}
        {entry.reversible ? <ReverseEntry ledger={entry.ledger} id={entry.id} clientId={clientId} /> :
          !entry.reversal && <p>Исправлено обратной записью.</p>}
      </li>)}</ul> : <p>Операций пока нет.</p>}
    </Stack></div>
  </Section>;
}
