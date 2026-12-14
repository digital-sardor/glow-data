import type { TransactionSql } from "postgres";
import { ValueBars } from "../../components/ui/charts";
import { ActionLink, Disclosure, Empty, Field, Input, Money, Section, Stack } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { inCabinet } from "../../lib/session";
import { dateText } from "../../lib/dates";
import { can } from "../../lib/features";
import { messageWindows, readCare, touchJournal, touchTotals } from "./care";
import { readTemplates, type ContactItem } from "./data";
import { closeCampaign, createCampaign, saveCare, saveOutcome, saveReferral } from "./growth-actions";
import { BatchContacts } from "./growth-ui";

export async function RetentionCare() {
  const data = await inCabinet(async sql => {
    const rows = await readCare(sql);
    return { rows, templates: await readTemplates(sql), windows: await messageWindows(sql, rows.map(row => row.serviceName)) };
  });
  if (!data) return null;
  return <Section title="Цепочки заботы" icon="send" count={data.rows.length} id="retention-care"
    action={<ActionLink href="/cabinet/settings#care-settings" size="sm" variant="ghost">Настроить</ActionLink>}>
    {data.rows.length ? <BatchContacts {...data} label="Цепочки заботы" /> :
      <p className="muted small">На сегодня писать некому. Касания появятся после визита по услуге с настроенным напоминанием.</p>}
  </Section>;
}

export async function CareToday({ date }: { date: string }) {
  const data = await inCabinet(sql => readCare(sql, date));
  if (!data?.length || !await can("retention")) return null;
  return <Section title="Напомнить после визита" icon="send" count={data.length}
    action={<ActionLink href="/cabinet/retention#retention-care" size="sm" variant="ghost">Открыть список</ActionLink>}>
    <p>{data[0].name} · {data[0].serviceName}</p>
  </Section>;
}

export async function CareSettings() {
  const services = await inCabinet(sql => sql<{ id: string; name: string; day_two: boolean; day_fourteen: boolean; before_repeat: boolean }[]>`
    select s.id, s.name, coalesce(c.day_two, false) as day_two, coalesce(c.day_fourteen, false) as day_fourteen,
      coalesce(c.before_repeat, false) as before_repeat
    from glow.services s left join glow.retention_care_settings c on c.service_id = s.id order by s.name`);
  if (!services) return null;
  return <Section title="Цепочка заботы по услугам" id="care-settings" icon="send"
    description="День 2 — самочувствие, день 14 — результат, перед повтором — по сроку из паспорта услуги.">
    {services.length ? <Stack>{services.map(service => <Disclosure key={service.id} summary={service.name} quiet>
      <MutationForm save={saveCare} submit="Сохранить цепочку" done="Цепочка сохранена">
        <input type="hidden" name="serviceId" value={service.id} />
        <label className="switch-row"><span>Спросить о самочувствии</span><input type="checkbox" name="dayTwo" defaultChecked={service.day_two} /></label>
        <label className="switch-row"><span>Уточнить результат</span><input type="checkbox" name="dayFourteen" defaultChecked={service.day_fourteen} /></label>
        <label className="switch-row"><span>Предложить повтор</span><input type="checkbox" name="beforeRepeat" defaultChecked={service.before_repeat} /></label>
      </MutationForm>
    </Disclosure>)}</Stack> : <Empty icon="send" title="Сначала добавьте услугу" />}
  </Section>;
}

export async function RetentionResults() {
  const totals = await inCabinet(touchTotals);
  if (!totals?.sent) return null;
  return <Section title="Напоминания" icon="send" className="touch-summary"
    action={<span className="small muted">За всё время</span>}>
    <dl>
      <div><dt>Отправлено</dt><dd>{totals.sent}</dd></div>
      <div><dt>Ответы</dt><dd>{totals.answered}</dd></div>
      <div><dt>Записи</dt><dd>{totals.booked}</dd></div>
      <div><dt>Визиты</dt><dd>{totals.attended}</dd></div>
      <div><dt>Выручка по этим визитам</dt><dd><Money value={totals.revenue} /></dd></div>
    </dl>
  </Section>;
}

export function OutcomeForm({ item }: { item: Awaited<ReturnType<typeof touchJournal>>[number] }) {
  const validAppointment = item.appointments.some(appointment => appointment.id === item.appointmentId);
  return <Disclosure summary={item.visitId ? "Пришла" : validAppointment ? "Записалась" : item.answered ? "Ответила" : "Отметить результат"} quiet>
    <MutationForm save={saveOutcome} submit="Сохранить результат" done="Результат сохранён">
      <input type="hidden" name="touchId" value={item.id} />
      <label className="switch-row"><span>Ответила</span><input type="checkbox" name="answered" defaultChecked={item.answered} /></label>
      <Field label="Запись после сообщения">
        <select name="appointmentId" defaultValue={validAppointment ? item.appointmentId ?? "" : ""}>
          <option value="">Без записи</option>
          {item.appointments.map(appointment => <option key={appointment.id} value={appointment.id}>
            {dateText(appointment.date)} · {appointment.time}{appointment.service && " · " + appointment.service}
          </option>)}
        </select>
      </Field>
    </MutationForm>
  </Disclosure>;
}

async function readCampaigns(sql: TransactionSql) {
  const campaigns = await sql<{ id: string; name: string; service: string; months: number; closedOn: string | null;
    members: number; sent: number; booked: number; attended: number; revenue: string }[]>`
    with results as (
      select campaign_id, count(*)::int as sent, count(appointment_id)::int as booked, count(visit_id)::int as attended,
        sum(revenue)::text as revenue from glow.retention_touch_results(glow.business_date())
      where campaign_id is not null group by campaign_id
    )
    select c.id, c.name, s.name as service, c.months, c.closed_on::text as "closedOn",
      (select count(*)::int from glow.retention_campaign_members m where m.campaign_id = c.id) as members,
      coalesce(r.sent, 0) as sent, coalesce(r.booked, 0) as booked,
      coalesce(r.attended, 0) as attended, coalesce(r.revenue, '0') as revenue
    from glow.retention_campaigns c join glow.services s on s.id = c.service_id
    left join results r on r.campaign_id = c.id order by c.closed_on nulls first, c.created_on desc, c.id`;
  const members = await sql<{ campaignId: string; clientId: string; name: string; phone: string; channel: string; serviceName: string; due: string }[]>`
    select c.id as "campaignId", cl.id as "clientId", cl.name, cl.phone, cl.contact_channel as channel,
      s.name as "serviceName", m.last_visit_on::text as due
    from glow.retention_campaign_members m
    join glow.retention_campaigns c on c.id = m.campaign_id
    join glow.clients cl on cl.id = m.client_id join glow.services s on s.id = c.service_id
    left join glow.retention_preferences p on p.client_id = m.client_id
    where c.closed_on is null and not coalesce(p.do_not_contact, false)
      and (p.snoozed_until is null or p.snoozed_until <= glow.business_date())
      and not exists (select from glow.retention_touches t where t.campaign_id = c.id and t.client_id = m.client_id)
      and not exists (select from glow.appointments a where a.client_id = m.client_id
        and a.status = 'booked' and a.scheduled_on >= glow.business_date())
      and not exists (select from glow.visits v where v.client_id = m.client_id and v.visited_on > m.last_visit_on
        and v.visited_on <= glow.business_date())
    order by m.last_visit_on, cl.name, cl.id`;
  const byCampaign = new Map<string, ContactItem[]>();
  for (const { campaignId, ...member } of members) {
    const group = byCampaign.get(campaignId) ?? [];
    group.push({ ...member, kind: "campaign", visitId: null, amount: null, amountLabel: null, detail: "", lastSent: null });
    byCampaign.set(campaignId, group);
  }
  return campaigns.map(row => ({ ...row, pending: byCampaign.get(row.id) ?? [] }));
}

export async function Campaigns() {
  const data = await inCabinet(async sql => {
    const campaigns = await readCampaigns(sql);
    const services = await sql<{ id: string; name: string }[]>`select id, name from glow.services order by name`;
    const windows = await messageWindows(sql, campaigns.map(row => row.service));
    return { campaigns, services, templates: await readTemplates(sql), windows };
  });
  if (!data) return null;
  return <Section title="Кампании" icon="send" id="retention-campaigns"
    description="Соберите список для личных сообщений по одной услуге.">
    <Stack>
      {data.services.length > 0 ? <Disclosure summary="Создать кампанию" quiet>
        <MutationForm save={createCampaign} submit="Собрать список" done="Список собран">
          <Input label="Название кампании" name="name" maxLength={120} required />
          <Field label="Услуга"><select name="serviceId" required defaultValue="">
            <option value="" disabled>Выберите услугу</option>
            {data.services.map(service => <option key={service.id} value={service.id}>{service.name}</option>)}
          </select></Field>
          <Input label="Сколько месяцев без визита" name="months" type="number" min={1} max={24} step={1} defaultValue={2} required />
        </MutationForm>
      </Disclosure> : <p>Сначала добавьте услугу в прайс.</p>}
      {data.campaigns.map(campaign => <Disclosure key={campaign.id} summary={campaign.name} quiet>
        <Stack>
          <p>{campaign.service} · месяцев без визита: {campaign.months} · список: {campaign.members}</p>
          <p>Написали {campaign.sent} · Записались {campaign.booked} · Пришли {campaign.attended}</p>
          <p>Выручка связанных визитов <Money value={campaign.revenue} /></p>
          {campaign.closedOn ? <p>Завершена {dateText(campaign.closedOn)}</p> : <>
            {campaign.pending.length ? <BatchContacts rows={campaign.pending} templates={data.templates}
              windows={data.windows} label={campaign.name} campaignId={campaign.id} />
              : <p>Нет клиенток, которым можно написать по этой кампании.</p>}
            <MutationForm save={closeCampaign} submit="Завершить кампанию" done="Кампания завершена">
              <input type="hidden" name="campaignId" value={campaign.id} />
            </MutationForm>
          </>}
        </Stack>
      </Disclosure>)}
    </Stack>
  </Section>;
}

export async function ReferralClient({ clientId }: { clientId: string }) {
  const data = await inCabinet(async sql => {
    const [client] = await sql<{ source: string; referrerId: string | null }[]>`
      select c.source, r.referrer_id as "referrerId" from glow.clients c left join glow.retention_referrals r on r.client_id = c.id where c.id = ${clientId}`;
    if (!client) return null;
    const clients = await sql<{ id: string; name: string }[]>`
      select id, name from glow.clients where id <> ${clientId} order by name, id`;
    const referrals = await sql<{ id: string; name: string; depth: number; revenue: string }[]>`
      select c.id, c.name, r.depth,
        coalesce((select sum(ch.amount_sum) from glow.charges ch where ch.client_id = c.id and ch.recorded_on <= glow.business_date()), 0)::text as revenue
      from glow.retention_referred(${clientId}) r join glow.clients c on c.id = r.client_id
      order by r.depth, c.name, c.id`;
    return { client, clients, referrals };
  });
  if (!data) return null;
  return <Disclosure id="client-referrals" summary="Рекомендации" icon="clients" quiet>
    <Stack>
      <MutationForm save={saveReferral} submit="Сохранить рекомендацию" done="Рекомендация сохранена">
        <input type="hidden" name="clientId" value={clientId} />
        <Field label="Кто порекомендовал"><select name="referrerId" defaultValue={data.client.referrerId ?? ""}>
          <option value="">Без рекомендации</option>
          {data.clients.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}
        </select></Field>
      </MutationForm>
      {data.referrals.length > 0 && <Disclosure summary={`В цепочке: ${data.referrals.length}`} quiet>
        <p>Выручка по цепочке <Money value={data.referrals.reduce((sum, row) => sum + Number(row.revenue), 0)} /></p>
        <ul className="list">{data.referrals.map(row => <li key={row.id} className="lrow">
          <ActionLink href={`/cabinet/clients/${row.id}`} size="sm" variant="ghost">{row.name}</ActionLink>
          <span>{row.depth === 1 ? "Напрямую" : `Уровень ${row.depth}`}</span>
          <Money value={row.revenue} />
        </li>)}</ul>
      </Disclosure>}
    </Stack>
  </Disclosure>;
}

export async function RetentionSources() {
  const data = await inCabinet(async sql => ({
    sources: await sql<{ source: string; count: number }[]>`
      select coalesce(nullif(btrim(source), ''), 'Не указан') as source, count(*)::int as count
      from glow.clients group by 1 order by 2 desc, 1`,
    gold: await sql<{ clientId: string; name: string; revenue: string; total: string }[]>`
      select client_id as "clientId", name, revenue::text, total_revenue::text as total from glow.retention_gold(glow.business_date())`,
  }));
  if (!data) return null;
  const revenue = data.gold.reduce((sum, row) => sum + Number(row.revenue), 0);
  const total = Number(data.gold[0]?.total ?? 0);
  return <div className="queue-groups">
    <Section title="Откуда приходят клиентки" icon="clients" id="retention-sources">
      {data.sources.length ? <ValueBars caption="Клиентки по источникам"
        rows={data.sources.map(row => ({ label: row.source, value: row.count, text: String(row.count) }))} />
        : <p className="muted small">Источники появятся после добавления клиентов.</p>}
    </Section>
    <Section title="Золотые клиентки" icon="sparkle" count={data.gold.length} id="retention-gold"
      description={total ? `Лучшие 20 % клиенток за 12 месяцев: ${Math.round(100 * revenue / total)} % выручки` : "Лучшие 20 % клиенток с положительной выручкой за 12 месяцев."}>
      {total ? <ul className="list">{data.gold.map(row => <li key={row.clientId}>
          <a className="lrow" href={`/cabinet/clients/${row.clientId}`}>
            <span className="lrow-main"><span className="lrow-title">{row.name}</span></span>
            <span className="lrow-end"><Money value={row.revenue} /></span>
          </a>
        </li>)}</ul>
        : <p className="muted small">Список появится после оплачиваемых визитов.</p>}
    </Section>
  </div>;
}
