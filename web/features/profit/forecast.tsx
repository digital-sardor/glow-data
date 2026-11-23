import { Empty, Section } from "../../components/ui";
import { KpiTile } from "../../components/ui/cards";
import { ValueBars } from "../../components/ui/charts";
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
      <dl className="kpis kpis-2">
        <KpiTile
          label={ended ? "Выручка месяца" : "Прогноз выручки"}
          money={o.projected}
          note={ended ? "По начислениям" : "Выручка и записи"}
        />
        {o.ceiling !== null && o.days.some((d) => d.minutes) ? (
          <KpiTile
            label="При полной загрузке"
            money={o.ceiling}
            note="По выручке за час за последние 90 дней"
          />
        ) : (
          <KpiTile
            label="При полной загрузке"
            value="Пока нет оценки"
            note="Нужны график и приёмы с длительностью"
          />
        )}
      </dl>
      {!ended && <p>В незакрытых записях по прайсу и планам — {money(o.booked)}.</p>}
      {o.unknown > 0 && <p>Записей без цены: {o.unknown}. Они пока не вошли в прогноз.</p>}
      {o.possible !== null && (
        <p>
          Если вернутся все клиентки из списка «Вернуть» с известной ценой, верхняя оценка выручки —{" "}
          {money(o.projected + o.possible)}.
        </p>
      )}
      <details className="profit-fold">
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
        ) : (
          <Empty title="Пока нет рабочих дней" />
        )}
      </details>
      {o.perHour !== null && <WhatIf days={o.days} samples={o.samples} rate={o.perHour} />}
    </Section>
  );
}
