import { Disclosure, Empty, Icon, Input, MoneyInput, PageHeader, Row, Section, Tag } from "../../../components/ui";
import { ProfileButton } from "../../../components/ui/profile-menu";
import { MutationForm } from "../../../components/ui/mutation-form";
import { stockEntries, type StockEntry } from "../../../lib/ledger-history";
import { businessClock, cabinet, dateText, money } from "../../../lib/practice";
import { ReverseEntry } from "../ledger-controls";
import { receiveBatch } from "../visit-actions";

type Batch = { id: string; name: string; series: string; expiry: string; unit: string; cost: string; quantity: string; value: string; received: string };

const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

function Movement({ entry }: { entry: StockEntry }) {
  const kind = entry.reversal ? "Обратная запись" : entry.delta > 0 ? "Приход" : "Списание";
  return <li className="entry">
    <div className="entry-row">
      <Tag tone={entry.reversal ? "outline" : entry.delta > 0 ? "good" : "neutral"}>{kind}</Tag>
      <span className="entry-date">{dateText(entry.day)}{entry.client && ` · ${entry.client}`}</span>
      <b className="entry-sum">{money(entry.amount)}</b>
    </div>
    <p className="small">{entry.name} · Партия {entry.series} · {entry.delta > 0 ? "+" : entry.delta < 0 ? "−" : ""}{Math.abs(entry.delta)} ({entry.unit})</p>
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

  return <div className="page">
    <PageHeader title="Препараты" subtitle={data.batches.length ? <>Остаток на складе по себестоимости: {money(total)}</> : "Партии препаратов и их движение"} actions={<ProfileButton place="head" />} />
    <div className="cols">
      <div className="col">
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
                    <strong className="lrow-title">{batch.name} · Партия {batch.series}</strong>
                    <span className="lrow-sub">Срок до {dateText(batch.expiry)} · {money(batch.cost)} за единицу</span>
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
            <ul className="list">{recent.map(entry => <Movement key={entry.id} entry={entry} />)}</ul>
            {older.length > 0 && <Disclosure summary={`Раньше: ещё ${older.length}`} icon="clock" quiet>
              <ul className="list">{older.map(entry => <Movement key={entry.id} entry={entry} />)}</ul>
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
