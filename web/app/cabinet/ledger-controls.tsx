import { Disclosure } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import type { LedgerName } from "../../lib/ledger-history";
import { reverseLedger } from "./finance-actions";

export function ReverseEntry({ ledger, id, clientId = null }: { ledger: LedgerName; id: string; clientId?: string | null }) {
  return <Disclosure summary="Исправить запись" icon="reverse" quiet>
    <MutationForm save={reverseLedger.bind(null, ledger, id, clientId)} submit="Добавить обратную запись" icon="reverse">
      <p className="small muted">Операция останется в истории. Обратная запись будет датирована сегодняшним днём.</p>
    </MutationForm>
  </Disclosure>;
}
