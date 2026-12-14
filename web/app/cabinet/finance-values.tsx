import type { Totals } from "../../lib/balances";
import { money } from "../../lib/practice";

const ZERO = BigInt(0);

/** Деньги клиента: восемь величин сеткой. Текст каждого значения — «N сум», на нём держатся автотесты. */
export function FinanceValues({ totals }: { totals: Totals }) {
  const advance = BigInt(totals.advance), debt = BigInt(totals.debt);
  // Термины бухгалтерии остаются (docs/domain.md), под каждой цифрой — что это простыми словами (находка U).
  const cell = (label: string, id: string, value: string, note: string, className = "") =>
    <div className={className + (BigInt(value) === ZERO ? " is-zero" : "")}><dt>{label}</dt><dd data-testid={id} data-result={BigInt(value) < ZERO ? "loss" : undefined}>{money(value)}</dd><p className="ledger-note">{note}</p></div>;
  return <dl className="ledger-sum">
    {cell("Аванс", "client-advance", totals.advance, "Деньги клиента на будущие услуги", advance > ZERO ? "is-key is-advance" : "is-key")}
    {cell("Долг", "client-debt", totals.debt, "Услуги оказаны, но не оплачены", debt > ZERO ? "is-key is-debt" : "is-key")}
    {cell("Поступления", "receipts", totals.receipts, "Сколько клиент заплатил")}
    {cell("Возвраты", "refunds", totals.refunds, "Сколько вернули клиенту")}
    {cell("Касса", "cash", totals.cash, "Получено деньгами: заплатил минус вернули")}
    {cell("Выручка", "revenue", totals.revenue, "Оказано услуг на эту сумму")}
    {cell("Себестоимость препаратов", "costs", totals.costs, "Препараты, потраченные на клиента")}
    {cell("Остаток после затрат", "after-costs", totals.after_costs, "Выручка минус препараты, до общих расходов кабинета")}
  </dl>;
}

/** Полоса аванса и долга: сколько внесено, сколько уже списано услугами, что осталось или чего не хватает. */
export function BalanceBar({ totals }: { totals: Totals }) {
  const cash = Number(totals.cash), revenue = Number(totals.revenue), advance = Number(totals.advance), debt = Number(totals.debt);
  const whole = Math.max(cash, revenue, 1);
  const used = Math.min(cash, revenue);
  if (cash === 0 && revenue === 0) return null;
  const pct = (value: number) => `${(value / whole) * 100}%`;
  return <div className="bal" aria-hidden="true">
    <div className="bal-bar">
      {used > 0 && <i className="used" style={{ width: pct(used) }} />}
      {advance > 0 && <i className="left" style={{ width: pct(advance) }} />}
      {debt > 0 && <i className="debt" style={{ width: pct(debt) }} />}
    </div>
    <div className="bal-legend">
      <span><i style={{ background: "var(--seq-3)" }} />Списано услугами</span>
      {advance > 0 && <span><i style={{ background: "var(--s1)" }} />Остаток аванса</span>}
      {debt > 0 && <span><i style={{ background: "var(--bad)" }} />Долг</span>}
    </div>
  </div>;
}
