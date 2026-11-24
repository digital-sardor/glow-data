import { ActionLink, Disclosure, Section, Stack, Tag } from "../../components/ui";
import { plural } from "../../components/clients/format";
import { can } from "../../lib/features";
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

/** «Подготовка к завтра» шагом внутри «Закрыть день» (K, 24.11): одна строка-раскрытие — сколько записей,
    кто не подтвердил и хватит ли препаратов. Отдельной карточки на «Сегодня» нет. */
export async function TomorrowStep({ date }: { date: string }) {
  if (!await can("tomorrow")) return null;
  const { data } = await cabinet(async sql => ({ data: await tomorrowSummary(sql, date) }));
  if (!data || !data.appointments.length) return null;
  const unconfirmed = data.appointments.filter(row => !row.confirmed);
  const short = data.stock.filter(item => BigInt(item.needed) > BigInt(item.available));
  const count = data.appointments.length;
  // Сами записи ниже строками «Напомнить» — в подписи только то, что нужно решить: подтверждения и препараты.
  const parts = [unconfirmed.length ? `не подтвердили ${unconfirmed.length} из ${count}` : `${count} ${plural(count, "запись", "записи", "записей")} подтверждены`,
    ...(data.stock.length ? [short.length ? `не хватает ${short.length} ${plural(short.length, "препарата", "препаратов", "препаратов")}` : "препаратов хватает"] : [])];
  return <Disclosure id="day-tomorrow" icon="today" summary={`Завтра · ${parts.join(" · ")}`}>
    <Stack>
      {unconfirmed.length > 0 && <div className="tomorrow-step-group">
        <p className="small muted">Без подтверждения</p>
        {unconfirmed.map(row => <ActionLink key={row.id} size="sm" href={`/cabinet/appointments/${row.id}`}>{row.time} · {row.client}</ActionLink>)}
      </div>}
      {data.stock.length > 0 && <ul className="tomorrow-step-stock">{data.stock.map(item => {
        const lacks = BigInt(item.needed) > BigInt(item.available);
        return <li key={item.id}><span><b>{item.name}</b> · нужно {formatQty(item.needed, item.unit)}, есть {formatQty(item.available, item.unit)}</span>
          <Tag tone={lacks ? "warn" : "good"}>{lacks ? "Не хватает" : "Хватает"}</Tag></li>;
      })}</ul>}
      {data.unknownNorms > 0 && <p className="small muted">Без нормы препарата в паспорте услуги: {data.unknownNorms} {plural(data.unknownNorms, "запись", "записи", "записей")}.</p>}
      <ActionLink href={`/cabinet?day=${data.day}`} size="sm" variant="quiet">Расписание на {dateText(data.day)}</ActionLink>
    </Stack>
  </Disclosure>;
}
