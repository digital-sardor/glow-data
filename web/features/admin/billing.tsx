import { ActionLink, Disclosure, Empty, Input, PageHeader, Section } from "../../components/ui";
import { KpiStrip } from "../../components/ui/insight";
import { readDashboard } from "./data";
import { RenewalFields } from "./renewal-fields";
import { endsWithin } from "./owner-metrics";
import { ServiceMoney } from "./service-money";
import { AdminForm } from "./form";
import { DateField, Frame, Hidden, ListRow, Pick, Views } from "./parts";
import {
  cabinetUrl,
  today,
  addDays,
  day,
  tiers,
  methods,
  money,
  expiry,
  cabinetLabels,
  type Cabinet,
  type Billing,
  type Overview,
  type Payment,
} from "./model";

export async function BillingScreen({ params }: { params: Record<string, string | undefined> }) {
  const {payments:b,overview:ov,cabinets:cabs} = await readDashboard("payments","overview","cabinets");
  const renewCabinet = cabs.find(c => c.cabinet_id === params.cabinet);
  const date = today(),
    m = ov.metrics;
  const labels = cabinetLabels(cabs);
  const choices = Object.fromEntries(cabs.map(c => [c.cabinet_id, labels.withEmail(c)]));
  const names = Object.fromEntries(cabs.map(c => [c.cabinet_id, labels.label(c)]));
  const renew = b.subscriptions.filter(c => endsWithin(c,date));
  const overdue = b.subscriptions.filter((c) => c.status === "overdue");
  const reversed = new Set(b.payments.map((p) => p.reversal_of).filter(Boolean));
  const pageSize = 10,
    pages = Math.max(1, Math.ceil(b.payments.length / pageSize)),
    page = Math.min(pages, Math.max(1, Number.parseInt(params.page || "1", 10) || 1));
  const entryIndex = params.entry ? b.payments.findIndex(p => p.id === params.entry) : -1;
  const ledgerPage = entryIndex >= 0 ? Math.floor(entryIndex / pageSize) + 1 : page;
  const waiting = [...overdue, ...renew].sort(
    (a, b) =>
      Number(b.status === "overdue") - Number(a.status === "overdue") ||
      (expiry(a) || "").localeCompare(expiry(b) || ""),
  );
  // Дней просрочки: владельцу понятнее «4 дн.», чем дата (круг Q2-2).
  const late = (from: string) => Math.max(1, Math.round((Date.parse(date) - Date.parse(from)) / 864e5));
  function waitingRow(c: Billing["subscriptions"][number]) {
    return (
      <ListRow
        key={c.cabinet_id}
        href={
          "/admin/billing?cabinet=" + c.cabinet_id + "&renew=1#payment"
        }
        title={names[c.cabinet_id] || c.email}
        sub={c.status === "overdue" && expiry(c)
          ? "Просрочено " + late(expiry(c)!) + " дн. · с " + day(addDays(expiry(c)!, 1))
          : "Продлить до " + day(expiry(c))}
        // Вся строка — ссылка на «Оплачено и продлить»; видимая метка-кнопка говорит, что нажатие сделает (круг Q2-1).
        end={<span className="row row-center nb">{money(c.price_sum)}<span className="btn btn-sm" aria-hidden="true">Отметить оплату</span></span>}
      />
    );
  }
  function entry(p: Payment) {
    return (
      <li key={p.id} className="ledger-row" data-selected={p.id === params.entry ? "" : undefined}>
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
          <Disclosure quiet summary="Исправить">
            <p>Обратная запись исправит сумму. Срок доступа не изменится.</p>
            <ActionLink href={cabinetUrl(p.cabinet_id)+"?edit=subscription#subscription"} size="sm" variant="quiet">
              Проверить и изменить срок
            </ActionLink>
            <AdminForm
              op="reverse_payment"
              label="Внести обратную запись"
              create
              confirmation={"Внести обратную запись на " + money(p.amount_sum) + " для " + names[p.cabinet_id] + "? Срок доступа останется прежним."}
            >
              <Hidden name="reversal_of" value={p.id} />
              <DateField label="Дата исправления" name="paid_on" value={date} min={p.paid_on} max={date} required />
            </AdminForm>
          </Disclosure>
        )}
      </li>
    );
  }
  const view = params.view === "money" ? "money" : "payments";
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
      >
        {/* Одна задача на вкладке: «Оплаты» — кто должен и что пришло; «Деньги и тарифы» — прибыль, расходы, цены. */}
        <Views label="Разделы оплат" current={view} links={[
          { key: "payments", name: "Оплаты", href: "/admin/billing" },
          { key: "money", name: "Деньги и тарифы", href: "/admin/billing?view=money" },
        ]} />
      </PageHeader>
      {view === "payments" ? <>
      <KpiStrip
        label="Деньги сервиса"
        items={[
          { label: "Регулярный доход", value: money(m.mrr_sum), note: "в месяц" },
          { label: "Получено за месяц", value: money(m.income_sum) },
          { label: "Просрочено", value: money(m.overdue_period_sum), href: "/admin/cabinets?set=overdue", note: "один период · кабинетов " + m.overdue },
          { label: "Продлить за 7 дней", value: renew.length, href: "/admin/cabinets?set=renewal", note: "Включая сегодня и пробные" },
        ]}
      />
      {m.unpriced > 0 && (
        <p className="small muted">Без цены в расчёте регулярного дохода и просрочки · {m.unpriced}</p>
      )}
      {params.cabinet && !renewCabinet ? <Section title="Кабинет недоступен" id="payment" icon="warn">
        <p>Обновите список и выберите кабинет заново. Оплата не внесена.</p>
        <ActionLink href="/admin/cabinets">К кабинетам</ActionLink>
      </Section> : (params.new || params.cabinet) && (
        <Section title="Новая оплата" id="payment" icon="cash">
          <AdminForm
            key={`${params.cabinet ?? "new"}-${params.renew ?? ""}`}
            op={params.renew && renewCabinet ? "payment_renew" : "payment"}
            label={params.renew && renewCabinet ? "Оплачено и продлить" : "Записать оплату"}
            confirmation="Записать оплату? Исправление возможно обратной записью."
            create
          >
            <div className="adm-cols adm-cols-even">
              {params.renew && renewCabinet ? <>
                <Hidden name="cabinet_id" value={renewCabinet.cabinet_id} />
                <Hidden name="revision" value={renewCabinet.revision ?? "none"} />
                <p>Кабинет · <b data-payment-cabinet="" style={{ overflowWrap: "anywhere" }}>{choices[renewCabinet.cabinet_id]}</b></p>
                <RenewalFields tier={renewCabinet.assigned_tier} paidUntil={renewCabinet.paid_until} amount={renewCabinet.price_sum} date={date} tariffs={b.tariffs} promotions={b.promotions} />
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
        <div className="stack">
        {/* Состав числа виден сразу: «Ждут оплаты» = просрочили + продлить на неделе (A-091, P2: 31 / 37 / 38). */}
        <Section title="Ждут оплаты" icon="debt" count={overdue.length + renew.length}
          description={overdue.length + renew.length ? `Просрочили ${overdue.length} · продлить за 7 дней ${renew.length}` : undefined}>
          {overdue.length + renew.length === 0 && <Empty title="Ближайших продлений и долгов нет" />}
          <ul className="list">{waiting.slice(0, 7).map(waitingRow)}</ul>
          {waiting.length > 7 && (
            <Disclosure quiet summary={"Ещё кабинетов · " + (waiting.length - 7)}>
              <ul className="list">{waiting.slice(7).map(waitingRow)}</ul>
            </Disclosure>
          )}
        </Section>
        </div>
        <div className="stack">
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
        </div>
      </div>
      </> : <>
      <ServiceMoney billing={b} overview={ov} />
      <div className="adm-cols adm-cols-even">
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
      </div>
      </>}
    </Frame>
  );
}
