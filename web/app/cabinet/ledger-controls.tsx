import { Disclosure } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import type { LedgerName } from "../../lib/ledger-history";
import { reverseLedger } from "./finance-actions";

export function ReverseEntry({ ledger, id, clientId = null }: { ledger: LedgerName; id: string; clientId?: string | null }) {
  // Записи денег и склада не правятся и не удаляются: отмена — новая запись с обратным знаком (правило 4).
  return <Disclosure summary="Отменить обратной записью" icon="reverse" quiet>
    <MutationForm save={reverseLedger.bind(null, ledger, id, clientId)} submit="Добавить обратную запись" icon="reverse">
      <p className="small muted">Эта запись останется в истории. Рядом появится такая же с обратным знаком, сегодняшним числом, и итоги пересчитаются.</p>
    </MutationForm>
  </Disclosure>;
}
