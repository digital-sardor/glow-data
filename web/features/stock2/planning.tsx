import { Disclosure, Input, Row, Stack, Tag } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { businessClock, cabinet, dateShort } from "../../lib/practice";
import { openVial, recordLoss, setMinimum, undoLoss } from "./actions";
import { ChoiceField, QuantityField, RequestKey } from "./fields";
import { shoppingList } from "./forecast";
import { formatQty } from "./quantity";

export async function OpenVials() {
  const { day, vials, batches, losses } = await cabinet(async sql => {
    const { day } = await businessClock(sql);
    const vials = await sql<{id:string; name:string; unit:string; series:string; remaining:string; expiry:string}[]>`
      select v.id,b.name,b.unit,b.series,v.remaining::text,v.use_through::text as expiry from glow.stock2_vial_balances v
      join glow.stock2_balances b on b.id=v.batch_id where v.remaining>0 order by v.use_through,b.name,v.id`;
    const batches = await sql<{id:string; name:string; unit:string; series:string; milli:string}[]>`
      select b.id,b.name,b.unit,b.series,p.milli::text from glow.stock2_balances b join glow.stock2_portions p on p.batch_id=b.id
      where p.opened_on is null and p.expiry>=${day}::date and p.milli>0 order by b.name,p.expiry,b.series`;
    const losses = await sql<{id:string; name:string; series:string; unit:string; milli:string; note:string; day:string; reversed:boolean}[]>`
      select m.id,b.name,b.series,b.unit,-m.quantity_milli as milli,m.stock_note as note,m.recorded_on::text as day,
        exists(select from glow.stock_movements r where r.reversal_of=m.id) as reversed from glow.stock2_movements m
      join glow.stock2_balances b on b.id=m.batch_id where m.kind='loss' and m.reversal_of is null order by m.recorded_on desc,m.id`;
    return { day,vials,batches,losses };
  });
  const vialName = (v: typeof vials[number]) => `${v.name} · ${v.series} · № ${v.id.slice(0,4).toUpperCase()}`;
  return <Disclosure id="stock2-openVials" summary={vials.length ? `Вскрытые флаконы · ${vials.length}` : "Вскрытые флаконы"} icon="stock">
    <Stack>
      {!vials.length && <p className="small muted">Вскрытых флаконов с остатком пока нет.</p>}
      {!!vials.length && <ul className="stock2-list">{vials.map(v => <li key={v.id}><strong>{vialName(v)}</strong>
        <span>{formatQty(v.remaining,v.unit)} · годен по {dateShort(v.expiry)} включительно</span>
        {v.expiry < day && <Tag tone="warn">Срок истёк</Tag>}</li>)}</ul>}
      {!!batches.length && <Disclosure summary="Отметить вскрытие" quiet>
        <MutationForm save={openVial} submit="Сохранить вскрытие" done="Вскрытие сохранено">
          <RequestKey /><ChoiceField label="Партия" name="batch" options={batches.map(b => ({ id:b.id,label:`${b.name} · ${b.series} · невскрыто ${formatQty(b.milli,b.unit)}` }))} />
          <QuantityField label="Сколько вскрываете из партии" hint="Если партия учтена во флаконах, для одного флакона введите 1. Для других единиц укажите вскрываемое количество в единице выбранной партии." />
          <Row><Input label="Дата вскрытия" type="date" name="day" max={day} defaultValue={day} required />
          <Input label="Срок после вскрытия, дней" name="days" type="number" min={1} max={3650} required hint="По маркировке препарата. День вскрытия входит в срок." /></Row>
        </MutationForm></Disclosure>}
      {!!vials.length && <Disclosure id="stock2-loss" summary="Списать потери" quiet><MutationForm save={recordLoss} submit="Записать потери" done="Потери записаны">
        <RequestKey /><ChoiceField name="vial" label="Флакон" options={vials.map(v => ({id:v.id,label:`${vialName(v)} · ${formatQty(v.remaining,v.unit)}`}))}/>
        <QuantityField label="Количество потерь" /><Input name="note" label="Причина потерь" maxLength={500} required />
      </MutationForm></Disclosure>}
      {!!losses.length && <Disclosure summary="История потерь" quiet><ul className="stock2-list">{losses.map(m => <li key={m.id}>
        <strong>{m.name} · {m.series} · {formatQty(m.milli,m.unit)}</strong><span>{dateShort(m.day)} · {m.note}</span>
        {m.reversed ? <span>Отменено</span> : <MutationForm save={undoLoss} submit="Отменить потери" done="Остаток восстановлен"><input type="hidden" name="movement" value={m.id}/></MutationForm>}
      </li>)}</ul></Disclosure>}
    </Stack>
  </Disclosure>;
}

export async function Forecast() {
  const plan = await cabinet(async sql => shoppingList(sql,(await businessClock(sql)).day));
  const buy = plan.items.filter(item => item.buyMilli > 0);
  const needs = plan.items.filter(item => item.needMilli || item.minMilli);
  return <Disclosure id="stock2-stockForecast" summary={buy.length ? `Купить до воскресенья · ${buy.length}` : "Запас до воскресенья"} icon="stock">
    <Stack>
      <p className="small muted">Расчёт по записям до {dateShort(plan.until)} включительно. Учитываются сроки партий и вскрытых флаконов.</p>
      {buy.length > 0 && <><h3>Список закупки</h3><ul className="stock2-list">{buy.map(item => <li key={item.productId}>
        <strong>{item.name} · {formatQty(item.buyMilli,item.unit)}</strong>
        {item.availableMilli < item.minMilli && <Tag tone="warn">Ниже минимума</Tag>}
      </li>)}</ul></>}
      {needs.length > 0 ? <ul className="stock2-list">{needs.map(item => <li key={item.productId}><strong>{item.name}</strong>
        <span>На записи нужно {formatQty(item.needMilli,item.unit)} · есть {formatQty(item.availableMilli,item.unit)}</span>
        {item.minMilli>0 && <span>Минимум {formatQty(item.minMilli,item.unit)}</span>}</li>)}</ul>
        : <p className="small muted">Потребность появится, когда у записи будет услуга с нормой препарата или вы зададите минимум.</p>}
      {plan.unknown>0 && <p className="field-hint">Записей без нормы препарата — {plan.unknown}. Их расход пока неизвестен.</p>}
      {needs.length>0 && buy.length===0 && <p className="small">Запаса хватает на записи и установленный минимум.</p>}
      {!!plan.items.length && <Disclosure summary="Изменить минимальный остаток" quiet>
        <MutationForm save={setMinimum} submit="Сохранить минимум" done="Минимальный остаток сохранён">
          <ChoiceField name="product" label="Препарат" options={plan.items.map(i => ({id:i.productId,label:`${i.name} · ${i.unit}`}))}/>
          <QuantityField label="Минимальный остаток" /></MutationForm></Disclosure>}
    </Stack>
  </Disclosure>;
}

export const vialsPreview = () => cabinet(async sql => {
  const [r] = await sql`select count(*)::int as n from glow.stock2_vial_balances where remaining>0`;
  return { value:Number(r.n),label:"Вскрытых флаконов с остатком" };
});
export const forecastPreview = () => cabinet(async sql => {
  const [r] = await sql`select count(*)::int as n from glow.products`;
  return { value:Number(r.n),label:"Препаратов в кабинете" };
});
