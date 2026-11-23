import { Section } from "../../components/ui";
import { cabinet } from "../../lib/practice";
import { reliability } from "./metrics";

export async function ClientReliability({ clientId }: { clientId: string }) {
  const stats = await cabinet(sql => reliability(sql, clientId));
  return <Section title="Надёжность клиентки" className="schedule-planning">
    {stats.percent === null ? <p className="small muted">Пока нет данных о посещении.</p> : <dl className="schedule-stats">
      <div><dt>Пришла</dt><dd>{stats.attended}</dd></div>
      <div><dt>Не пришла</dt><dd>{stats.missed}</dd></div>
      <div><dt>Отменила менее чем за сутки</dt><dd>{stats.late}</dd></div>
      <div><dt>Доля состоявшихся</dt><dd>{stats.percent} %</dd></div>
    </dl>}
    {stats.unknown > 0 && <p className="small muted">Записей без времени отмены: {stats.unknown}. Они не входят в расчёт доли.</p>}
  </Section>;
}

export async function reliabilityPreview({ clientId }: { clientId: string }) {
  const stats = await cabinet(sql => reliability(sql, clientId));
  return stats.percent === null ? null : { label: "Состоявшиеся записи", value: stats.percent, unit: "%" };
}
