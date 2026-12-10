import Link from "next/link";
import { Icon } from "../../components/ui";
import type { FirstSteps } from "../../lib/first-steps";
import { HideSteps } from "./first-steps-hide";

/* «Начните за 5 шагов» (D-032): лента над расписанием, пока шаги не пройдены. Шаги отмечаются сами — по данным кабинета.
   Тексты — из отчёта U (раздел 3.2), «клиентка» заменена на «клиент». */
const items = [
  { key: "stock", title: "Добавьте препарат на склад", text: "Название, серия с упаковки, срок годности и цена закупки. Тогда на приёме препарат выбирается в одно касание.", href: "/cabinet/stock#receive", action: "Добавить препарат" },
  { key: "client", title: "Запишите первого клиента", text: "Достаточно имени, времени и услуги. Телефон и заметки можно добавить позже.", href: "#quick-appointment", action: "Записать первого клиента" },
  { key: "visit", title: "Проведите приём", text: "Откройте запись, поставьте цену, выберите препарат и сколько потратили, снимите фото «до». «Завершить» — остальное посчитается само.", href: null, action: "Открыть запись" },
  { key: "agreement", title: "Договоритесь о следующем визите", text: "При закрытии приёма выберите «через 3–4 недели» — клиент появится в «Договорённостях» на «Сегодня», и вы не забудете напомнить.", href: null, action: null },
  { key: "finances", title: "Загляните в «Финансы»", text: "Сколько заработали, кто должен и сколько осталось после расходов на препараты.", href: "/cabinet/finances", action: "Открыть «Финансы»" },
] as const;

export function FirstStepsCard({ steps, appointmentHref }: { steps: FirstSteps; appointmentHref: string | null }) {
  const next = items.find(item => !steps[item.key]);
  const done = steps.done === steps.total;
  return <section className="card first-steps" aria-labelledby="first-steps-title" data-testid="first-steps">
    <header className="first-steps-head">
      <div>
        <h2 id="first-steps-title">{done ? "Все 5 шагов пройдены" : "Начните за 5 шагов"}</h2>
        <p>{done ? "Кабинет готов к работе. Ленту можно снова открыть из профиля." : "Это займёт около 5 минут. Каждый шаг отмечается сам, когда вы его сделали."}</p>
      </div>
      <HideSteps />
    </header>
    <div className="first-steps-prog">
      <div className="first-steps-seg" aria-hidden="true">{items.map((item, index) => <i key={item.key} data-on={index < steps.done ? "" : undefined} />)}</div>
      <span className="first-steps-count">{steps.done} из {steps.total}</span>
    </div>
    <ol className="first-steps-list">
      {items.map((item, index) => {
        const ok = steps[item.key];
        const href = item.key === "visit" ? appointmentHref : item.href;
        return <li key={item.key} data-done={ok ? "" : undefined} aria-current={item === next ? "step" : undefined}>
          <span className="first-steps-mark" aria-hidden="true">{ok ? <Icon name="check" /> : index + 1}</span>
          <div>
            <b>{item.title}{ok && <span className="visually-hidden"> — сделано</span>}</b>
            {item === next && <p>{item.text}</p>}
            {item === next && href && item.action && <Link prefetch={false} className="btn btn-sm btn-primary" href={href}>{item.action}</Link>}
          </div>
        </li>;
      })}
    </ol>
  </section>;
}

/** Свёрнутая лента: одна строка «Первые шаги N из 5», нажатие раскрывает ленту (глава книги «Первый запуск»). */
export function FirstStepsLine({ steps }: { steps: FirstSteps }) {
  return <Link prefetch={false} className="first-steps-line" href="/cabinet?steps=1" data-testid="first-steps-line">
    <Icon name="sparkle" /><span>Первые шаги</span><b>{steps.done} из {steps.total}</b><Icon name="chevron-right" className="first-steps-line-end" />
  </Link>;
}
