import Link from "next/link";
import { Disclosure, Icon } from "../../components/ui";
import type { FirstSteps } from "../../lib/first-steps";
import { HideSteps } from "./first-steps-hide";

/* «Начните за 5 шагов» (D-032): лента над расписанием, пока шаги не пройдены. Шаги отмечаются сами — по данным кабинета.
   Тексты — из отчёта U (раздел 3.2), «клиентка» заменена на «клиент». */
const items = [
  { key: "client", title: "Добавьте первого клиента", text: "Достаточно имени, времени и услуги. Телефон и заметки можно добавить позже.", href: "#quick-appointment", action: "Записать первого клиента" },
  { key: "stock", title: "Добавьте препарат на склад", text: "Название, серия с упаковки, срок годности и цена закупки. Тогда на приёме препарат выбирается в одно касание.", href: "/cabinet/stock#receive", action: "Добавить препарат" },
  { key: "visit" },
  { key: "agreement" },
  { key: "finances", title: "Загляните в «Финансы»", text: "Сколько заработали, кто должен и сколько осталось после расходов на препараты.", href: "/cabinet/finances", action: "Открыть «Финансы»" },
] as const;

export function FirstStepsCard({ steps, appointmentHref, agreementClient, importing }: {
  steps: FirstSteps; appointmentHref: string | null; agreementClient?: string; importing?: boolean;
}) {
  const [client, stock, visit, agreement, finances] = items;
  const tasks = [
    client,
    { ...visit, href: appointmentHref ?? "#quick-appointment",
      title: steps.visit ? "Первый приём проведён" : appointmentHref ? "Проведите первый приём" : "Создайте первую запись",
      text: appointmentHref ? "Проверьте услугу и цену. После процедуры укажите расход и завершите приём." : "Выберите клиента из списка, укажите время и услугу.",
      action: appointmentHref ? "Открыть запись" : "Создать запись" },
    { ...agreement, title: "Договоритесь о следующем визите", href: agreementClient ? `/cabinet/clients/${agreementClient}#agreements` : "/cabinet/clients",
      text: "Укажите в карточке клиента, когда и о чём напомнить. В этот день задача появится на экране «Сегодня».",
      action: agreementClient ? "Добавить напоминание" : "Выбрать клиента" },
    finances, stock,
  ];
  const next = tasks.find(task => !steps[task.key]);
  function taskRow(item: typeof tasks[number]) {
    const ok = steps[item.key];
    const current = item === next;
    return <li key={item.key} data-done={ok ? "" : undefined} aria-current={current ? "step" : undefined}>
      <span className="first-steps-mark" aria-hidden="true">{ok ? <Icon name="check" /> : tasks.indexOf(item) + 1}</span>
      <div>
        <b>{item.title}{ok && <span className="visually-hidden"> — сделано</span>}</b>
        {current && <p>{item.text}</p>}
        {!ok && (current || item.key === "stock" || item.key === "finances") && <div className="start-actions">
          <Link className={current ? "btn btn-primary" : "btn btn-sm"} href={item.href} prefetch={false}>
            {item.key === "client" && <Icon name="plus"/>}{item.action}
          </Link>
          {item.key === "client" && importing && <Link className="btn" href="/cabinet/growth/import" prefetch={false}>Импорт клиентов</Link>}
        </div>}
      </div>
    </li>;
  }
  return <section className="card first-steps" aria-labelledby="first-steps-title" data-testid="first-steps">
    <header className="first-steps-head">
      <h2 id="first-steps-title">{next ? "Начните за 5 шагов" : "Все 5 шагов пройдены"}</h2>
      <HideSteps />
    </header>
    <div className="first-steps-prog">
      <div className="first-steps-seg" aria-hidden="true">{tasks.map(task => <i key={task.key} data-on={steps[task.key] ? "" : undefined} />)}</div>
      <span className="first-steps-count">{steps.done} из {steps.total}</span>
    </div>
    {next && <ol className="first-steps-list">{taskRow(next)}</ol>}
    <Disclosure summary={next ? "Остальные шаги" : "Что сделано"}>
      <ol className="first-steps-list">{tasks.filter(item => item !== next).map(taskRow)}</ol>
    </Disclosure>
  </section>;
}

/** Свёрнутая лента: одна строка «Первые шаги N из 5», нажатие раскрывает ленту (глава книги «Первый запуск»). */
export function FirstStepsLine({ steps }: { steps: FirstSteps }) {
  return <Link prefetch={false} className="first-steps-line" href="/cabinet?steps=1" data-testid="first-steps-line">
    <Icon name="sparkle" /><span>Первые шаги</span><b>{steps.done} из {steps.total}</b><Icon name="chevron-right" className="first-steps-line-end" />
  </Link>;
}
