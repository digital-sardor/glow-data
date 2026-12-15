import { Disclosure, Empty, Input, Section } from "../../components/ui";
import { KpiStrip } from "../../components/ui/insight";
import { LineChart } from "../../components/ui/charts";
import { UnitEconomy, RevenuePlan } from "./owner-insights";
import { AdminForm } from "./form";
import { DateField, Hidden, ListRow, Pick } from "./parts";
import { day, money, today, type Billing, type Overview } from "./model";

const category = { hosting: "Хостинг", ads: "Реклама", other: "Прочее" };
export function ServiceMoney({ billing, overview }: { billing: Billing; overview: Overview }) {
  const date = today();
  const month = date.slice(0, 7);
  const totals = new Map<string, number>();
  for (const row of billing.expenses) {
    const key = row.incurred_on.slice(0, 7);
    totals.set(key, (totals.get(key) || 0) + row.amount_sum);
  }
  const expenses = totals.get(month) || 0;
  const { income_sum: income } = overview.metrics;
  const result = income - expenses;
  const months = billing.monthly.slice(-6).map(row => ({
    ...row, expenses: totals.get(row.month.slice(0, 7)) || 0,
  }));
  const monthName = (value: string) => new Date(value).toLocaleDateString("ru-RU", { month: "short", timeZone: "Asia/Tashkent" });
  const churn = billing.churn;
  return <>
    <Section title="Деньги сервиса" icon="finance" description="За текущий месяц, по дате поступления или расхода">
      <KpiStrip label="Финансовый результат" items={[
        { label: result < 0 ? "Кассовый убыток" : "Кассовая прибыль",
          value: <span data-result={result > 0 ? "gain" : result < 0 ? "loss" : "flat"}>{money(result)}</span> },
        { label: "Расходы", value: money(expenses) },
        { label: "Отток за месяц", value: churn.base ? Math.round(100 * churn.cancelled / churn.base) + "%" : "—",
          note: churn.cancelled + " отмен из " + churn.base + " ранее оплативших" },
        { label: "Срок до отмены", value: churn.lifetime_days == null ? "—" : churn.lifetime_days + " дн.",
          note: "В среднем по отменённым подпискам с оплатой" },
      ]} />
      {months.every(row => row.income_sum >= row.expenses) ?
        <LineChart labels={months.map(row => monthName(row.month))} unit="млн сум" partialLast height={200}
          caption="Прибыль и расходы за полгода"
          series={[
            { label: "Прибыль", color: "var(--income)", values: months.map(row => row.income_sum - row.expenses) },
            { label: "Расходы", color: "var(--s2)", values: months.map(row => row.expenses) },
          ]} /> :
        <ul className="list">{months.map(row => <ListRow key={row.month} title={monthName(row.month)}
          sub={"Расходы " + money(row.expenses)} end={<span data-result={row.income_sum > row.expenses ? "gain" : row.income_sum < row.expenses ? "loss" : "flat"}>{money(row.income_sum - row.expenses)}</span>} />)}</ul>}
      <div className="adm-cols adm-cols-even">
        <UnitEconomy billing={billing} date={date} />
        <RevenuePlan billing={billing} date={date} />
      </div>
    </Section>
    <div className="adm-cols adm-cols-even">
      <Section title="Расходы" icon="cash" count={billing.expenses.length}>
        <Disclosure quiet summary="Добавить расход">
          <AdminForm op="expense" label="Записать расход" create>
            <Input name="title" label="За что" required maxLength={160} />
            <Pick name="category" label="Категория" values={category} value="hosting" />
            <DateField name="incurred_on" label="Дата расхода" value={date} max={date} required />
            <Input name="amount_sum" label="Расход, сум" inputMode="numeric" pattern="[0-9]+" required />
          </AdminForm>
        </Disclosure>
        {billing.expenses.length ? <ul className="list">{billing.expenses.map(row =>
          <ListRow key={row.id} title={row.title} sub={category[row.category] + " · " + day(row.incurred_on)} end={money(row.amount_sum)} />
        )}</ul> : <Empty title="Расходов пока нет" />}
      </Section>
      <Section title="Промокоды" icon="tag" description="Скидка на один оплачиваемый период. Код принимается при продлении по тарифу.">
        <Disclosure quiet summary="Новый промокод">
          <Promotion date={date} />
        </Disclosure>
        {billing.promotions.map(promo => <Disclosure quiet key={promo.id}
          summary={promo.code + " · " + promo.discount + "% · " + (promo.enabled && promo.valid_until >= date ? "Действует" : "Не действует")}>
          <Promotion date={date} promo={promo} />
        </Disclosure>)}
      </Section>
    </div>
  </>;
}

function Promotion({ date, promo }: { date: string; promo?: Billing["promotions"][number] }) {
  return <AdminForm op="promotion" label="Сохранить промокод" create={!promo}>
    {promo ? <><Hidden name="id" value={promo.id} /><Hidden name="code" value={promo.code} /></> :
      <Input name="code" label="Код" required pattern="[A-Za-z0-9_\-]{3,32}" hint="Латинские буквы, цифры, дефис и подчёркивание." />}
    <Input name="discount" label="Скидка, %" type="number" min={1} max={99} defaultValue={promo?.discount} required />
    <DateField name="valid_until" label="Действует до" value={promo?.valid_until ?? date} required />
    <Pick name="enabled" label="Статус" values={{ true: "Включён", false: "Выключен" }} value={String(promo?.enabled ?? true)} />
  </AdminForm>;
}
