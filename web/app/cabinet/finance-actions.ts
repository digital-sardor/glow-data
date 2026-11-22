"use server";

import type { LedgerName } from "../../lib/ledger-history";
import { field, formId, InputError, mutate, whole, type FormState } from "../../lib/practice";

export async function reverseLedger(ledger: LedgerName, id: string, clientId: string | null, _: FormState) {
  return mutate(async sql => {
    await sql`select glow.reverse_entry(${ledger}, ${id}, glow.business_date())`;
    return ledger === "stock" ? "/cabinet/stock#stock-history" : `/cabinet/clients/${clientId}#client-ledger`;
  });
}

export async function adjustCharge(clientId: string, _: FormState, data: FormData) {
  return mutate(async sql => {
    const key = formId(data, "key");
    const amount = whole(data, "amount", { min: 1, label: "Сумма корректировки" });
    const note = field(data, "note", 1000, true);
    const direction = field(data, "direction", 12, true);
    if (direction !== "increase" && direction !== "decrease") throw new InputError("Выберите вид корректировки.");
    await sql`
      insert into glow.charges (client_id, amount_sum, note, request_key)
      values (${clientId}, ${direction === "increase" ? amount : -amount}, ${note}, ${key})
      on conflict (cabinet_id, request_key) do nothing`;
    return `/cabinet/clients/${clientId}#client-ledger`;
  });
}
