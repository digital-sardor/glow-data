"use client";

import { useState } from "react";
import { useResultError } from "../../components/ui/mutation-form";
import { Field, Icon, MoneyInput, Select } from "../../components/ui";
import { fullNumber } from "../../lib/money-format";

export type PaymentMethodValue = "cash" | "transfer" | "card";

export function PaymentMethod({ value, onChange }: {
  value?: PaymentMethodValue;
  onChange?: (value: PaymentMethodValue) => void;
} = {}) {
  return <Field label="Способ оплаты"><Select name="method" value={value} defaultValue={value === undefined ? "cash" : undefined}
    onChange={event => onChange?.(event.target.value as PaymentMethodValue)}>
    <option value="cash">Наличные</option>
    <option value="transfer">Перевод</option>
    <option value="card">Карта</option>
  </Select></Field>;
}

// Минус — знаком «−», не дефисом (книга, «Число — прибор»).
const sum = (value: number) => fullNumber(value) + " сум"; // минус — «−», не дефис

/* Платёж или возврат в карточке клиента. Возврат больше аванса не запрещён (D-025), но требует подтверждения:
   видно, на сколько больше, и без флажка «Да, вернуть больше аванса» форма не отправится. */
export function PaymentKindAmount({ advance, refundable, amount: initial, autoFocus, kind: initialKind = "receipt" }: {
  advance: number; refundable: number; amount?: string; autoFocus?: boolean; kind?: "receipt" | "refund";
}) {
  const [kind, setKind] = useState(initialKind);
  const [amount, setAmount] = useState(initial ?? "");
  const value = Number(amount) || 0;
  const over = kind === "refund" && value > advance ? value - advance : 0;
  const serverError = useResultError();
  const exceedsPaid = kind === "refund" && value > refundable;
  const fieldError = exceedsPaid && !serverError.includes("Можно вернуть до");
  return <>
    <Field label="Операция"><Select name="kind" value={kind} onChange={event => setKind(event.target.value as "receipt" | "refund")}>
      <option value="receipt">Поступление</option>
      <option value="refund">Возврат</option>
    </Select></Field>
    <MoneyInput label="Сумма, сум" name="amount" min={1} required autoFocus={autoFocus} value={amount} onChange={event => setAmount(event.target.value)}
      aria-invalid={exceedsPaid || undefined} aria-describedby={fieldError ? "refund-limit" : undefined}
      hint={kind === "refund" && !over && !exceedsPaid ? (advance > 0 ? `В авансе ${sum(advance)}.` : "Аванса у клиента нет.") : undefined} />
    {fieldError && <p id="refund-limit" className="field-error" role="alert">Сумма возврата больше оставшихся оплат клиентки. Можно вернуть до {sum(refundable)}.</p>}
    {over > 0 && !exceedsPaid && <div className="refund-warn" role="alert">
      <Icon name="warn" />
      <div>
        <b>Возврат больше аванса на {sum(over)}</b>
        <p>{advance > 0 ? `В авансе ${sum(advance)}, возвращаете ${sum(value)}.` : `Аванса нет, возвращаете ${sum(value)}.`} Долг увеличится на {sum(over)}. Если услугу начислили по ошибке, отмените начисление обратной записью в «Платежах и начислениях».</p>
        <label className="check-row"><input key={`${amount}-${advance}`} type="checkbox" name="confirmOver" required /><span>Да, вернуть больше аванса</span></label>
      </div>
    </div>}
  </>;
}
