import { randomUUID } from "node:crypto";
import { Input, Section } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { businessClock, cabinet, dateText, money } from "../../lib/practice";
import { features } from "../../lib/features";
import { InvoiceFields } from "./invoice-fields";
import { buyUsd } from "./advanced-actions";

export async function Purchases() {
  const { today, entries, products } = await cabinet(async (sql) => ({
    today: (await businessClock(sql)).day,
    products: await sql<{ name: string; unit: string }[]>`select name,unit from glow.products order by name`,
    entries: await sql<
      {
        id: string;
        name: string;
        series: string;
        day: string;
        usd: string;
        rate: string;
        amount: string;
        reversed: boolean;
      }[]
    >`
      select u.id,p.name,b.series,u.purchased_on::text as day,u.usd_cents::text as usd,u.exchange_rate::text as rate,u.total_sum::text as amount,
        exists(select from glow.stock_movements where reversal_of=u.movement_id) as reversed
      from glow.usd_purchases u join glow.batches b on b.id=u.batch_id join glow.products p on p.id=b.product_id order by u.purchased_on desc,u.id`,
  }));
  return (
    <Section
      id="usd-purchases"
      title="Закупки в долларах"
      description="Сумма счёта и курс в день покупки сохраняются вместе с приходом партии.">
      <details className="profit-fold">
        <summary>Внести валютную закупку</summary>
        <MutationForm save={buyUsd} submit="Оприходовать партию" done="Закупка сохранена">
          <input type="hidden" name="key" value={randomUUID()} />
          <Input name="product" label="Название препарата" list="usd-products" maxLength={160} required />
          <datalist id="usd-products">
            {products.map((p) => (
              <option key={p.name} value={p.name}>
                {p.unit}
              </option>
            ))}
          </datalist>
          <Input name="unit" label="Единица измерения" list="usd-units" maxLength={40} required />
          <datalist id="usd-units">
            {Array.from(new Set(["шт.", "мл", "ед.", ...products.map((p) => p.unit)])).map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
          <Input name="series" label="Серия партии" maxLength={80} required />
          <Input name="quantity" label="Количество в партии" inputMode="decimal" required />
          <Input name="expiry" label="Годна до" type="date" required />
          <Input name="day" label="Дата закупки" type="date" defaultValue={today} required />
          <InvoiceFields />
        </MutationForm>
      </details>
      {entries.length > 0 && (
        <details className="profit-fold">
          <summary>История закупок · {entries.length}</summary>
          <ul className="list">
            {entries.map((r) => (
              <li key={r.id} className="lrow lrow-wrap">
                <span className="lrow-main">
                  <b>
                    {r.name} · {r.series}
                  </b>
                  <small className="lrow-sub">
                    {dateText(r.day)} · {(Number(r.usd) / 100).toLocaleString("ru-RU")} USD по{" "}
                    {Number(r.rate).toLocaleString("ru-RU", { maximumFractionDigits: 4 })}
                    {r.reversed ? " · приход отменён" : ""}
                  </small>
                </span>
                <b className="money">{r.reversed ? <s>{money(r.amount)}</s> : money(r.amount)}</b>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Section>
  );
}

export async function MarginAlerts({ clientId }: { clientId?: string | null } = {}) {
  if (clientId) return null;
  const rows = await cabinet(
    (sql) => sql<
      { service: string; product: string; before: string; after: string; previous: string; latest: string }[]
    >`
    with daily as (
      select b.product_id,m.recorded_on,sum(m.amount_delta_sum)*1000.0/sum(m.quantity_milli) as unit_price
      from glow.stock2_movements m join glow.batches b on b.id=m.batch_id
      where m.kind='receipt' and m.reversal_of is null and not exists(select from glow.stock_movements rev where rev.reversal_of=m.id)
      group by b.product_id,m.recorded_on
    ), prices as (select d.*,lag(unit_price) over w as previous_price,lag(recorded_on) over w as previous_day,
      row_number() over(partition by product_id order by recorded_on desc) as rank from daily d
      window w as (partition by product_id order by recorded_on))
    select s.name as service,p.name as product,m.previous_day::text as previous,m.recorded_on::text as latest,
      (price.current-round(m.previous_price*sp.norm_milli/1000))::text as before,
      (price.current-round(m.unit_price*sp.norm_milli/1000))::text as after
    from prices m join glow.service_passports sp on sp.product_id=m.product_id
    join glow.services s on s.id=sp.service_id join glow.products p on p.id=sp.product_id
    cross join lateral (select ${features.plannedPrices.ready ? sql`glow.service_price_on(s.id,glow.business_date())` : sql`s.price_sum`} as current) price
    where m.rank=1 and price.current is not null and round(m.unit_price*sp.norm_milli/1000)>round(m.previous_price*sp.norm_milli/1000)
    order by s.name,p.name`
  );
  if (!rows.length) return null;
  return (
    <Section id="margin-alerts" title="Маржа услуг" icon="cash" description="Препарат подорожал по последней закупке — столько остаётся с услуги после препарата по паспорту.">
      <ul className="margin-rows">
        {rows.map((r) => (
          <li key={r.service + r.product}>
            <span className="margin-rows-name"><b>{r.service}</b><small>{r.product} · закупки {dateText(r.previous)} и {dateText(r.latest)}</small></span>
            <span className="margin-rows-sum"><b>{money(r.after)}</b><small>было {money(r.before)}</small></span>
          </li>
        ))}
      </ul>
    </Section>
  );
}
