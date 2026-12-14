import { MoneyInput, Section } from "../../components/ui";

import { Meter } from "../../components/ui/meters";
import { ValueBars } from "../../components/ui/charts";
import { MutationForm } from "../../components/ui/mutation-form";
import { dateText, money } from "../../lib/practice";
import type { SlotProps } from "../tier/slots";
import { saveGoal } from "./actions";
import { monthProfit } from "./data";
import "./profit.css";

type Period = SlotProps["finances"];
export const monthName = (month: string) =>
  new Intl.DateTimeFormat("ru", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(month.slice(0, 7) + "-01T00:00:00Z")
  );

export async function Profit({ to, clientId }: Period) {
  if (clientId) return null;
  const r = await monthProfit(to.slice(0, 7));
  return (
    <Section title="Результат за месяц" description={monthName(r.month) + (r.asOf < r.last ? ` · по ${dateText(r.asOf)}` : "")} icon="finance" id="profit">
      <div className="profit-breakdown">
        <div className="profit-net">
          <h3>{r.net < 0 ? "Чистый убыток" : r.net > 0 ? "Чистая прибыль" : "Доходы равны затратам"}</h3>
          <strong data-result={r.net > 0 ? "gain" : r.net < 0 ? "loss" : "flat"}>{money(r.net)}</strong>
          {r.plannedExpenses > 0 && <p>В планах ещё {money(r.plannedExpenses)} расходов. В итог они пока не входят.</p>}
        </div>
        <dl className="profit-parts">
          <div><dt>Выручка</dt><dd>{money(r.revenue)}</dd></div>
          <div><dt>Препараты на приёмах</dt><dd>{money(-r.costs)}</dd></div>
          {r.losses !== 0 && <div><dt>Потери препаратов</dt><dd>{money(-r.losses)}</dd></div>}
          <div><dt>Расходы кабинета</dt><dd>{money(-r.expenses)}</dd></div>
        </dl>
      </div>
      {/* Пустые раскрытия не рисуем: без графика и без выручки «Цена рабочего дня» — одна подсказка (перестройка 23.11). */}
      {(r.dayCost !== null || r.breakEven !== null) && <details className="profit-fold" open={r.dayCost !== null}>
        <summary>Цена рабочего дня</summary>
        {r.dayCost === null ? (
          <p>Задайте рабочие дни в настройках графика.</p>
        ) : (
          <p>
            <b>{money(r.dayCost)}</b> за день по графику.{" "}
            {r.visitsToCover === null
              ? "Для оценки окупаемости нужны прибыльные приёмы."
              : r.visitsToCover === 0
                ? "Постоянные расходы не начислены."
                : `Чтобы покрыть расходы дня, нужно приёмов: ${r.visitsToCover}.`}
          </p>
        )}
        <p>
          {r.breakEven === null
            ? "Выручка пока не покрывает себестоимость."
            : `Выручка для безубыточности месяца — ${money(r.breakEven)}.`}{" "}
          {r.breakEvenDate && `Расходы месяца покрыты с ${dateText(r.breakEvenDate)}.`}
        </p>
      </details>}
      {r.rates.length > 0 && <details className="profit-fold">
        <summary>Доход в час по услугам</summary>
        {r.rates.length ? (
          <ValueBars
            caption="После списания препаратов, за час приёма"
            rows={r.rates.map((x) => ({
              label: x.name,
              value: Math.max(0, Number(x.hourly)),
              text: money(x.hourly),
              note: `${x.minutes} мин приёмов`,
            }))}
          />
        ) : null}
      </details>}
    </Section>
  );
}

export async function Goal({ to, clientId }: Period) {
  if (clientId) return null;
  const r = await monthProfit(to.slice(0, 7));
  return (
    <Section title="Цель месяца" id="income-goal" icon="plan" description={monthName(r.month)}>
      {r.target > 0 && (
        <Meter
          label="Цель по выручке"
          total={Math.max(r.target, r.revenue)}
          parts={[{ value: r.revenue, label: `Выручка ${money(r.revenue)}` }]}
          target={r.target}
          targetLabel={`Цель ${money(r.target)}`}
          head={<b>{r.gap ? `Осталось ${money(r.gap)}` : "Цель достигнута"}</b>}
          foot={
            r.gap > 0 &&
            (r.dailyGoal === null
              ? "До конца месяца нет рабочих дней по графику."
              : `Рабочих дней впереди: ${r.remainingDays}. Нужно по ${money(r.dailyGoal)} в день.`)
          }
        />
      )}
      <details className="profit-fold">
        <summary>{r.target ? "Изменить цель" : "Задать цель по выручке"}</summary>
        <MutationForm save={saveGoal} submit="Сохранить цель" done="Цель сохранена">
          <input type="hidden" name="month" value={r.first} />
          <MoneyInput label="Цель по выручке" name="amount" defaultValue={r.target || undefined} required />
        </MutationForm>
      </details>
    </Section>
  );
}
