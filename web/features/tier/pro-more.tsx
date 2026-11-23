import { ActionLink } from "../../components/ui";
import { features, type FeatureKey } from "../../lib/features";
import type { ProMetric } from "./gate";
import "./pro-more.css";

/* «Ещё в Pro» — одна тихая строка: названия закрытых функций и ссылка (K, круг 8: числа повторяли цифры экрана).
   Числа кабинета остаются только для чтения с экрана и проверок — по областям «… — в Pro»; видны они на «Что даёт Pro». */
export function ProMore({ items }: { items: { feature: FeatureKey; metric?: ProMetric; /** Своя подпись вместо названия функции. */ title?: string }[] }) {
  return <section className="pro-more" aria-label="Ещё в Pro">
    <p className="pro-more-line"><b>Ещё в Pro:</b> {items.map(({ feature, title }) => title ?? features[feature].title).join(", ")}</p>
    <ActionLink href="/cabinet/pro" variant="ghost" size="sm">Открыть в Pro</ActionLink>
    <div className="visually-hidden">
      {items.map(({ feature, metric }) => metric && <section key={feature} aria-label={`${features[feature].title} — в Pro`}>
        {metric.label} <span className="pro-lock-figure">{metric.value.toLocaleString("ru-RU")}</span>{metric.unit && ` ${metric.unit}`}
      </section>)}
    </div>
  </section>;
}
