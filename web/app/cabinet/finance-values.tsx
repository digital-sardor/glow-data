import type { Totals } from "../../lib/balances";
import { money } from "../../lib/practice";

export function FinanceValues({ totals, period = false }: { totals: Totals; period?: boolean }) {
  return <dl>
    <dt>Поступления</dt><dd data-testid="receipts">{money(totals.receipts)}</dd>
    <dt>Возвраты</dt><dd data-testid="refunds">{money(totals.refunds)}</dd>
    <dt>Касса</dt><dd data-testid="cash">{money(totals.cash)}</dd>
    <dt>Выручка</dt><dd data-testid="revenue">{money(totals.revenue)}</dd>
    <dt>Себестоимость препаратов</dt><dd data-testid="costs">{money(totals.costs)}</dd>
    <dt>Остаток после затрат</dt><dd data-testid="after-costs">{money(totals.after_costs)}</dd>
    <dt>{period ? "Авансы на конец периода" : "Аванс"}</dt>
    <dd data-testid={period ? "period-advance" : "client-advance"}>{money(totals.advance)}</dd>
    <dt>{period ? "Долги на конец периода" : "Долг"}</dt>
    <dd data-testid={period ? "period-debt" : "client-debt"}>{money(totals.debt)}</dd>
  </dl>;
}
