import { ActionLink, Disclosure, Empty, Input, PageHeader, Section } from "../../components/ui";
import { KpiStrip } from "../../components/ui/insight";
import { readAdmin } from "./data";
import { RenewalFields } from "./renewal-fields";
import { ServiceMoney } from "./service-money";
import { AdminForm } from "./form";
import { DateField, Frame, Hidden, ListRow, Pick } from "./parts";
import { IncomeChart } from "./overview";
import {
  today,
  addDays,
  day,
  tiers,
  methods,
  money,
  expiry,
  ownerLabel,
  type Cabinet,
  type Billing,
  type Overview,
  type Payment,
} from "./model";

export async function BillingScreen({ params }: { params: Record<string, string | undefined> }) {
  const [b, ov, cabs] = await Promise.all([
    readAdmin<Billing>("payments"),
    readAdmin<Overview>("overview"),
    readAdmin<Cabinet[]>("cabinets"),
  ]);
  const renewCabinet = cabs.find(c => c.cabinet_id === params.cabinet);
  const date = today(),
    m = ov.metrics,
    week = addDays(date, 7);
  const names = Object.fromEntries(cabs.map((c) => [c.cabinet_id, ownerLabel(c)]));
  const choices = Object.fromEntries(
    cabs.map((c) => [c.cabinet_id, [ownerLabel(c), c.email].filter((s, i, a) => a.indexOf(s) === i).join(" · ")]),
  );
  const renew = b.subscriptions.filter(
    (c) => ["active", "trial"].includes(c.status) && expiry(c) && expiry(c)! >= date && expiry(c)! <= week,
  );
  const overdue = b.subscriptions.filter((c) => c.status === "overdue");
  const reversed = new Set(b.payments.map((p) => p.reversal_of).filter(Boolean));
  const pageSize = 20,
    pages = Math.max(1, Math.ceil(b.payments.length / pageSize)),
    page = Math.min(pages, Math.max(1, Number.parseInt(params.page || "1", 10) || 1));
  const entryIndex = params.entry ? b.payments.findIndex(p => p.id === params.entry) : -1;
  const ledgerPage = entryIndex >= 0 ? Math.floor(entryIndex / pageSize) + 1 : page;
  const waiting = [...overdue, ...renew].sort(
    (a, b) =>
      Number(b.status === "overdue") - Number(a.status === "overdue") ||
      (expiry(a) || "").localeCompare(expiry(b) || ""),
  );
  function waitingRow(c: Billing["subscriptions"][number]) {
    return (
      <ListRow
        key={c.cabinet_id}
        href={
          "/admin/billing?cabinet=" + c.cabinet_id + "&renew=1#payment"
        }
        title={names[c.cabinet_id] || c.email}
        sub={"Оплачено и продлить · " + day(expiry(c))}
        end={money(c.price_sum)}
      />
    );
  }
  function entry(p: Payment) {
    return (
      <li key={p.id} className="stack-sm" data-selected={p.id === params.entry ? "" : undefined}>
        <div className="lrow">
          <span className="lrow-main">
            <b className="lrow-title">{money(p.amount_sum)}</b>
            <span className="lrow-sub">
              {names[p.cabinet_id]} · {day(p.paid_on)} · {methods[p.method]}
              {p.promo_code && " · Код " + p.promo_code.toUpperCase()}
              {!!p.discount_pct && " · Скидка " + p.discount_pct + "%"}
              {p.reversal_of ? " · Обратная запись" : reversed.has(p.id) ? " · Исправлена" : ""}
            </span>
          </span>
        </div>
        {!p.reversal_of && !reversed.has(p.id) && (
          <Disclosure quiet summary="Исправить оплату">
            <AdminForm
              op="reverse_payment"
              label="Внести обратную запись"
              create
              confirmation={"Внести обратную запись на " + money(p.amount_sum) + " для " + names[p.cabinet_id] + "?"}
            >
              <Hidden name="reversal_of" value={p.id} />
              <DateField label="Дата исправления" name="paid_on" value={date} min={p.paid_on} max={date} required />
            </AdminForm>
          </Disclosure>
        )}
      </li>
    );
  }
  return (
    <Frame section="billing">
      <PageHeader
        title="Оплаты и тарифы"
        subtitle="Ручной учёт оплат подписки"
        actions={
          <ActionLink href="/admin/billing?new=1#payment" variant="primary" icon="plus">
            Внести оплату
          </ActionLink>
        }
      />
      <KpiStrip
        label="Деньги сервиса"
        items={[
          { label: "Регулярный доход", value: money(m.mrr_sum), note: "в месяц" },
          { label: "Получено за месяц", value: money(m.income_sum) },
          { label: "Просрочено", value: money(m.overdue_period_sum), note: "один период · кабинетов " + m.overdue },
          { label: "Продлить за 7 дней", value: renew.length },
        ]}
      />
      {m.unpriced > 0 && (
        <p className="small muted">Без цены в расчёте регулярного дохода и просрочки · {m.unpriced}</p>
      )}
      {(params.new || params.cabinet) && (
        <Section title="Новая оплата" id="payment" icon="cash">
          <AdminForm
            op={params.renew && renewCabinet ? "payment_renew" : "payment"}
            label={params.renew && renewCabinet ? "Оплачено и продлить" : "Записать оплату"}
            confirmation="Записать оплату? Исправление возможно обратной записью."
            create
          >
            <div className="adm-cols adm-cols-even">
              {params.renew && renewCabinet ? <>
                <Hidden name="cabinet_id" value={renewCabinet.cabinet_id} />
                <p>Кабинет · <b>{ownerLabel(renewCabinet)}</b></p>
                <RenewalFields tier={renewCabinet.assigned_tier} amount={renewCabinet.price_sum} date={date} tariffs={b.tariffs} />
              </> : <>
                <Pick label="Кабинет" name="cabinet_id" values={{ "": "Выберите кабинет", ...choices }}
                  value={params.cabinet} required />
                <Input label="Сумма, сум" name="amount_sum" inputMode="numeric" pattern="[0-9]+" required />
              </>}
              <Pick label="Способ оплаты" name="method" values={methods} value="transfer" />
              <DateField label="Дата оплаты" name="paid_on" value={date} max={date} required />
            </div>
          </AdminForm>
        </Section>
      )}
      <div className="adm-cols">
        <Section title="Ждут оплаты" icon="debt" count={overdue.length + renew.length}>
          {overdue.length + renew.length === 0 && <Empty title="Ближайших продлений и долгов нет" />}
          <ul className="list">{waiting.slice(0, 7).map(waitingRow)}</ul>
          {waiting.length > 7 && (
            <Disclosure quiet summary={"Ещё кабинетов · " + (waiting.length - 7)}>
              <ul className="list">{waiting.slice(7).map(waitingRow)}</ul>
            </Disclosure>
          )}
        </Section>
        <div className="admin-stack">
          <Section title="Тарифы" id="tariffs" icon="tag">
            {b.tariffs.map((t) => (
              <Disclosure key={t.tier} summary={tiers[t.tier] + " · " + money(t.price_sum)}>
                <AdminForm
                  op="tariff"
                  label={"Сохранить тариф " + tiers[t.tier]}
                  confirmation="Изменить условия тарифа для кабинетов без индивидуальной цены?"
                >
                  <Hidden name="tier" value={t.tier} />
                  <Input
                    label="Цена за период, сум"
                    name="price_sum"
                    inputMode="numeric"
                    pattern="[0-9]+"
                    defaultValue={t.price_sum ?? ""}
                  />
                  <Input
                    label="Период, месяцев"
                    name="period_months"
                    type="number"
                    min={1}
                    max={24}
                    defaultValue={t.period_months}
                    required
                  />
                  <Input label="Цена за год, сум" name="annual_price_sum" inputMode="numeric"
                    pattern="[0-9]+" defaultValue={t.annual_price_sum ?? ""} />
                  <Input
                    label="Пробный срок, дней"
                    name="trial_days"
                    type="number"
                    min={0}
                    max={180}
                    defaultValue={t.trial_days}
                    required
                  />
                </AdminForm>
              </Disclosure>
            ))}
          </Section>
          <Section title="Доход по месяцам" icon="line">
            <IncomeChart months={b.monthly} />
            <Disclosure quiet summary="Суммы по месяцам">
              <ul className="list">
                {b.monthly
                  .slice()
                  .reverse()
                  .map((row) => (
                    <ListRow key={row.month} title={day(row.month).slice(3)} end={money(row.income_sum)} />
                  ))}
              </ul>
            </Disclosure>
          </Section>
        </div>
      </div>
      <ServiceMoney billing={b} overview={ov} />
      <Section id="ledger" title="Последние оплаты" icon="cash" count={b.payments.length}>
        {b.payments.length ? (
          <ul className="list">{b.payments.slice((ledgerPage - 1) * pageSize, ledgerPage * pageSize).map(entry)}</ul>
        ) : (
          <Empty title="Пока нет оплат" />
        )}
        {pages > 1 && (
          <div className="row">
            {ledgerPage > 1 && <ActionLink href={"/admin/billing?page=" + (ledgerPage - 1) + "#ledger"}>Новее</ActionLink>}
            <span className="small">
              Страница {ledgerPage} из {pages}
            </span>
            {ledgerPage < pages && <ActionLink href={"/admin/billing?page=" + (ledgerPage + 1) + "#ledger"}>Раньше</ActionLink>}
          </div>
        )}
      </Section>
    </Frame>
  );
}
