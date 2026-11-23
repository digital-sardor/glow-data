import "./dayplan.css";
import { ActionLink, Disclosure, Section, Stack } from "../../components/ui";
import { ActionItem, ActionList, KpiTile } from "../../components/ui/cards";
import { cabinet, dateText } from "../../lib/practice";
import { weekday, weekdays } from "../schedule/time";
import { DayAnchors } from "./jump";
import { weekReport } from "./week-data";

export async function WeekSummary({ date }: { date: string }) {
  const week = await cabinet((sql) => weekReport(sql, date));
  return (
    <Section
      title="Ваша неделя"
      icon="today"
      id="day-week"
      className="dayplan"
      description={`${dateText(week.from)} — ${dateText(week.to)}`}
    >
      <DayAnchors section="day-week" date={date} />
      <Stack>
        <dl className="kpis dayplan-week-kpis">
          <KpiTile label="Выручка" money={week.revenue} lead />
          <KpiTile label="Завершено приёмов" value={String(week.visits)} />
          <KpiTile label="Открытые записи" value={String(week.remaining)} />
        </dl>
        <Disclosure summary="По дням недели" open={date === week.today && weekday(date) === 6}>
          <ActionList label="Дни недели">
            {week.days.map((d) => (
              <ActionItem
                key={d.date}
                icon="today"
                title={`${weekdays[weekday(d.date)]}, ${dateText(d.date)}`}
                reason={`Завершено: ${d.visits}. Открытые записи: ${d.remaining}.`}
                amount={d.date <= week.today ? Number(d.revenue) : undefined}
                amountLabel="выручка"
                action={
                  <ActionLink href={`/cabinet?day=${d.date}`} size="sm">
                    Открыть день
                  </ActionLink>
                }
              />
            ))}
          </ActionList>
        </Disclosure>
        <Disclosure summary="Вехи кабинета" id="day-milestones" icon="sparkle">
          {week.milestones.length ? (
            <ul className="list">
              {week.milestones.map((m) => (
                <li key={m.key} className="lrow">
                  <span className="lrow-main">
                    <b>{m.title}</b>
                    <small className="lrow-sub">{dateText(m.day)}</small>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p>Первая веха появится после завершённого приёма.</p>
          )}
        </Disclosure>
      </Stack>
    </Section>
  );
}
