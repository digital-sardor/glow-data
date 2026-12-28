import Link from "next/link";
import type { Pipeline } from "../../lib/analytics-operations";
import { dateText } from "../../lib/dates";
import { monthEnd } from "../../lib/periods";
import { Icon } from "../ui";
import styles from "./pipeline.module.css";

const money = (amount: string | bigint) => BigInt(amount).toLocaleString("ru-RU") + " сум";

export function MonthPipeline({ data, today }: { data: Pipeline; today: string }) {
  const missed = data.cancelled + data.absent;
  if (!missed && !data.upcoming) return null;
  const priced = missed - data.ambiguous - data.unpriced - data.replaced - data.partial;
  return <details className={styles.panel} data-testid="month-pipeline">
    <summary>
      <span>{data.upcoming ? "Прогноз на " + dateText(monthEnd(today)) : "Отмены и неявки за текущий месяц"}</span>
      <strong>{data.upcoming ? money(BigInt(data.earned) + BigInt(data.planned)) : missed}</strong>
      <Icon name="chevron-down" />
      {data.missing>0 && <small>Не включены записи без цены · {data.missing}</small>}
    </summary>
    <div className={styles.content}>
      <section>
        <h3>Прогноз на текущий месяц</h3>
        <dl>
          <div><dt>Уже начислено</dt><dd>{money(data.earned)}</dd></div>
          <div><dt>С ценой · {data.upcoming-data.missing} из {data.upcoming}</dt><dd>{money(data.planned)}</dd></div>
        </dl>
        <p>Начисления плюс стоимость будущих приёмов с известной ценой. Свободные окна не учитываются.</p>
        {data.firstDay ? <Link prefetch={false} href={`/cabinet?day=${data.firstDay}#day-bookings`}>
          Без цены · {data.missing}. Проверить {dateText(data.firstDay)}
        </Link> : <Link prefetch={false} href="/cabinet?view=week">Открыть расписание</Link>}
      </section>
      <section>
        <h3>Что не состоялось</h3>
        <dl>
          <div><dt>Отмены / неявки</dt><dd>{data.cancelled} / {data.absent}</dd></div>
          <div><dt>Оценка по прайсу · {priced}</dt><dd>{priced ? money(data.vacant) : "—"}</dd></div>
        </dl>
        <p>Стоимость услуг по пропущенным записям этого месяца. В расходы не входит.</p>
        {!!(missed-priced) && <p>{[data.replaced && `Время заняли другие записи · ${data.replaced}`, data.partial && `Время занято частично · ${data.partial}`, data.ambiguous && `Пересечения отмен и неявок · ${data.ambiguous}`, data.unpriced && `Без цены · ${data.unpriced}`].filter(Boolean).join(". ")}.</p>}
      </section>
    </div>
  </details>;
}
