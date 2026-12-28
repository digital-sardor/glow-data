import { randomUUID } from "node:crypto";
import { Disclosure, Empty, Field, Input, MoneyInput, Section, Select, Tag } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import type { Totals } from "../../lib/balances";
import type { ClientEntry } from "../../lib/ledger-history";
import { dateText, money, paymentMethods } from "../../lib/practice";
import { adjustCharge } from "./finance-actions";
import { BalanceBar, FinanceValues } from "./finance-values";
import { ReverseEntry } from "./ledger-controls";
import { DayGroups, operationsText } from "../../components/ui/day-groups";
import { PaymentKindAmount, PaymentMethod } from "./payment-fields";
import { clientPayment } from "./visit-actions";

const entryLabels = { receipt: "Поступление", refund: "Возврат", charge: "Начисление" };
const entryTone = { receipt: "good", refund: "bad", charge: "neutral" } as const;

// Последние операции видны сразу, остальные — по раскрытию: карточка не растягивается на десятки экранов.
const VISIBLE = 6;
const plural = (count: number) => count % 10 === 1 && count % 100 !== 11 ? "операция"
  : [2, 3, 4].includes(count % 10) && ![12, 13, 14].includes(count % 100) ? "операции" : "операций";

function EntryItem({ entry, clientId }: { entry: ClientEntry; clientId: string }) {
  return <li className="entry">
    <div className="entry-row">
      <Tag tone={entry.reversal ? "outline" : entryTone[entry.kind]}>{entry.reversal ? "Обратная запись" : entryLabels[entry.kind]}</Tag>
      <span className="entry-date">{entry.method && entry.method !== "unspecified" ? paymentMethods[entry.method] : ""}</span>
      <b className={`entry-sum ${entry.kind === "refund" ? "money-neg" : ""}`}>{money(entry.kind === "refund" ? -BigInt(entry.amount) : entry.amount)}</b>
    </div>
    {entry.note && entry.note !== "Обратная запись" && <p className="small muted">{entry.note}</p>}
    {entry.reversible ? <ReverseEntry ledger={entry.ledger} id={entry.id} clientId={clientId} /> :
      !entry.reversal && <p className="small muted">Исправлено обратной записью.</p>}
  </li>;
}

export function ClientBalance({ clientId, totals, refundable, entries, pay = false }: { clientId: string; totals: Totals; refundable: number; entries: ClientEntry[]; pay?: boolean }) {
  return <Section title="Деньги клиента" id="finances" icon="advance" description="Аванс — обязательство перед клиентом, а не доход.">
    <BalanceBar totals={totals} />
    <FinanceValues totals={totals} />
    <div className="disclosures">
      <Disclosure summary="Платёж или возврат" icon="cash" open={pay} id="payment">
        <MutationForm save={clientPayment.bind(null, clientId, totals.debt, totals.advance)} submit="Сохранить платёж" variant="primary" icon="check" done="Платёж сохранён">
          <input type="hidden" name="key" value={randomUUID()} />
          <PaymentKindAmount key={pay ? "pay" : "form"} advance={Number(totals.advance)} refundable={refundable} autoFocus={pay} amount={pay && totals.debt !== "0" ? totals.debt : undefined} />
          <PaymentMethod />
          <Input label="Примечание" name="note" maxLength={1000} />
        </MutationForm>
      </Disclosure>
      <Disclosure summary="Корректировка начисления" icon="percent">
        <MutationForm save={adjustCharge.bind(null, clientId)} submit="Записать корректировку">
          <input type="hidden" name="key" value={randomUUID()} />
          <Field label="Вид корректировки"><Select name="direction">
            <option value="increase">Увеличить начисление</option>
            <option value="decrease">Уменьшить начисление</option>
          </Select></Field>
          <MoneyInput label="Сумма корректировки, сум" name="amount" min={1} required />
          <Input label="Причина корректировки" name="note" maxLength={1000} required />
        </MutationForm>
      </Disclosure>
    </div>
    <div id="client-ledger" className="stack-sm">
      <h3>Платежи и начисления</h3>
      {entries.length ? <>
        <DayGroups items={entries.slice(0, VISIBLE)} dayLabel={dateText} countLabel={operationsText} row={entry => <EntryItem key={entry.id} entry={entry} clientId={clientId} />} />
        {entries.length > VISIBLE && <Disclosure summary={`Ещё ${entries.length - VISIBLE} ${plural(entries.length - VISIBLE)}`} icon="clock" quiet>
          <DayGroups items={entries.slice(VISIBLE)} dayLabel={dateText} countLabel={operationsText} row={entry => <EntryItem key={entry.id} entry={entry} clientId={clientId} />} />
        </Disclosure>}
      </> : <Empty icon="cash" title="Операций пока нет.">Платёж появится после приёма или из формы выше.</Empty>}
    </div>
  </Section>;
}
