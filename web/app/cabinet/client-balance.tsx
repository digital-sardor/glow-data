import { randomUUID } from "node:crypto";
import { Field, Input, Section } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import type { Totals } from "../../lib/balances";
import { money } from "../../lib/practice";
import { PaymentMethod } from "./payment-fields";
import { clientPayment } from "./visit-actions";

export function ClientBalance({ clientId, totals }: { clientId: string; totals: Totals }) {
  return <Section title="Деньги клиента" id="finances">
    <dl>
      <dt>Аванс</dt><dd data-testid="client-advance">{money(totals.advance)}</dd>
      <dt>Долг</dt><dd data-testid="client-debt">{money(totals.debt)}</dd>
    </dl>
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
  </Section>;
}
