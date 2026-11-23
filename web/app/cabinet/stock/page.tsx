import { ActionLink, Input, MoneyInput, PageHeader, Row, Section } from "../../../components/ui";
import { ProfileButton } from "../../../components/ui/profile-menu";
import { MutationForm } from "../../../components/ui/mutation-form";
import { StockWorkspace } from "../../../components/stock/workspace";
import { stockOverview } from "../../../lib/stock";
import { businessClock, cabinet } from "../../../lib/practice";
import { receiveBatch } from "../visit-actions";

/* «Препараты» (D-038): виды, сводка, сегменты, поиск и просмотр препарата — в StockWorkspace.
   Здесь только чтение данных кабинета и форма прихода. Движения не правятся и не удаляются. */
export default async function StockPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const initial = Object.fromEntries(Object.entries(params).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]));
  const data = await cabinet(async sql => stockOverview(sql, (await businessClock(sql)).day));
  const receive = typeof initial.receive === "string" ? initial.receive.slice(0, 160) : "";
  const known = data.productNames.find(product => product.name === receive);

  const form = <Section title="Поступление препарата" icon="plus" id="receive" description="Новая партия или докупка той же серии">
    <MutationForm save={receiveBatch} submit="Записать приход" variant="primary" icon="check">
      <Input label="Препарат" name="product" list="stock-products" maxLength={160} required autoComplete="off" defaultValue={receive} />
      <datalist id="stock-products">{data.productNames.map(product => <option key={product.name} value={product.name}>{product.unit}</option>)}</datalist>
      <Row>
        <Input label="Единица" name="unit" maxLength={40} required placeholder="шприц" defaultValue={known?.unit} />
        <Input label="Серия партии" name="series" maxLength={80} required />
      </Row>
      <Row>
        <Input label="Годен до" type="date" name="expiry" required />
        <Input label="Количество" type="number" name="quantity" min={1} max={100000} required inputMode="numeric" />
      </Row>
      <MoneyInput label="Себестоимость единицы, сум" name="cost" max={999999999} required />
    </MutationForm>
  </Section>;

  return <div className="page">
    <PageHeader title="Препараты" subtitle={data.batches.length ? "Партии, сроки годности и кому введена каждая серия" : "Партии препаратов и их движение"}
      actions={<><ActionLink href="#receive" variant="primary" size="sm" icon="plus">Приход</ActionLink><ProfileButton place="head" /></>} />
    <StockWorkspace data={data} initial={initial} aside={form} />
  </div>;
}
