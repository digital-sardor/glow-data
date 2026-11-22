import { Field, Input, Row, Section, Stack } from "../../../components/ui";
import { MutationForm } from "../../../components/ui/mutation-form";
import { cabinet, dateText, money } from "../../../lib/practice";
import { receiveBatch } from "../visit-actions";

export default async function StockPage() {
  const data = await cabinet(async sql => ({
    products: await sql<{ name: string; unit: string }[]>`select name, unit from glow.products order by name`,
    batches: await sql<{ id: string; name: string; series: string; expiry: string; unit: string; cost: string; quantity: string; value: string }[]>`
      select id, name, series, expires_on::text as expiry, unit, unit_cost_sum as cost, quantity, value_sum as value
      from glow.batch_balances order by name, expires_on, series`,
  }));
  return <Stack>
    <h1>Препараты</h1>
    <Section title="Партии">
      {data.batches.length ? <ul>{data.batches.map(batch => <li key={batch.id}>
        <strong>{batch.name} · Партия {batch.series}</strong>
        <p>Остаток {batch.quantity} · {batch.unit} · {money(batch.value)}</p>
        <p>Срок до {dateText(batch.expiry)} · {money(batch.cost)} за единицу</p>
      </li>)}</ul> : <p>Партий пока нет.</p>}
    </Section>
    <Section title="Поступление препарата">
      <MutationForm save={receiveBatch} submit="Записать приход">
        <Input label="Препарат" name="product" list="stock-products" maxLength={160} required />
        <datalist id="stock-products">{data.products.map(product => <option key={product.name} value={product.name}>{product.unit}</option>)}</datalist>
        <Row>
          <Input label="Единица" name="unit" maxLength={40} required />
          <Input label="Серия партии" name="series" maxLength={80} required />
        </Row>
        <Row>
          <Input label="Годен до" type="date" name="expiry" required />
          <Input label="Количество" type="number" name="quantity" min={1} max={100000} required />
        </Row>
        <Input label="Себестоимость единицы, сум" type="number" name="cost" min={0} max={999999999} required />
      </MutationForm>
    </Section>
  </Stack>;
}
