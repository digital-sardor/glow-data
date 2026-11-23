import { ActionLink, Disclosure, Empty, Icon, Input, MoneyInput, PageHeader, Row, Section, Tag } from "../../../components/ui";
import { ValueBars } from "../../../components/ui/charts";
import { ProfileButton } from "../../../components/ui/profile-menu";
import { MutationForm } from "../../../components/ui/mutation-form";
import { stockEntries, type StockEntry } from "../../../lib/ledger-history";
import { businessClock, cabinet, dateText, money } from "../../../lib/practice";
import { ReverseEntry } from "../ledger-controls";
import { DayGroups, operationsText } from "../../../components/ui/day-groups";
import { receiveBatch } from "../visit-actions";

type Batch = { id: string; name: string; series: string; expiry: string; unit: string; cost: string; quantity: string; value: string; received: string };

const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

function Movement({ entry }: { entry: StockEntry }) {
  const kind = entry.reversal ? "Обратная запись" : entry.delta > 0 ? "Приход" : "Списание";
  return <li className="entry">
    <div className="entry-row">
      <Tag tone={entry.reversal ? "outline" : entry.delta > 0 ? "good" : "neutral"}>{kind}</Tag>
      <span className="entry-date">{entry.client ?? ""}</span>
      <b className="entry-sum">{money(entry.amount)}</b>
    </div>
    <p className="small">{entry.name} · <span className="nowrap">Партия {entry.series}</span> · <span className="nowrap">{entry.delta > 0 ? "+" : entry.delta < 0 ? "−" : ""}{Math.abs(entry.delta)} ({entry.unit})</span></p>
    {entry.reversible ? <ReverseEntry ledger="stock" id={entry.id} /> :
      !entry.reversal && <p className="small muted">Исправлено обратной записью.</p>}
  </li>;
}

export default async function StockPage() {
  const data = await cabinet(async sql => ({
    clock: await businessClock(sql),
    entries: await stockEntries(sql),
    products: await sql<{ name: string; unit: string }[]>`select name, unit from glow.products order by name`,
    batches: await sql<Batch[]>`
      select b.id, b.name, b.series, b.expires_on::text as expiry, b.unit, b.unit_cost_sum as cost, b.quantity, b.value_sum as value,
        (select coalesce(sum(quantity_delta), 0) from glow.stock_movements m where m.batch_id = b.id and m.quantity_delta > 0 and m.visit_id is null)::text as received
      from glow.batch_balances b order by b.name, b.quantity = 0, b.expires_on, b.series`,
  }));
  const today = data.clock.day;
  const groups = new Map<string, Batch[]>();
  for (const batch of data.batches) groups.set(batch.name, [...(groups.get(batch.name) ?? []), batch]);
  const total = data.batches.reduce((all, batch) => all + BigInt(batch.value), BigInt(0));
  const recent = data.entries.slice(0, 20), older = data.entries.slice(20);
  // Глава книги «Склад»: остаток по препаратам (по себестоимости) и сроки партий — только то, что уже лежит на складе.
  const live = data.batches.filter(batch => Number(batch.quantity) > 0);
  const byProduct = [...groups].map(([name, batches]) => ({ name, value: batches.reduce((all, batch) => all + Number(batch.value), 0),
    count: batches.reduce((all, batch) => all + Number(batch.quantity), 0), unit: batches[0].unit })).filter(item => item.count > 0).sort((a, b) => b.value - a.value);
  const bySoon = [...live].sort((a, b) => a.expiry.localeCompare(b.expiry)).slice(0, 6);
  const mlnText = (value: number) => value >= 1_000_000 ? `${(value / 1_000_000).toLocaleString("ru-RU", { maximumFractionDigits: 2 })} млн сум` : money(value);

  return <div className="page">
    <PageHeader title="Препараты" subtitle={data.batches.length ? <>Остаток на складе по себестоимости: {money(total)}</> : "Партии препаратов и их движение"} actions={<><ActionLink href="#receive" variant="primary" size="sm" icon="plus" className="only-narrow">Приход</ActionLink><ProfileButton place="head" /></>} />
    <div className="cols">
      <div className="col">
        {live.length > 0 && <Section title="Остаток и сроки" icon="bars" description="Сколько денег лежит на складе и какие партии подойдут к сроку первыми">
          <div className="stock-charts">
            <div className="stack-sm"><h3 className="small-head">По препаратам</h3>
              <ValueBars caption="Остаток по препаратам по себестоимости" rows={byProduct.map(item => ({ label: item.name, value: item.value,
                text: mlnText(item.value), note: `${item.count} · ${item.unit}` }))} /></div>
            <div className="stack-sm"><h3 className="small-head">Ближайшие сроки</h3>
              <ValueBars caption="Партии по сроку годности, ближайшие сверху" rows={bySoon.map(batch => {
                const until = days(today, batch.expiry);
                return { label: `${batch.name} · ${batch.series.replace(/-/g, "\u2011")}`, value: Math.max(until, 0), text: dateText(batch.expiry),
                  tone: until < 0 ? "bad" as const : until <= 90 ? "warn" as const : undefined,
                  note: until < 0 ? "Срок истёк — не использовать" : `${until} дн. до срока · осталось ${batch.quantity}` };
              })} /></div>
          </div>
        </Section>}
        <Section title="Партии" icon="batch" count={data.batches.filter(batch => Number(batch.quantity) > 0).length}
          description="Одна клетка — одна единица. Серым — уже израсходовано.">
          {groups.size ? [...groups].map(([name, batches]) => {
            const left = batches.reduce((all, batch) => all + Number(batch.quantity), 0);
            const active = batches.filter(batch => Number(batch.quantity) > 0);
            const empty = batches.filter(batch => Number(batch.quantity) <= 0);
            const card = (batch: Batch) => {
              const quantity = Number(batch.quantity), received = Math.max(Number(batch.received), quantity);
              const until = days(today, batch.expiry);
              const cells = Math.min(received, 24);
              const used = Math.round(((received - quantity) / Math.max(received, 1)) * cells);
              return <li key={batch.id} className="batch" data-empty={quantity <= 0 ? "" : undefined}>
                <div className="batch-head">
                  <span className="batch-letter" aria-hidden="true"><Icon name="syringe" /></span>
                  <div className="lrow-main">
                    <strong className="lrow-title">{batch.name} · <span className="nowrap">Партия {batch.series}</span></strong>
                    <span className="lrow-sub">Срок до <span className="nowrap">{dateText(batch.expiry)}</span> · <span className="nowrap">{money(batch.cost)} за единицу</span></span>
                  </div>
                  {until < 0 ? <Tag tone="bad">Срок истёк</Tag> : until <= 90 ? <Tag tone="warn">{until} дн. до срока</Tag> : null}
                </div>
                <div className="cells" aria-hidden="true">
                  {Array.from({ length: cells }, (_, index) => <i key={index} className={index < used ? "used" : undefined} />)}
                  {received > cells && <span className="more">из {received}</span>}
                </div>
                <p className="small">Остаток {batch.quantity} · {batch.unit} · {money(batch.value)}</p>
              </li>;
            };
            return <div key={name} className="stack-sm">
              <div className="spread"><h3>{name}</h3><Tag tone={left > 0 ? "accent" : "outline"}>{left > 0 ? `В наличии: ${left}` : "Нет в наличии"}</Tag></div>
              {active.length > 0 && <ul className="batches">{active.map(card)}</ul>}
              {empty.length > 0 && <Disclosure summary={`Израсходованные партии: ${empty.length}`} icon="batch" quiet>
                <ul className="batches">{empty.map(card)}</ul>
              </Disclosure>}
            </div>;
          }) : <Empty icon="vial" title="Партий пока нет.">Здесь партии препаратов: что осталось и когда срок годности. Начните с прихода: что купили, сколько, по какой цене.</Empty>}
        </Section>
        <Section title="Движения по партиям" id="stock-history" icon="reverse" count={data.entries.length}
          description="Записи не удаляются: ошибка исправляется обратной записью.">
          {data.entries.length ? <>
            <DayGroups items={recent} dayLabel={dateText} countLabel={operationsText} row={entry => <Movement key={entry.id} entry={entry} />} />
            {older.length > 0 && <Disclosure summary={`Раньше: ещё ${older.length}`} icon="clock" quiet>
              <DayGroups items={older} dayLabel={dateText} countLabel={operationsText} row={entry => <Movement key={entry.id} entry={entry} />} />
            </Disclosure>}
          </> : <Empty icon="reverse" title="Движений пока нет." />}
        </Section>
      </div>
      <Section title="Поступление препарата" icon="plus" className="col-sticky" id="receive">
        <MutationForm save={receiveBatch} submit="Записать приход" variant="primary" icon="check">
          <Input label="Препарат" name="product" list="stock-products" maxLength={160} required autoComplete="off" />
          <datalist id="stock-products">{data.products.map(product => <option key={product.name} value={product.name}>{product.unit}</option>)}</datalist>
          <Row>
            <Input label="Единица" name="unit" maxLength={40} required placeholder="шприц" />
            <Input label="Серия партии" name="series" maxLength={80} required />
          </Row>
          <Row>
            <Input label="Годен до" type="date" name="expiry" required />
            <Input label="Количество" type="number" name="quantity" min={1} max={100000} required inputMode="numeric" />
          </Row>
          <MoneyInput label="Себестоимость единицы, сум" name="cost" max={999999999} required />
        </MutationForm>
      </Section>
    </div>
  </div>;
}
