import { ActionLink, Section, Stack, Tag } from "../../components/ui";
import { cabinet, dateText } from "../../lib/practice";
import { formatQty } from "../stock2";
import { tomorrowSummary } from "./tomorrow";

export async function TomorrowCard({ date }: { date: string }) {
  const { data } = await cabinet(async sql => ({ data: await tomorrowSummary(sql, date) }));
  if (!data) return null;
  return <Section title="Подготовка к завтра" className="schedule-advanced" id="schedule-tomorrow" description={dateText(data.day)}
    action={<ActionLink href={`/cabinet?day=${data.day}`} size="sm">К расписанию</ActionLink>}>
    {data.appointments.length ? <Stack>
      <p className="small">Записей: {data.appointments.length} · Без подтверждения: {data.unconfirmed}</p>
      <ul className="ui-stack schedule-list">{data.appointments.map(row => <li key={row.id}>
        <div className="schedule-list-label">
          <b>{row.time} · {row.client}</b>
          {row.service && <span className="small">{row.service}</span>}
          {row.contraindications && <span className="small">Противопоказания из карточки: {row.contraindications}</span>}
        </div>
        <Tag tone={row.confirmed ? "good" : "warn"}>{row.confirmed ? "Подтвердила" : "Без подтверждения"}</Tag>
        <ActionLink href={`/cabinet/appointments/${row.id}`} size="sm">К записи</ActionLink>
      </li>)}</ul>
      {data.stock.length > 0 && <>
        <h3>Препараты по текущим остаткам</h3>
        <ul className="ui-stack schedule-list">{data.stock.map(item => {
          const short = BigInt(item.needed) > BigInt(item.available);
          return <li key={item.id}>
            <div className="schedule-list-label"><b>{item.name}</b>
              <span className="small">Нужно {formatQty(item.needed, item.unit)} · Есть {formatQty(item.available, item.unit)}</span></div>
            <Tag tone={short ? "warn" : "good"}>{short ? "Не хватает" : "Хватает"}</Tag>
          </li>;
        })}</ul>
      </>}
      {data.unknownNorms > 0 && <p className="small muted">Записей без указанной нормы препарата: {data.unknownNorms}.</p>}
    </Stack> : <p className="small muted">На завтра пока нет записей.</p>}
  </Section>;
}

export async function tomorrowPreview({ date }: { date: string }) {
  const { data } = await cabinet(async sql => ({ data: await tomorrowSummary(sql, date) }));
  return data && data.appointments.length ? { label: "Без подтверждения на завтра", value: data.unconfirmed } : null;
}
