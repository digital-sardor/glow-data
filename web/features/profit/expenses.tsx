import { randomUUID } from "node:crypto";
import { Empty, Field, Input, MoneyInput, Section, Select } from "../../components/ui";
import { DayGroups, operationsText } from "../../components/ui/day-groups";
import { MutationForm } from "../../components/ui/mutation-form";
import { businessClock, cabinet, dateText, money } from "../../lib/practice";
import { endRule, reverseExpense, saveExpense } from "./actions";
import { AnchorDetails } from "../../components/ui/anchor-details";
import { postOutstandingExpenses } from "./posting";

export async function Expenses() {
  const { today, entries, rules } = await cabinet(async (sql) => {
    const today = (await businessClock(sql)).day;
    await postOutstandingExpenses(sql, today);
    const entries = await sql<
      { id: string; day: string; category: string; amount: string; reversed: boolean; reversal: boolean }[]
    >`
      select e.id,e.recorded_on::text as day,e.category,e.amount_sum::text as amount,
        exists(select from glow.expenses r where r.reversal_of=e.id) as reversed,e.reversal_of is not null as reversal
      from glow.expenses e order by e.recorded_on desc,e.amount_sum asc,e.id`;
    const rules = await sql<
      { id: string; category: string; cadence: string; amount: string; starts: string }[]
    >`
      select id,category,cadence,amount_sum::text as amount,starts_on::text as starts from glow.expense_rules
      where stopped_on is null order by starts_on,category`;
    return { today, entries, rules };
  });
  return (
    <Section title="Расходы кабинета" id="expenses" icon="finance">
      <AnchorDetails id="add-expense" className="profit-fold">
        <summary>Добавить расход</summary>
        <MutationForm guardChanges submit="Сохранить расход" save={saveExpense} done="Расход сохранён">
          <input type="hidden" name="key" value={randomUUID()} />
          <Input label="Категория" name="category" list="expense-categories" maxLength={80} required />
          <datalist id="expense-categories">
            {Array.from(
              new Set(["Аренда", "Реклама", "Расходники", "Связь", ...entries.map((x) => x.category)])
            ).map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <MoneyInput name="amount" label="Сумма расхода" required />
          <Input type="date" label="Дата первого расхода" name="date" defaultValue={today} required />
          <Field label="Повтор">
            <Select name="cadence">
              <option value="once">Один раз</option>
              <option value="monthly">Каждый месяц</option>
              <option value="workday">За каждый рабочий день</option>
            </Select>
          </Field>
          <label className="switch-row">
            <span>Оплачено из наличных кабинета</span>
            <input type="checkbox" name="cash" />
          </label>
          <label className="switch-row">
            <span>Включать в цену рабочего дня</span>
            <input type="checkbox" name="fixed" />
          </label>
        </MutationForm>
      </AnchorDetails>
      {rules.length > 0 && (
        <details className="profit-fold">
          <summary>Повторяющиеся расходы · {rules.length}</summary>
          <ul className="list">
            {rules.map((r) => (
              <li className="lrow lrow-wrap" key={r.id}>
                <span className="lrow-main">
                  <b>{r.category}</b>
                  <small className="lrow-sub">
                    {r.cadence === "monthly" ? "Ежемесячно" : "За рабочий день"} с {dateText(r.starts)} ·{" "}
                    {money(r.amount)}
                  </small>
                </span>
                <MutationForm save={endRule} submit="Остановить с завтра">
                  <input type="hidden" name="id" value={r.id} />
                </MutationForm>
              </li>
            ))}
          </ul>
        </details>
      )}
      {entries.length ? (
        <details className="profit-fold">
          <summary>История расходов · {entries.length}</summary>
          <DayGroups
            items={entries}
            dayLabel={dateText}
            countLabel={operationsText}
            row={(e) => (
              <li className="lrow lrow-wrap" key={e.id}>
                <span className="lrow-main">
                  <b>{e.category}</b>
                  <small className="lrow-sub">
                    {e.reversal ? "Обратная запись" : e.reversed ? "Отменён" : "Расход"}
                  </small>
                </span>
                <b className="money">{money(e.amount)}</b>
                {!e.reversal && !e.reversed && (
                  <details className="profit-fold">
                    <summary>Действия</summary>
                    <MutationForm submit="Отменить расход" save={reverseExpense}>
                      <input type="hidden" name="id" value={e.id} />
                    </MutationForm>
                  </details>
                )}
              </li>
            )}
          />
        </details>
      ) : (
        <Empty title="Расходов пока нет">Внесите аренду или другой расход кабинета.</Empty>
      )}
    </Section>
  );
}
