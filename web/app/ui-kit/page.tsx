import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  Avatar, Banner, Button, Disclosure, Empty, Field, Icon, Input, MoneyInput, Notice, Row, Section, Select, Tag, shortMoney, type IconName,
} from "../../components/ui";
import { Tabs } from "../../components/ui/tabs";
import { CompareBars, Donut, LineChart, Sparkline, StackedBars, ValueBars } from "../../components/ui/charts";
import { Skeleton } from "../../components/ui/skeleton";
import { FirstStepsLine } from "../cabinet/first-steps-card";
import { icons } from "../../components/ui/icons";
import { V9Kit } from "./v9-section";
import { KitFoundations } from "./foundations";

export const metadata: Metadata = { title: "UI kit" };
export const dynamic = "force-dynamic";

/* Страница UI kit: все компоненты в обеих темах. Открывается только при локальной разработке (next dev). */

type Month = { key: string; label: string; full: string; year: string; byMethod: Record<string, number>; refunds: number; cash: number; revenue: number; margin: number; advancesEnd: number; debtsEnd: number };
type Summary = {
  months: Month[];
  cur: { days: { d: number; cumRevenue: number }[] };
  prev: { days: { d: number; cumRevenue: number }[] };
  services: { cur: { total: number; rows: { id: string; name: string; revenue: number }[] } };
  /** Выручка услуг за 1–23 октября — посчитана из docs/demo-data/demo-cabinet.json для образца сравнения. */
  october: Record<string, number>;
};

const colors = ["bg", "surface", "surface-2", "surface-3", "line", "line-strong", "field-line", "ink", "ink-2", "ink-3", "ink-4",
  "accent", "accent-hover", "accent-soft", "focus", "good", "good-soft", "warn", "warn-soft", "bad", "bad-soft", "today"];
const series = ["s1", "s2", "s3", "s4", "s5", "s6", "s-other"];

function Kit({ summary }: { summary: Summary }) {
  const months = summary.months;
  const nov = months.at(-1)!;
  const methodKeys = [
    { key: "Карта", label: "Карта", color: "var(--s1)" },
    { key: "Наличные", label: "Наличные", color: "var(--s3)" },
    { key: "Перевод", label: "Перевод", color: "var(--s5)" },
  ];
  const rows = summary.services.cur.rows;
  const parts = rows.slice(0, 5).map((row, index) => ({ label: row.name, value: row.revenue, color: `var(--s${index + 1})` }));
  const rest = rows.slice(5).reduce((all, row) => all + row.revenue, 0);
  if (rest) parts.push({ label: "Остальное", value: rest, color: "var(--s-other)" });

  return <div className="kit-col">
    <Section title="Цвета" icon="drop" description="Смысловые токены. Сырых цветов в экранах нет.">
      <div className="kit-swatches">{colors.map(name => <div key={name}><i style={{ background: `var(--${name})` }} /><code>--{name}</code></div>)}</div>
      <div className="kit-swatches">{series.map(name => <div key={name}><i style={{ background: `var(--${name})` }} /><code>--{name}</code></div>)}</div>
    </Section>

    <KitFoundations />
    <Section title="Глубина и состояния" icon="stock">
      <div className="kit-depth">
        <div>Карточка</div><div>Главная карточка</div><div>Лист</div>
      </div>
      <div className="row">
        <Tag icon="debt" tone="bad">Долг</Tag><Tag icon="course" tone="accent">Повтор</Tag>
        <Tag icon="bell" tone="warn">Напоминание</Tag><Tag icon="stock" tone="good">В наличии</Tag>
      </div>
      <div className="row" aria-label="Формы препаратов">
        <Icon name="syringe" label="Шприц" weight="duotone" /><Icon name="ampoule" label="Ампула" weight="duotone" />
        <Icon name="vial" label="Флакон" weight="duotone" /><Icon name="tube" label="Туба" weight="duotone" />
      </div>
    </Section>
    <Section title="Типографика" icon="tag" description="Manrope во всём интерфейсе. Табличные цифры для сумм и дат.">
      <div className="stack-sm">
        <p style={{ fontSize: "var(--t-h1)", fontWeight: 700, letterSpacing: "-0.04em", lineHeight: 1.1 }}>Закрытие приёма</p>
        <p style={{ fontSize: "var(--t-h3)", fontWeight: 650 }}>Заголовок блока · 17 px</p>
        <p>Основной текст 15 px. Клиентка Дилноза пришла на третью процедуру курса.</p>
        <p className="small muted">Подпись 13 px — единицы, даты, пояснения.</p>
        <p className="kpi-value" style={{ fontSize: "1.75rem", fontWeight: 700, letterSpacing: "-0.045em" }}>{shortMoney(nov.cash, "млн").number}<span className="unit" style={{ fontSize: "0.62em", color: "var(--ink-3)" }}> млн</span></p>
      </div>
    </Section>

    <Section title="Кнопки" icon="check" description="Главная — одна на экран. Нажатие — сжатие 0.97 за 120 мс.">
      <Row center>
        <Button variant="primary" icon="check">Завершить приём</Button>
        <Button icon="plus">Записать</Button>
        <Button variant="ghost">Отмена</Button>
        <Button variant="danger" icon="reverse">Обратная запись</Button>
      </Row>
      <Row center>
        <Button variant="primary" size="sm">Малая</Button>
        <Button variant="primary" size="lg" icon="check">Большая</Button>
        <Button variant="primary" disabled>Недоступна</Button>
        <button className="btn btn-primary" aria-busy="true" disabled><span className="spinner" aria-hidden="true" />Сохраняем…</button>
        <Button variant="good" icon="check">Сохранено</Button>
        <button className="icon-btn" aria-label="Поиск"><Icon name="search" /></button>
      </Row>
    </Section>

    <Section title="Поля" icon="edit" description="Граница 3 : 1, фокус — кольцо, ошибка не стирает введённое.">
      <Row>
        <Input label="Имя клиента" placeholder="Например, Севара Рахимова" />
        <Input label="Заполнено" defaultValue="Дилноза Юсупова" />
      </Row>
      <Row>
        <Input label="С ошибкой" defaultValue="12.13.2026" aria-invalid="true" hint="Проверьте дату." />
        <Input label="Недоступно" defaultValue="Только чтение" disabled />
      </Row>
      <Row>
        <MoneyInput label="Получено сейчас, сум" defaultValue="1000000" />
        <Field label="Способ оплаты"><Select defaultValue="cash"><option value="cash">Наличные</option><option>Карта</option><option>Перевод</option></Select></Field>
      </Row>
      <Row>
        <Input label="Своя дата (календарь — кнопкой, Alt+↓ или касанием)" type="date" defaultValue="2026-11-23" />
        <Input label="Время" type="time" defaultValue="11:30" />
      </Row>
      <Field label="Заметка о приёме"><textarea placeholder="Что важно помнить к следующему визиту" /></Field>
      <div className="file-drop"><input id="kit-file" type="file" /><label className="file-drop-face" htmlFor="kit-file">
        <span className="file-icon"><Icon name="camera" /></span><span><strong>Снять или выбрать фото</strong><span className="field-hint">Фото до · камера или галерея, до 12 МБ</span></span>
      </label></div>
    </Section>
    <Section title="Вкладки" icon="columns" description="Подчёркивание переезжает; стрелки ←/→, Home/End; открываются по якорю ссылки.">
      <Tabs label="Пример вкладок" tabs={[{ id: "kit-history", label: "История", count: 3 }, { id: "kit-plan", label: "План" }, { id: "kit-photo", label: "Фото", count: 6 }, { id: "kit-money", label: "Расчёты" }]}>
        <p className="small muted">Три визита курса биоревитализации.</p>
        <p className="small muted">План из четырёх процедур, шаг 3 сделан.</p>
        <p className="small muted">Шесть учебных фото «до» и «после».</p>
        <p className="small muted">Аванс 1 000 000 сум, долга нет.</p>
      </Tabs>
    </Section>

    <Section title="Метки, отборы, аватары" icon="tag">
      <div className="chips">
        <Tag>Записан</Tag><Tag tone="accent" now>Сейчас</Tag><Tag tone="good" icon="check">Завершён</Tag>
        <Tag tone="warn">Срок прошёл</Tag><Tag tone="bad">Долг 350 000</Tag><Tag tone="accent">Аванс 1 000 000</Tag><Tag tone="outline" icon="window">10–17 дек.</Tag>
      </div>
      <div className="chips">
        <button className="chip" aria-pressed="true">Все <span className="count">35</span></button>
        <button className="chip" aria-pressed="false">С долгом <span className="count">6</span></button>
        <button className="chip" disabled>Недоступно</button>
      </div>
      <div className="seg"><button aria-pressed="true">Выручка</button><button aria-pressed="false">Касса</button></div>
      <Row center><Avatar name="Дилноза Юсупова" size="lg" /><Avatar name="Гулноза Каримова" /><Avatar name="Феруза Юсупова" /><Avatar name="Малика Исмаилова" size="sm" /></Row>
    </Section>

    <Section title="Сообщения и состояния" icon="info">
      <Banner tone="warn" icon="shield"><strong>Противопоказания.</strong> Аллергия на лидокаин</Banner>
      <Banner tone="accent" icon="agreement">Написать о четвёртой процедуре · 10–17 декабря</Banner>
      <Notice tone="good">Фото сохранено.</Notice>
      <Notice error>Не удалось загрузить фото. Повторите попытку.</Notice>
      <Empty icon="today" title="На этот день записей пока нет." action={<Button size="sm" icon="plus">Записать клиента</Button>}>Запишите клиента — запись появится по времени.</Empty>
      <div className="stack-sm" aria-hidden="true"><div className="sk" style={{ height: 14, width: "60%" }} /><div className="sk" style={{ height: 56 }} /><div className="sk" style={{ height: 56 }} /></div>
      <Disclosure summary="Платёж или возврат" icon="cash"><p className="small">Раскрытие: стрелка поворачивается, содержимое поднимается на 8 px.</p></Disclosure>
    </Section>

    <Section title="Записи дня" icon="today">
      <ul className="appts">
        <li><a className="appt" data-state="done" href="#"><span className="appt-time"><b>10:00</b><small>75 мин</small></span><span className="appt-who"><b>Севара Рахимова</b><small>Чистка лица</small></span><span className="appt-end"><Tag tone="good" icon="check">Завершён</Tag></span></a></li>
        <li><a className="appt" data-state="now" href="#"><span className="appt-time"><b>11:30</b><small>60 мин</small></span><span className="appt-who"><b>Дилноза Юсупова</b><small>Биоревитализация · 3 из 4</small></span><span className="appt-end"><Tag tone="accent" now>Сейчас</Tag></span></a></li>
        <li><a className="appt" href="#"><span className="appt-time"><b>14:00</b><small>40 мин</small></span><span className="appt-who"><b>Малика Исмаилова</b><small>Пилинг</small></span><span className="appt-end"><Tag tone="bad">Долг 350 000</Tag></span></a></li>
      </ul>
    </Section>

    <Section title="Плитки показателей" icon="bars" description={`${nov.full} ${nov.year} · из демонстрационного кабинета`}>
      <dl className="kpis kit-kpis">
        {([["Касса", "cash", "var(--s1)"], ["Выручка", "revenue", "var(--s1)"], ["Остаток после затрат", "margin", "var(--s6)"], ["Авансы", "advancesEnd", "var(--accent)"], ["Долги", "debtsEnd", "var(--bad)"]] as const).map(([label, key, color]) => {
          const value = shortMoney(nov[key]);
          return <div className="kpi" key={key}><dt><span className="kpi-dot" style={{ background: color }} />{label}</dt>
            <dd><p className="kpi-value">{value.number}<span className="unit"> {value.unit}</span></p>
              <p className="kpi-exact">{nov[key].toLocaleString("ru-RU")} сум</p>
              <Sparkline values={months.map(month => month[key])} color={color} label={`${label} по месяцам`} /></dd></div>;
        })}
      </dl>
    </Section>

    <Section title="Графики" icon="line" description="Линии сглажены монотонно (D-023). Подсказка — при наведении и касании.">
      <LineChart caption="Выручка накопленным итогом, ноябрь и октябрь" labels={summary.cur.days.map(day => `${day.d} ноя`)}
        series={[
          { label: "Ноябрь", color: "var(--s1)", values: summary.cur.days.map(day => day.cumRevenue), area: true },
          { label: "Октябрь", color: "var(--ink-3)", values: summary.cur.days.map((_, index) => summary.prev.days[index]?.cumRevenue ?? null), dashed: true },
        ]} />
      <StackedBars caption="Поступления по месяцам" keys={methodKeys}
        columns={months.map(month => ({ label: month.label.toLowerCase(), full: `${month.full} ${month.year}`, parts: month.byMethod, negative: month.refunds }))} />
      <Donut caption="Выручка по услугам за ноябрь" parts={parts} center={`${shortMoney(summary.services.cur.total, "млн").number} млн`} />
      <div className="chart-empty"><Icon name="line" />Пустое состояние графика: для линии нужно хотя бы два дня с данными.</div>
    </Section>

    <Section title="Новое в книге v7" icon="sparkle" description="Легенда-кнопки (у столбиков выше), полосы сравнения, остаток склада, каркас загрузки, строка первых шагов.">
      <CompareBars caption="Услуги: ноябрь к октябрю" nowLabel="1–23 ноября" cmpLabel="1–23 октября"
        rows={rows.slice(0, 4).map(row => ({ label: row.name, now: row.revenue, before: summary.october[row.id] ?? null }))} />
      <ValueBars caption="Остаток по препаратам" rows={[
        { label: "Ревиталь HA 2 мл", value: 2_000_000, text: "2 млн сум", note: "4 · шприц" },
        { label: "Мезококтейль 5 мл", value: 1_400_000, text: "1,4 млн сум", note: "7 · ампула" },
        { label: "Пилинг-состав 30 мл", value: 140_000, text: "140 000 сум", note: "2 · флакон" },
      ]} />
      <FirstStepsLine steps={{ stock: true, client: true, visit: false, agreement: false, finances: false, done: 2, total: 5 }} />
      <Skeleton kind="finances" />
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}><Button variant="primary" disabled>Применить</Button><Tag>Нейтральная · контур</Tag><span className="count">12</span></div>
    </Section>

    <V9Kit />

    <Section title="План, партия, деньги клиента" icon="plan">
      <div className="plan-rail" aria-hidden="true"><i data-status="done" /><i data-status="done" /><i data-status="agreed" /><i data-status="proposed" /></div>
      <ol className="steps">
        <li className="step" data-status="done"><span className="step-n">3</span><div className="step-body"><p className="step-title">Биоревитализация · Сделано</p><p className="step-meta"><Tag tone="outline" icon="window">3–19 нояб.</Tag><span>1 000 000 сум</span></p></div></li>
        <li className="step" data-status="proposed"><span className="step-n">4</span><div className="step-body"><p className="step-title">Биоревитализация · Предложено</p><p className="step-meta"><Tag tone="outline" icon="window">10–17 дек.</Tag><span>1 000 000 сум</span></p></div></li>
      </ol>
      <div className="batch"><div className="batch-head"><span className="batch-letter"><Icon name="syringe" /></span><div className="lrow-main"><strong className="lrow-title">Ревиталь HA 2 мл · Партия B</strong><span className="lrow-sub">500 000 сум за единицу</span></div></div>
        <div className="cells">{[0, 1, 2, 3, 4].map(index => <i key={index} className={index < 1 ? "used" : undefined} />)}</div></div>
      <div className="bal"><div className="bal-bar"><i className="used" style={{ width: "75%" }} /><i className="left" style={{ width: "25%" }} /></div>
        <div className="bal-legend"><span><i style={{ background: "var(--seq-3)" }} />Списано услугами 3 000 000</span><span><i style={{ background: "var(--accent)" }} />Остаток аванса 1 000 000</span></div></div>
    </Section>

    <Section title="Таблица" icon="table" flush>
      <div className="tbl-wrap" style={{ margin: 0, padding: "0 18px 12px" }}><table className="tbl tbl-cards">
        <thead><tr><th>Дата</th><th>Клиент</th><th>Операция</th><th className="r">Сумма</th></tr></thead>
        <tbody>
          <tr><td>01.09</td><td><a href="#">Дилноза Юсупова</a></td><td><Tag tone="good">Перевод</Tag></td><td className="r"><b>4 000 000 сум</b></td></tr>
          <tr><td>26.11</td><td><a href="#">Дилноза Юсупова</a></td><td><Tag tone="bad">Возврат</Tag></td><td className="r"><b className="money-neg">−400 000 сум</b></td></tr>
        </tbody>
      </table></div>
    </Section>

    <Section title="Пиктограммы" icon="sparkle" description={`${Object.keys(icons).length} знаков, сетка 24, линия 1.6`}>
      <ul className="kit-icons">{(Object.keys(icons) as IconName[]).map(name => <li key={name} title={name}><Icon name={name} /><code>{name}</code></li>)}</ul>
    </Section>
  </div>;
}

export default async function UiKitPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  const summary = JSON.parse(await readFile(join(process.cwd(), "../docs/demo-data/demo-summary.json"), "utf8")) as Summary;
  const cabinet = JSON.parse(await readFile(join(process.cwd(), "../docs/demo-data/demo-cabinet.json"), "utf8")) as { accruals: { date: string; amount: number; serviceId: string }[] };
  summary.october = {};
  for (const item of cabinet.accruals) if (item.date >= "2026-10-01" && item.date <= "2026-10-23") summary.october[item.serviceId] = (summary.october[item.serviceId] ?? 0) + item.amount;
  return <main className="kit">
    <header className="kit-head">
      <div className="auth-brand"><span className="brand-mark" aria-hidden="true">GD</span>Glow Data · UI kit</div>
      <p className="small muted">Только локально. Источник: DESIGN.md, docs/brand/ui-kit-spec.md, токены издания 07, изменения v9 — docs/brand/v9-changes.md. Числа — из docs/demo-data. <a href="/ui-kit/screens">Эскизы новых экранов</a></p>
    </header>
    <div className="kit-grid">
      <section data-theme="light" className="kit-theme" aria-label="Светлая тема"><h2 className="kit-theme-title"><Icon name="sun" />Светлая</h2><Kit summary={summary} /></section>
      <section data-theme="dark" className="kit-theme" aria-label="Тёмная тема"><h2 className="kit-theme-title"><Icon name="moon" />Тёмная</h2><Kit summary={summary} /></section>
    </div>
  </main>;
}
