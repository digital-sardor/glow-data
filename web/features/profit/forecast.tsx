import { Section } from "../../components/ui";
import { KpiTile } from "../../components/ui/cards";
import { ValueBars } from "../../components/ui/charts";
import { estimatedMoney } from "../../lib/money-format";
import { money } from "../../lib/practice";
import { weekdays } from "../schedule/time";
import type { SlotProps } from "../tier/slots";
import { outlook } from "./outlook";
import { monthName } from "./report";
import { WhatIf } from "./what-if";

export async function Forecast({ to, clientId }: SlotProps["finances"]) {
  if (clientId) return null;
  const o = await outlook(to.slice(0, 7));
  const ended = o.month.slice(0, 7) < o.today.slice(0, 7);
  return (
    <Section id="profit-forecast" title="Возможности графика" description={monthName(o.month)}>
      {/* Без графика и длительностей вторая плитка была «Пока нет оценки» — теперь одна плитка и строка-подсказка. */}
      <dl className={o.ceiling !== null && o.days.some((d) => d.minutes) ? "kpis kpis-2" : "kpis kpis-1"}>
        <KpiTile
          label={ended ? "Выручка месяца" : "Прогноз выручки"}
          money={ended ? o.projected : undefined}
          value={ended ? undefined : estimatedMoney(o.projected)}
          note={ended ? "По начислениям" : "Выручка и записи"}
        />
        {o.ceiling !== null && o.days.some((d) => d.minutes) ? (
          <KpiTile
            label="При полной загрузке"
            value={estimatedMoney(o.ceiling)}
            note="Если все рабочие часы месяца заняты по средней выручке за час за последние 90 дней"
          />
        ) : null}
      </dl>
      {!(o.ceiling !== null && o.days.some((d) => d.minutes)) && <p className="muted small">Оценка при полной загрузке появится, когда будут график и приёмы с длительностью.</p>}
      {!ended && <p>В незакрытых записях по прайсу и планам — {money(o.booked)}.</p>}
      {o.unknown > 0 && <p>Записей без цены: {o.unknown}. Они пока не вошли в прогноз.</p>}
      {o.possible !== null && (
        <p>
          Если вернутся все клиентки из списка «Вернуть» с известной ценой, верхняя оценка выручки —{" "}
          {estimatedMoney(o.projected + o.possible)}.
        </p>
      )}
      {o.weekdays.some((w) => w.average !== null) && <details className="profit-fold">
        <summary>Какой день недели приносит больше</summary>
        {o.weekdays.some((w) => w.average !== null) ? (
          <ValueBars
            caption="Средняя выручка за день, включая пустые рабочие дни"
            rows={o.weekdays
              .filter((w) => w.average !== null)
              .map((w) => ({
                label: weekdays[w.weekday],
                value: Math.max(0, w.average!),
                text: money(w.average!),
                note: `Дней: ${w.days}`,
              }))}
          />
        ) : null}
      </details>}
      {o.perHour !== null && <WhatIf days={o.days} samples={o.samples} rate={o.perHour} />}
    </Section>
  );
}
