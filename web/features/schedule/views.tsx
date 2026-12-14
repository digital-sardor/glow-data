import Link from "next/link";
import { ActionLink, Icon, Section } from "../../components/ui";
import { Meter } from "../../components/ui/meters";
import { durationText, MonthLoad, WeekGrid, type WeekDay } from "../../components/ui/week";
import { plural } from "../../components/clients/format";
import { can } from "../../lib/features";
import { cabinet, dateShort, dateText, windowText } from "../../lib/practice";
import { estimatedMoney } from "../../lib/money-format";
import { capacity, schedulePeriod } from "./data";
import { uzbekHoliday } from "./holidays";
import { placeFor } from "./workplaces";
import { emptyHoursValue } from "./metrics";
import { addDays, defaultDuration, minutesOf, mondayOf, monthRange, weekdays } from "./time";

export type ScheduleView = "day" | "week" | "month";
const names = { day: "День", week: "Неделя", month: "Месяц" } satisfies Record<ScheduleView, string>;
const monthLabel = (date: string) => new Date(date + "T00:00:00Z").toLocaleDateString("ru-RU", { month: "long", year: "numeric", timeZone: "UTC" });
const viewLink = (date: string, view: ScheduleView) => `/cabinet?day=${date}${view === "day" ? "" : `&view=${view}`}`;

export async function ScheduleViews({ date, view = "day" }: { date: string; view?: ScheduleView }) {
  return <div className="ui-stack schedule-views">
    <nav className="seg" aria-label="Вид расписания">
      {(Object.keys(names) as ScheduleView[]).map(key => <Link prefetch={false} key={key} href={viewLink(date, key)}
        aria-current={key === view ? "page" : undefined}>{names[key]}</Link>)}
    </nav>
    {view === "day" && await loadDayContext(date)}
    {view === "week" && await loadWeek(date)}
    {view === "month" && await loadMonth(date)}
  </div>;
}

async function loadDayContext(date: string) {
  const [place, showHolidays] = await Promise.all([placeFor(date), can("calendar")]);
  const holiday = showHolidays ? uzbekHoliday(date) : null;
  if (!place && !holiday) return null;
  return <div className="schedule-day-context">
    {holiday && <p className="small">{holiday}</p>}
    {place && <p className="small"><b>{place.name}</b> · {place.address}</p>}
  </div>;
}

type Day = Awaited<ReturnType<typeof schedulePeriod>>["days"][number];
const outsideCount = (day: Day) => day.appointments.filter(item => {
  if (!day.hours) return !!day.off;
  const start = minutesOf(item.time);
  return start < minutesOf(day.hours.from) || start + item.minutes > minutesOf(day.hours.to);
}).length;
const bookingsText = (count: number) => `${count} ${plural(count, "запись", "записи", "записей")}`;

function PeriodNav({ previous, next, today, view }: { today?: string; previous: string; next: string; view: "week" | "month" }) {
  const name = view === "week" ? "неделя" : "месяц";
  return <div className="schedule-nav">
    {today && <ActionLink href={viewLink(today, view)} size="sm" variant="quiet">Сегодня</ActionLink>}
    <Link prefetch={false} className="icon-btn" href={viewLink(previous, view)} aria-label={`Назад, ${name}`}><Icon name="chevron-left" /></Link>
    <Link prefetch={false} className="icon-btn" href={viewLink(next, view)} aria-label={`Вперёд, ${name}`}><Icon name="chevron-right" /></Link>
  </div>;
}

async function loadWeek(date: string) {
  const monday = mondayOf(date);
  const sunday = addDays(monday, 6);
  const [{ days, clock }, showHolidays] = await Promise.all([
    cabinet(sql => schedulePeriod(sql, monday, sunday)), can("calendar"),
  ]);
  const holidays = showHolidays ? holidayEntries(days.map(day => day.date)) : [];
  const starts = days.flatMap(day => [...(day.hours ? [minutesOf(day.hours.from)] : []), ...day.appointments.map(item => minutesOf(item.time))]);
  const ends = days.flatMap(day => [...(day.hours ? [minutesOf(day.hours.to)] : []), ...day.appointments.map(item => minutesOf(item.time) + item.minutes)]);
  const from = starts.length ? Math.floor(Math.min(...starts) / 60) : 9;
  const to = ends.length ? Math.min(24, Math.ceil(Math.max(...ends) / 60)) : 18;
  const caption = windowText(monday, sunday);
  // Записи упорядочены по началу. Если дорожки слишком тесны для имён, включаем список.
  const list = days.some(day => {
    let active: { end: number; longName: boolean }[] = [];
    for (const item of day.appointments) {
      if (minutesOf(item.time) + item.minutes > 1440 || item.minutes < 30 || item.client.length > 48 || (item.service?.length ?? 0) > 64) return true;
      const start = minutesOf(item.time);
      active = active.filter(other => other.end > start);
      const longName = item.client.trim().split(/\s+/)[0].length > 8;
      if (active.length >= 2 || (active.length === 1 && (longName || active[0].longName))) return true;
      active.push({ end: start + item.minutes, longName });
    }
    return false;
  });
  const weekDays: WeekDay[] = days.map((day, index) => ({
    key: day.date, weekday: weekdays[index], date: dateShort(day.date),
    today: day.date === clock.day, href: viewLink(day.date, "day"), off: day.appointments.length ? undefined : day.off,
    hours: day.hours ? [day.hours.from, day.hours.to] : undefined,
    outsideHours: outsideCount(day) > 0,
    summary: day.off && day.appointments.length ? `${bookingsText(day.appointments.length)} вне графика`
      : day.hours ? `Свободно ${durationText(day.freeMinutes)}` : "Часы не заданы",
    items: day.appointments.map(item => ({
      id: item.id, start: item.time, minutes: item.minutes, title: item.client,
      sub: item.service ?? undefined, href: `/cabinet/appointments/${item.id}`,
      state: item.done ? "done" : "planned",
      note: <>{!item.done && item.confirmed && <span>Подтвердила</span>}
        <span className="schedule-first-name" aria-hidden="true">{item.client.trim().split(/\s+/)[0]}</span></>,
    })),
  }));
  return <Section title={caption} className={list ? "schedule-week schedule-week-list" : "schedule-week"} action={<PeriodNav today={clock.day < monday || clock.day > sunday ? clock.day : undefined} previous={addDays(monday, -7)} next={addDays(monday, 7)} view="week" />}>
    {days.some(day => outsideCount(day)) && <p className="schedule-note"><Icon name="clock" />Свободное время считаем в пределах рабочего дня.</p>}
    <WeekGrid days={weekDays} from={from} to={to} caption={caption} />
    <HolidayList holidays={holidays} />
  </Section>;
}

async function loadMonth(date: string) {
  const month = date.slice(0, 7);
  const { from, to } = monthRange(month);
  const start = mondayOf(from);
  const monthEnd = addDays(mondayOf(to), 6);
  const [{ days, clock }, showHolidays] = await Promise.all([
    cabinet(sql => schedulePeriod(sql, start, monthEnd)), can("calendar"),
  ]);
  const holidays = showHolidays ? holidayEntries(days.map(day => day.date).filter(day => day >= from && day <= to)) : [];
  const labels = new Map(holidays.map(holiday => [holiday.date, holiday.label]));
  const inMonth = days.filter(day => day.date >= from && day.date <= to);
  const bookings = inMonth.reduce((sum, day) => sum + day.appointments.length, 0);
  const outside = inMonth.reduce((sum, day) => sum + outsideCount(day), 0);
  const title = monthLabel(date);
  return <Section title={title[0].toUpperCase() + title.slice(1)} className="schedule-month"
    action={<PeriodNav today={clock.day < from || clock.day > to ? clock.day : undefined} previous={addDays(from, -1)} next={addDays(to, 1)} view="month" />}>
    <div className="schedule-key">
      <span><i />{bookingsText(bookings)}</span>
      {outside > 0 && <span className="schedule-extra"><i />Из них вне графика · {outside}</span>}
      {inMonth.some(day => day.hours) && <span className="schedule-load"><i />Занятость по графику</span>}
    </div>
    <MonthLoad caption={monthLabel(date)} days={days.map(day => {
      const extra = outsideCount(day);
      const label = [dateText(day.date), day.date === clock.day && "сегодня", labels.get(day.date),
        bookingsText(day.appointments.length), extra && `вне графика: ${extra}`,
        day.off ?? (day.hours ? `Занято ${Math.round(day.load * 100)} %, свободно ${durationText(day.freeMinutes)}` : "Часы не заданы")];
      return {
        date: day.date, day: Number(day.date.slice(-2)), outside: day.date < from || day.date > to,
        today: day.date === clock.day, selected: day.date === date, href: viewLink(day.date, "day"),
        off: !day.hours, load: day.load, bookings: day.appointments.length, outsideHours: !!extra,
        title: label.filter(Boolean).join(" · "),
      };
    })} />
    <HolidayList holidays={holidays} />
  </Section>;
}

function holidayEntries(dates: string[]) {
  return dates.flatMap(date => {
    const label = uzbekHoliday(date);
    return label ? [{ date, label }] : [];
  });
}

function HolidayList({ holidays }: { holidays: ReturnType<typeof holidayEntries> }) {
  if (!holidays.length) return null;
  return <div className="ui-stack schedule-holidays">
    <h3>Праздники Узбекистана</h3>
    <ul className="ui-stack schedule-list">{holidays.map(holiday => <li key={holiday.date}>
      <ActionLink href={viewLink(holiday.date, "day")} size="sm">{dateText(holiday.date)} · {holiday.label}</ActionLink>
    </li>)}</ul>
  </div>;
}

export async function CapacityCard({ date, view }: { date: string; view?: ScheduleView }) {
  if (view !== "month") return null;
  const { result, estimate } = await cabinet(async sql => {
    const result = await capacity(date.slice(0, 7), sql);
    return { result, estimate: await emptyHoursValue(sql, result) };
  });
  const { totalMinutes, bookedMinutes, freeMinutes, loadPercent, workdays, days } = result;
  const visits = days.reduce((total, day) => total + Math.floor(day.totalMinutes / defaultDuration), 0);
  return <Section title="Загрузка месяца" className="schedule-capacity" description={monthLabel(date)}>
    {totalMinutes ? <Meter label="Загрузка" total={totalMinutes}
      head={<><b>{loadPercent} %</b><span>Рабочих дней: {workdays}</span></>}
      parts={[
        { value: bookedMinutes, label: `Занято ${durationText(bookedMinutes)}` },
        { value: freeMinutes, label: `Свободно ${durationText(freeMinutes)}`, tone: "soft" },
      ]}
      foot={`Всего ${durationText(totalMinutes)} · до ${visits} записей по часу`} />
      : <div className="ui-stack"><p className="small muted">В этом месяце нет настроенных рабочих часов.</p>
        <ActionLink href="/cabinet/settings#schedule-work" size="sm">К графику</ActionLink></div>}
    {estimate.minutes > 0 && <div className="ui-stack schedule-estimate">
      <p>Свободно до конца месяца: <b>{durationText(estimate.minutes)}</b>
        {estimate.value !== null && <> · около <b>{estimatedMoney(Number(estimate.value))}</b></>}
      </p>
      <p className="small muted">{estimate.value === null
        ? "Чтобы оценить сумму, нужны закрытые приёмы с начислениями."
        : "Оценка по выручке и длительности закрытых приёмов за последние 90 дней."}</p>
    </div>}
  </Section>;
}

export async function capacityPreview({ date, view }: { date: string; view?: ScheduleView }) {
  if (view !== "month") return null;
  const { loadPercent } = await capacity(date.slice(0, 7));
  return loadPercent === null ? null : { label: "Загрузка за этот месяц", value: loadPercent, unit: "%" };
}
