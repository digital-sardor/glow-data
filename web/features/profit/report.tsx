import { MoneyInput, Section } from "../../components/ui";
import { KpiTile } from "../../components/ui/cards";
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
    <Section title="Чистая прибыль" description={monthName(r.month)} icon="finance" id="profit">
      {/* Расходы с нулём и без плана — блок без данных, не рисуем (перестройка 23.11). */}
      {r.expenses === 0 && r.losses === 0 && r.plannedExpenses === 0 ?
        <p className="small">Расходов кабинета за месяц нет. Прибыль равна выручке за вычетом стоимости препаратов.</p> : <dl className={r.expenses || r.plannedExpenses ? "kpis kpis-2" : "kpis kpis-1"}>
        <KpiTile label="Чистая прибыль" money={r.net} note="После препаратов и расходов" />
        {(r.expenses !== 0 || r.plannedExpenses > 0) && <KpiTile
          label="Расходы кабинета"
          money={r.expenses}
          note={r.plannedExpenses > 0 ? `Запланировано ${money(r.plannedExpenses)}` : undefined}
        />}
      </dl>}
      {r.losses !== 0 && <p>В прибыли также учтены потери препаратов: {money(r.losses)}.</p>}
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
