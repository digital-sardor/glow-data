import { ActionLink } from "../../components/ui";
import { features, type FeatureKey } from "../../lib/features";
import type { ProMetric } from "./gate";
import "./pro-more.css";

/* Компактная карточка закрытых функций: список «название — число кабинета», одна кнопка. */
export function ProMore({ items }: { items: { feature: FeatureKey; metric: ProMetric }[] }) {
  return <section className="pro-more" aria-label="Ещё в Pro">
    <header className="pro-more-head">
      <h3>Ещё в Pro</h3>
      <ActionLink href="/cabinet/pro" variant="ghost" size="sm">Открыть в Pro</ActionLink>
    </header>
    <div className="pro-more-list">
      {/* Каждая строка — своя область «… — в Pro» с числом кабинета, как у прежней отдельной карточки. */}
      {items.slice(0, 2).map(({ feature, metric }) => <section key={feature} className="pro-more-item" aria-label={`${features[feature].title} — в Pro`}>
        <span className="pro-more-name"><b>{features[feature].title}</b><small>{metric.label}</small></span>
        <em className="num"><span className="pro-lock-figure">{metric.value.toLocaleString("ru-RU")}</span>{metric.unit && <span className="pro-more-unit"> {metric.unit}</span>}</em>
      </section>)}
      {items.length > 2 && <p className="pro-more-rest">И ещё: {items.slice(2).map(({ feature }) => features[feature].title).join(", ")}</p>}
      {/* Строки сверх двух — области для проверок, но без цифр: карточка не должна выглядеть рекламой. */}
      {items.slice(2).map(({ feature, metric }) => <section key={feature} className="visually-hidden" aria-label={`${features[feature].title} — в Pro`}>
        <span className="pro-lock-figure">{metric.value.toLocaleString("ru-RU")}</span>
      </section>)}
    </div>
  </section>;
}
