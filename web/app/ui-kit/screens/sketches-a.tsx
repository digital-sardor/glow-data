import { ActionLink, Button, Empty, Field, Icon, Input, MoneyInput, PageHeader, Section, Select, type IconName } from "../../../components/ui";
import { ValueBars } from "../../../components/ui/charts";
import { KpiTile } from "../../../components/ui/cards";
import { Meter } from "../../../components/ui/meters";
import { QtyInput } from "../../../components/ui/quantity";
import { WorkdayPicker } from "../../../components/ui/schedule-pick";
import { TierSwitch } from "../../../components/ui/tier";
import { MonthLoad, WeekGrid } from "../../../components/ui/week";
import {
  TODAY, WD_LONG, addDays, dayText, min, money, monthMoney, monthStats, plural, services, week, weekday, weekdayRevenue, workSchedule,
} from "./data";

/* Эскизы: «Услуги», паспорт услуги, «Настройки», «График», неделя и месяц. */

const scheduleText = () => {
  const days = workSchedule();
  const names = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];
  const run = days.map(d => d.weekday);
  const contiguous = run.every((d, i) => i === 0 || d === run[i - 1] + 1);
  return contiguous && run.length > 2 ? `${names[run[0]]}–${names[run.at(-1)!]}` : run.map(d => names[d]).join(", ");
};

export function ServicesSketch() {
  const list = services();
  return <div className="page">
    <PageHeader title="Услуги" back="#" backLabel="Настройки" subtitle={`${list.length} ${plural(list.length, "услуга", "услуги", "услуг")} · цена, время и паспорт`}
      actions={<Button variant="primary" icon="plus">Добавить услугу</Button>} />
    <Section title="Прайс" icon="tag" description="Нажмите на услугу — откроется паспорт: препарат, норма, повтор и курс." flush>
      <div className="price-list" style={{ padding: "0 18px 6px" }}>
        {list.map(item => <a key={item.id} href="#" className="price-row">
          <span className="price-name"><b>{item.name}</b><small>{item.minutes} мин{item.prepName ? ` · ${item.prepName}` : " · без препарата"}</small></span>
          <span className="price-extra">{item.repeat ? <>Повтор через {item.repeat.from}–{item.repeat.to} дн.<small>по {item.repeat.n} {plural(item.repeat.n, "повтору", "повторам", "повторам")} в истории</small></> : <>Повтор не задан<small>мало повторов в истории</small></>}</span>
          <span className="price-extra">{money(item.perHour)}&nbsp;сум в час<small>после препарата, {item.count} {plural(item.count, "визит", "визита", "визитов")} за год</small></span>
          <span className="price-cost"><span className="money">{money(item.price)}<span className="unit">&nbsp;сум</span></span>{item.coursePrice ? <small>курс · {money(item.coursePrice)}&nbsp;сум</small> : null}</span>
        </a>)}
      </div>
    </Section>
  </div>;
}

export function PassportSketch() {
  const item = services().find(svc => svc.id === "s-biorev")!;
  const repeat = item.repeat;
  return <div className="page">
    <PageHeader title={item.name} back="#" backLabel="Услуги" subtitle="Паспорт услуги: из него приём заполняется сам" />
    <div className="cols">
      <div className="col">
        <Section title="Цена и время" icon="cash">
          <div className="row">
            <MoneyInput label="Цена разово, сум" defaultValue={String(item.price)} />
            <MoneyInput label="Цена в курсе, сум" defaultValue={String(item.coursePrice ?? "")} />
          </div>
          <div className="row">
            <Input label="Длительность, мин" inputMode="numeric" defaultValue={String(item.minutes)} />
            <Input label="Запас после, мин" inputMode="numeric" placeholder="Например, 15" />
          </div>
          <p className="field-hint">Запас — уборка и отдых между клиентками; свободные окна считаются с ним.</p>
        </Section>
        <Section title="Препарат и норма" icon="syringe" description="При закрытии приёма препарат и расход подставятся сами.">
          <Field label="Препарат"><Select defaultValue="p-ha"><option value="p-ha">Ревиталь HA 2 мл · шприц</option><option value="none">Без препарата</option></Select></Field>
          <QtyInput name="norm" label="Норма на процедуру" unit={item.prepUnit ?? "шт."} defaultValue={Math.round((item.norm ?? 1) * 1000)} step={100}
            left={`В среднем уходит ${String(item.norm ?? 1).replace(".", ",")} ${item.prepUnit} — по ${item.count} визитам за год`} />
        </Section>
        <Section title="Повтор и курс" icon="course">
          <div className="row">
            <Input label="Повтор через, от дней" inputMode="numeric" placeholder="Например, 20" defaultValue={repeat ? String(repeat.from) : ""} />
            <Input label="до дней" inputMode="numeric" placeholder="Например, 60" defaultValue={repeat ? String(repeat.to) : ""} />
          </div>
          <p className="field-hint">{repeat
            ? <>По вашей истории клиентки возвращаются через {repeat.from}–{repeat.to} дней ({repeat.n} {plural(repeat.n, "повтор", "повтора", "повторов")}).</>
            : <>Мало повторов в истории — задайте срок сами.</>}</p>
          <div className="row">
            <Input label="Процедур в курсе" inputMode="numeric" defaultValue="4" />
            <Input label="Интервал в курсе, дней" inputMode="numeric" defaultValue="28" />
          </div>
          <button type="button" className="switch-row" role="switch" aria-checked="true">
            <span className="switch-text"><b>Контрольный визит</b><small>Напомнить через 14 дней после процедуры</small></span><span className="switch"><i /></span>
          </button>
        </Section>
        <div className="form-actions"><Button variant="primary" size="lg" icon="check" block>Сохранить паспорт</Button></div>
      </div>
      <div className="col">
        <Section title="Памятки клиентке" icon="agreement" description="Текст уходит в сообщение «до» и «после» — отправляете вы.">
          <Field label="Перед процедурой"><textarea placeholder="Например: за день без алкоголя, не загорать неделю" /></Field>
          <Field label="После процедуры"><textarea defaultValue="Без солнца 3 дня. Не трогать места уколов, не ходить в сауну 2 недели." /></Field>
        </Section>
        <Section title="Как идёт услуга" icon="bars" description="За 12 месяцев, из закрытых визитов.">
          <dl className="kpis kpis-2">
            <KpiTile label="Визитов" value={String(item.count)} note={`${item.clients} ${plural(item.clients, "клиентка", "клиентки", "клиенток")}`} />
            <KpiTile label="Средний чек" money={item.avgCheck} />
            <KpiTile label="Препарат на визит" money={item.prepPerVisit} />
            <KpiTile label="Доход в час" money={item.perHour} note="после препарата" />
          </dl>
        </Section>
      </div>
    </div>
  </div>;
}

export function SettingsSketch() {
  const list = services();
  const nov = monthMoney("2026-11", TODAY());
  const prices = list.map(s => s.price);
  const rows: { icon: IconName; title: string; sub: string; tone?: "warn" }[] = [
    { icon: "tag", title: "Услуги", sub: `${list.length} ${plural(list.length, "услуга", "услуги", "услуг")} · от ${money(Math.min(...prices))} до ${money(Math.max(...prices))} сум` },
    { icon: "today", title: "График", sub: `${scheduleText()} · ${workSchedule()[0].from}–${workSchedule()[0].to}` },
    { icon: "send", title: "Шаблоны сообщений", sub: "Тексты для кнопки «Написать»" },
    { icon: "finance", title: "Расходы", sub: nov.expenses.length ? `${money(nov.expensesTotal)} сум в ноябре` : "Аренда не задана — цена рабочего дня не считается", tone: nov.expenses.length ? undefined : "warn" },
  ];
  return <div className="page">
    <PageHeader title="Настройки" subtitle="Ойдин Рашидова · Кабинет на Чиланзаре" />
    <div className="cols">
      <Section title="Кабинет" icon="settings" flush>
        <ul className="list" style={{ paddingBottom: 6 }}>
          {rows.map(row => <li key={row.title}><a href="#" className="lrow lrow-wrap">
            <span className="icon-tile" data-tone={row.tone} aria-hidden="true"><Icon name={row.icon} /></span>
            <span className="lrow-main"><span className="lrow-title">{row.title}</span><span className="lrow-sub">{row.sub}</span></span>
            <Icon name="chevron-right" className="lrow-chev" />
          </a></li>)}
        </ul>
      </Section>
      <Section title="Версия" icon="sparkle" description="Пока идёт проверка, переключать можно в любой момент — данные не теряются.">
        <TierSwitch defaultValue="pro" note="В базовой Pro-разделы не исчезают: на их месте карточка с вашей цифрой и кнопкой." />
      </Section>
    </div>
  </div>;
}

export function ScheduleSketch() {
  const days = workSchedule();
  const nov = monthStats("2026-11", TODAY());
  const byDay = weekdayRevenue();
  const best = [...byDay].sort((a, b) => b.perDay - a.perDay)[0];
  const free = nov.capHours - nov.bookedHours - nov.futureBookedHours;
  return <div className="page">
    <PageHeader title="График" back="#" backLabel="Настройки" subtitle="По графику считаются свободные окна, загрузка и цена рабочего дня" />
    <div className="cols">
      <div className="col">
        <Section title="Рабочие дни и часы" icon="today" description="Заполнено по вашим приёмам за год — поправьте, если работаете иначе.">
          <WorkdayPicker name="workdays" defaultValue={days.map(d => ({ weekday: d.weekday, from: d.from, to: d.to }))} />
          <div className="form-actions"><Button variant="primary" icon="check">Сохранить график</Button></div>
        </Section>
        <Section title="Исключения" icon="window" description="Отпуск, выходной среди недели, другие часы в один день.">
          <Empty icon="today" title="Исключений нет" action={<Button size="sm" icon="plus">Добавить исключение</Button>}>
            Запись на нерабочий день пройдёт, но с предупреждением.
          </Empty>
        </Section>
        <Section title="Выручка по дням недели" icon="bars" description={`Выручка за один рабочий день, 12 месяцев. Лучший — ${WD_LONG[best.weekday]}.`}>
          <ValueBars caption="Выручка за рабочий день по дням недели" rows={byDay.map(day => ({
            label: day.label, value: day.perDay, text: `${money(day.perDay)} сум`, note: `${day.days} ${plural(day.days, "день", "дня", "дней")}`,
          }))} />
        </Section>
      </div>
      <div className="col">
        <Section title={`Загрузка: ${nov.label.toLowerCase()}`} icon="clock" description={`${nov.workDays} ${plural(nov.workDays, "рабочий день", "рабочих дня", "рабочих дней")} · ${nov.capHours} ч по графику`}>
          <Meter label="Загрузка месяца" total={nov.capHours} size="lg"
            head={<><b>{Math.round(nov.load * 100)} %</b><span>загрузка за 1–{Number(TODAY().slice(8))} ноября</span></>}
            parts={[
              { value: nov.bookedHours, label: `Прошло приёмов · ${nov.bookedHours} ч`, tone: "accent" },
              { value: nov.futureBookedHours, label: `Записано вперёд · ${nov.futureBookedHours} ч`, tone: "hatch" },
            ]}
            foot={<>Свободно ещё <b>{free} ч</b> в {nov.leftWorkDays} {plural(nov.leftWorkDays, "рабочем дне", "рабочих днях", "рабочих днях")} до конца месяца.</>} />
        </Section>
        <Section title="Потолок графика" icon="line" description="Сколько даст месяц, если занять все рабочие часы — при вашей выручке за час приёма.">
          <Meter label="Выручка к потолку" total={nov.ceiling}
            head={<><b>до {String(Math.round(nov.ceiling / 1e5) / 10).replace(".", ",")}&nbsp;млн&nbsp;сум</b><span>при полной загрузке</span></>}
            parts={[{ value: nov.revenue, label: `Выручка 1–${Number(TODAY().slice(8))} ноября · ${money(nov.revenue)} сум`, tone: "accent" }]}
            foot={<>Час приёма приносит в среднем <b>{money(nov.perBookedHour)}&nbsp;сум</b>.</>} />
        </Section>
        <Section title="Цена рабочего дня" icon="cash">
          <Empty icon="finance" title="Нужна аренда" action={<ActionLink href="#" size="sm" icon="plus">Добавить расход</ActionLink>}>
            Добавьте аренду и постоянные расходы — покажем, сколько стоит рабочий день до первой клиентки и после какого приёма он окупается.
          </Empty>
        </Section>
      </div>
    </div>
  </div>;
}

export function WeekSketch() {
  const today = TODAY();
  const monday = addDays(today, -weekday(today));
  const now = { date: today, time: "17:20" };
  const days = week(monday, now);
  const schedule = workSchedule();
  const from = Math.floor(Math.min(...schedule.map(d => min(d.from))) / 60), to = Math.ceil(Math.max(...schedule.map(d => min(d.to))) / 60);
  const nov = monthStats("2026-11", today);
  const total = days.reduce((all, day) => all + day.items.length, 0);
  return <div className="page">
    <PageHeader title="Сегодня" subtitle={`${dayText(today)}, понедельник · на неделе ${total} ${plural(total, "запись", "записи", "записей")}`}
      actions={<Button icon="plus">Записать клиента</Button>} />
    <div className="spread" style={{ flexWrap: "wrap" }}>
      <div className="seg" role="group" aria-label="Вид"><button aria-pressed="false">День</button><button aria-pressed="true">Неделя</button><button aria-pressed="false">Месяц</button></div>
      <div className="row row-center" style={{ gap: 8 }}>
        <button className="icon-btn" aria-label="Прошлая неделя"><Icon name="chevron-left" /></button>
        <span className="small" style={{ fontWeight: 700 }}>{dayText(monday).split(" ")[0]}–{dayText(addDays(monday, 6))}</span>
        <button className="icon-btn" aria-label="Следующая неделя"><Icon name="chevron-right" /></button>
      </div>
    </div>
    <WeekGrid days={days} from={from} to={to} caption={`Неделя ${dayText(monday)} – ${dayText(addDays(monday, 6))}`} />
    <Section title={nov.label} icon="today" description={`Загрузка по дням · ${Math.round(nov.load * 100)} % за прошедшие дни`}>
      <MonthLoad caption={`Загрузка, ${nov.label}`} days={nov.calendar} />
    </Section>
  </div>;
}
