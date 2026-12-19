import { sectionPage } from "../../../lib/section-page";
import { randomUUID } from "node:crypto";
import { loadCabinetPage } from "../../../lib/session";
import { can } from "../../../lib/features";
import { ReceiptQuantity } from "../../../features/stock2/receipt-quantity";
import { loadSlot } from "../../../features/tier/outlet";
import { ActionLink, Input, MoneyInput, PageHeader, Row } from "../../../components/ui";
import { ProfileButton } from "../../../components/ui/profile-menu";
import { MutationForm } from "../../../components/ui/mutation-form";
import { StockWorkspace } from "../../../components/stock/workspace";
import { ExpiryField } from "../../../components/stock/expiry-field";
import { stockOverview } from "../../../lib/stock";
import { businessClock, cabinet } from "../../../lib/practice";
import { receiveBatch } from "../visit-actions";

/* «Препараты» (D-038): виды, сводка, сегменты, поиск и просмотр препарата — в StockWorkspace.
   Здесь только чтение данных кабинета и форма прихода (открывается листом по кнопке «Приход», замечание O3 чата G). Движения не правятся и не удаляются. */
async function StockPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const initial = Object.fromEntries(Object.entries(params).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]));
  const data = await cabinet(async sql => stockOverview(sql, (await businessClock(sql)).day, initial.view === "moves" && await can("stockMovements", sql)));
  const receive = typeof initial.receive === "string" ? initial.receive.slice(0, 160) : "";
  const known = data.productNames.find(product => product.name === receive);

  const fractional = await can("stock2");
  const form = <MutationForm guardChanges save={receiveBatch} done="Приход записан" submit="Записать приход" variant="primary" icon="check"
      sheetActions={data.batches.length > 0} block={data.batches.length > 0}>
      {data.batches.length > 0 && <p className="muted small">Новая партия или докупка той же серии. Приход не правится — ошибку исправляет обратная запись.</p>}
      <input type="hidden" name="receiptKey" value={randomUUID()} />
      <Input label="Препарат" name="product" list="stock-products" maxLength={160} required autoComplete="off" defaultValue={receive} />
      <datalist id="stock-products">{data.productNames.map(product => <option key={product.name} value={product.name}>{product.unit}</option>)}</datalist>
      {fractional && <datalist id="stock-units">{["шт.", "мл", "ед."].map(unit => <option key={unit} value={unit} />)}</datalist>}
      <Row>
        <Input list={fractional ? "stock-units" : undefined} label="Единица" name="unit" maxLength={40} required placeholder="шприц" defaultValue={known?.unit} />
        <Input label="Серия партии" name="series" maxLength={80} required />
      </Row>
      <Row>
        <ExpiryField today={data.today} />
        {fractional ? <ReceiptQuantity /> :
          <Input label="Количество" type="number" name="quantity" min={1} max={100000} required inputMode="numeric" />}
      </Row>
      <MoneyInput label="Себестоимость единицы, сум" name="cost" max={999999999} required />
    </MutationForm>;

  return <div className="page">
    <PageHeader title="Препараты" subtitle={data.batches.length ? "Партии, сроки годности и кому введена каждая серия" : "Партии препаратов и их движение"}
      actions={<><ActionLink href="#receive" variant="primary" size="sm" icon="plus">Приход</ActionLink><ProfileButton place="head" /></>} />
    <StockWorkspace data={data} initial={initial} form={form} />
    <div className="stock-tools">{await loadSlot({ name: "stock", context: {} })}</div>
  </div>;
}

export default sectionPage("stock", loadCabinetPage(StockPage));
