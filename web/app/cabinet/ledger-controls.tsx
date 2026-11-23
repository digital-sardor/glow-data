import { Icon } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import type { LedgerName } from "../../lib/ledger-history";
import { reverseLedger } from "./finance-actions";

/* Записи денег и склада не правятся и не удаляются: отмена — новая запись с обратным знаком (правило 4).
   В строке — только тихий значок «⋯» справа от суммы (критик F, D.md: ссылка повторялась у каждой операции);
   по нажатию строка раскрывается: пояснение и кнопка «Добавить обратную запись». */
export function ReverseEntry({ ledger, id, clientId = null }: { ledger: LedgerName; id: string; clientId?: string | null }) {
  return <details className="row-menu">
    <summary title="Отменить обратной записью">
      <Icon name="more" /><span className="row-menu-label">Отменить обратной записью</span><Icon name="chevron-down" className="chev" />
    </summary>
    <div className="row-menu-body">
      <MutationForm save={reverseLedger.bind(null, ledger, id, clientId)} submit="Добавить обратную запись" icon="reverse">
        <p className="small muted">Эта запись останется в истории. Рядом появится такая же с обратным знаком, сегодняшним числом, и итоги пересчитаются.</p>
      </MutationForm>
    </div>
  </details>;
}
