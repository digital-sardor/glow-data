import { VisitPicker } from "./visit-picker";
import Link from "next/link";
import { Disclosure, Input, Stack } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { businessClock, cabinet, dateShort, money } from "../../lib/practice";
import { countBatch, linkSupplier, recordReaction, saveSupplier, undoCount } from "./actions";
import { ChoiceField, QuantityField, RequestKey } from "./fields";
import { formatQty } from "./quantity";

export async function Inventory() {
  const { batches, counts } = await cabinet(async sql => ({
    batches:await sql<{id:string; name:string; series:string; unit:string; qty:string}[]>`
      select id,name,series,unit,quantity_milli::text as qty from glow.stock2_balances order by name,expires_on,series`,
    counts:await sql<{id:string; name:string; series:string; unit:string; counted:string; expected:string; note:string; day:string; reversed:boolean}[]>`
      select c.id,b.name,b.series,b.unit,c.counted_milli::text as counted,c.expected_milli::text as expected,c.note,c.recorded_on::text as day,
        exists(select from glow.stock_movements r where r.reversal_of=c.movement_id) as reversed
      from glow.stock2_counts c join glow.stock2_balances b on b.id=c.batch_id order by c.recorded_on desc,c.id`,
  }));
  return <Disclosure id="stock2-inventory" summary="Инвентаризация" icon="stock"><Stack>
    {batches.length ? <MutationForm save={countBatch} submit="Записать результат" done="Пересчёт сохранён">
      <RequestKey /><ChoiceField name="snapshot" label="Партия для пересчёта" options={batches.map(b => ({
        id:b.id+"/"+b.qty,label:`${b.name} · ${b.series} · по учёту ${formatQty(b.qty,b.unit)}`}))}/>
      <QuantityField label="Фактически в партии" />
      <Input name="note" label="Комментарий к пересчёту" required maxLength={500} hint="Разница попадёт в движения склада отдельной записью." />
    </MutationForm> : <p className="small muted">Запишите первый приход в разделе «Препараты».</p>}
    {!!counts.length && <Disclosure summary="Результаты пересчётов" quiet><ul className="stock2-list">{counts.map(c => <li key={c.id}>
      <strong>{c.name} · {c.series} · {dateShort(c.day)}</strong>
      <span>По учёту {formatQty(c.expected,c.unit)} · найдено {formatQty(c.counted,c.unit)}</span><span>{c.note}</span>
      {c.counted===c.expected ? <span>Совпало</span> : c.reversed ? <span>Исправление отменено</span>
        : <MutationForm save={undoCount} submit="Отменить исправление" done="Исправление отменено"><input type="hidden" name="count" value={c.id}/></MutationForm>}
    </li>)}</ul></Disclosure>}
  </Stack></Disclosure>;
}

export async function Suppliers() {
  const { suppliers, prices } = await cabinet(async sql => ({
    suppliers:await sql<{id:string; name:string; contact:string}[]>`select id,name,contact from glow.stock2_suppliers order by name`,
    prices:await sql<{id:string; name:string; series:string; unit:string; day:string; price:string; qty:string; total:string; supplier:string|null; reversed:boolean}[]>`
      select m.id,b.name,b.series,b.unit,m.recorded_on::text as day,m.unit_cost_sum::text as price,
        m.quantity_milli::text as qty,m.amount_delta_sum::text as total,s.name as supplier,exists(select from glow.stock_movements r where r.reversal_of=m.id) as reversed
      from glow.stock2_movements m join glow.stock2_balances b on b.id=m.batch_id
      left join glow.stock2_sources src on src.movement_id=m.id left join glow.stock2_suppliers s on s.id=src.supplier_id
      where m.kind='receipt' and m.reversal_of is null order by b.name,m.recorded_on desc,b.series,m.id`,
  }));
  const available = prices.filter(row => !row.reversed && !row.supplier);
  return <Disclosure id="stock2-suppliers" summary="Поставщики и цены закупки" icon="stock"><Stack>
    {!!suppliers.length && <ul className="stock2-list">{suppliers.map(s => <li key={s.id}><strong>{s.name}</strong>{s.contact && <span>{s.contact}</span>}</li>)}</ul>}
    <Disclosure summary="Добавить поставщика" quiet><MutationForm save={saveSupplier} submit="Сохранить поставщика" done="Поставщик сохранён">
      <Input name="name" label="Название поставщика" maxLength={160} required /><Input name="contact" label="Контакт, если есть" maxLength={160}/>
    </MutationForm></Disclosure>
    {!!suppliers.length && !!available.length && <Disclosure summary="Указать поставщика прихода" quiet>
      <MutationForm save={linkSupplier} submit="Связать с приходом" done="Поставщик прихода сохранён">
        <ChoiceField name="receipt" label="Приход" options={available.map(m => ({id:m.id,label:`${m.name} · ${m.series} · ${dateShort(m.day)} · ${formatQty(m.qty,m.unit)}`}))}/>
        <ChoiceField name="supplier" label="Поставщик" options={suppliers.map(s => ({id:s.id,label:s.name}))}/>
      </MutationForm></Disclosure>}
    <Disclosure summary="История закупочных цен" quiet>{prices.length ? <ul className="stock2-list">{prices.map(m => <li key={m.id}>
      <strong>{m.name} · {money(m.price)} за 1 {m.unit}</strong><span>{dateShort(m.day)} · партия {m.series} · {formatQty(m.qty,m.unit)}</span>
      <span>Сумма прихода {money(m.total)}</span><span>{m.supplier || "Поставщик не указан"}{m.reversed && " · приход отменён"}</span>
    </li>)}</ul> : <p className="small muted">Цены появятся после прихода партии.</p>}</Disclosure>
  </Stack></Disclosure>;
}

export async function Reactions() {
  const { day, uses, notes } = await cabinet(async sql => ({
    ...(await businessClock(sql)),
    uses:await sql<{id:string; label:string}[]>`
      with used as materialized (
        select distinct m.batch_id from glow.stock_movements m
        where m.visit_id is not null and m.quantity_milli<0 and m.recorded_on<=glow.business_date()
          and m.reversal_of is null and m.id not in (
            select reversal_of from glow.stock_movements where reversal_of is not null
          )
      )
      select b.id,p.name || ' · ' || b.series as label from used u
      join glow.batches b on b.id=u.batch_id join glow.products p on p.id=b.product_id order by p.name,b.series`,
    notes:await sql<{id:string; name:string; series:string; client:string; client_id:string; day:string; note:string; reversed:boolean}[]>`
      select r.id,b.name,b.series,c.name as client,c.id as client_id,r.observed_on::text as day,r.note,
        exists(select from glow.stock_movements s where s.reversal_of=m.id) as reversed
      from glow.stock2_reactions r join glow.stock_movements m on m.id=r.movement_id
      join glow.stock2_balances b on b.id=r.batch_id join glow.clients c on c.id=m.client_id
      order by b.name,b.series,r.observed_on desc,r.id`,
  }));
  return <Disclosure id="stock2-batchReactions" summary={notes.length ? `Журнал реакций по партиям · ${notes.length}` : "Журнал реакций по партиям"} icon="stock"><Stack>
    {uses.length ? <Disclosure summary="Добавить наблюдение" quiet><MutationForm save={recordReaction} submit="Записать наблюдение" done="Наблюдение записано">
      <RequestKey /><VisitPicker batches={uses} />
      <Input label="Когда заметили" type="date" name="day" max={day} defaultValue={day} required />
      <Input label="Что наблюдали" name="note" maxLength={1000} required />
    </MutationForm></Disclosure> : <p className="small muted">Добавить наблюдение можно после приёма со списанием препарата.</p>}
    {notes.length ? <ul className="stock2-list">{notes.map(n => <li key={n.id}><strong>{n.name} · партия {n.series}</strong>
      <span>{dateShort(n.day)} · <Link prefetch={false} href={`/cabinet/clients/${n.client_id}`}>{n.client}</Link></span><span>{n.note}</span>{n.reversed && <span>Списание на приёме отменено</span>}
    </li>)}</ul> : <p className="small muted">Наблюдений пока нет.</p>}
  </Stack></Disclosure>;
}

export const inventoryPreview = () => cabinet(async sql => {
  const [r] = await sql`select count(*)::int as n from glow.batches`;
  return { value:Number(r.n),label:"Партий для пересчёта" };
});
export const suppliersPreview = () => cabinet(async sql => {
  const [r] = await sql`select count(*)::int as n from glow.stock2_suppliers`;
  return { value:Number(r.n),label:"Поставщиков в кабинете" };
});
export const reactionsPreview = () => cabinet(async sql => {
  const [r] = await sql`select count(*)::int as n from glow.stock2_reactions`;
  return { value:Number(r.n),label:"Наблюдений по партиям" };
});
