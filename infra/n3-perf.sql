begin;

-- Кабинет ограничен политикой таблицы. Диапазон дня нужен расписанию, фото — карточке клиента.
create index if not exists clients_by_name on glow.clients (cabinet_id,name,id) include (archived_at);
create index if not exists schedule_absences on glow.appointments (cabinet_id,client_id,scheduled_on)
  where status in ('no_show','cancelled');
create index if not exists visits_by_day on glow.visits (cabinet_id, visited_on, appointment_id) include (client_id);
create index if not exists payments_by_visit on glow.payments (cabinet_id, visit_id) where visit_id is not null;
create index if not exists stock_by_visit_date on glow.stock_movements (cabinet_id, visit_id, recorded_on) where visit_id is not null;
create index if not exists plans_active_client on glow.plans (cabinet_id, client_id, name, id) where status='active';
create index if not exists charges_by_client_date on glow.charges (cabinet_id, client_id, recorded_on) include (amount_sum);
create index if not exists photos_uploaded_client on glow.photos (cabinet_id, client_id, visit_id) where uploaded_at is not null;
create index if not exists notes_pinned_client on glow.client_notes (cabinet_id,client_id,created_at desc,id) where pinned;

-- Завершённая запись живёт на фактической дате визита. Раздельные диапазоны оставляют обе даты индексируемыми.
create or replace function glow.appointments_in_period(p_from date,p_to date)
returns table (appointment_id uuid, visit_id uuid, day date)
language sql stable security invoker as $$
  select a.id, null::uuid, a.scheduled_on from glow.appointments a
  where a.scheduled_on between p_from and p_to and not exists (select from glow.visits v where v.appointment_id=a.id)
  union all
  select v.appointment_id, v.id, v.visited_on from glow.visits v
  where v.visited_on between p_from and p_to and v.appointment_id is not null
$$;

-- Два журнала проходят один раз. Движения до начала периода входят в обязательства,
-- обратная запись уменьшает исходную сторону поступлений или возвратов.
create or replace function glow.finance_totals(p_from date,p_to date,p_client uuid default null)
returns table(receipts bigint,refunds bigint,cash bigint,revenue bigint,costs bigint,after_costs bigint,advance bigint,debt bigint)
language sql stable security invoker as $$
  with entries as (
    select p.client_id,
      case when p.recorded_on>=p_from then case
        when p.kind='receipt' and p.reversal_of is null then p.amount_sum
        when p.kind='refund' and p.reversal_of is not null then -p.amount_sum else 0 end else 0 end as receipt,
      case when p.recorded_on>=p_from then case
        when p.kind='refund' and p.reversal_of is null then p.amount_sum
        when p.kind='receipt' and p.reversal_of is not null then -p.amount_sum else 0 end else 0 end as refund,
      0::bigint as charge, case when p.kind='receipt' then p.amount_sum else -p.amount_sum end as net
    from glow.payments p where p.recorded_on<=p_to and (p_client is null or p.client_id=p_client)
    union all
    select c.client_id,0,0,case when c.recorded_on>=p_from then c.amount_sum else 0 end,-c.amount_sum
    from glow.charges c where c.recorded_on<=p_to and (p_client is null or c.client_id=p_client)
  ), people as (
    select client_id,sum(receipt) as receipts,sum(refund) as refunds,sum(charge) as revenue,sum(net) as balance
    from entries group by client_id
  ), result as (
    select coalesce(sum(receipts),0)::bigint as receipts,coalesce(sum(refunds),0)::bigint as refunds,
      coalesce(sum(revenue),0)::bigint as revenue,coalesce(sum(greatest(0,balance)),0)::bigint as advance,
      coalesce(sum(greatest(0,-balance)),0)::bigint as debt from people
  ), used as (
    select coalesce(sum(-m.amount_delta_sum),0)::bigint as costs from glow.stock_movements m
    where m.visit_id is not null and m.recorded_on between p_from and p_to and (p_client is null or m.client_id=p_client)
  )
  select r.receipts,r.refunds,r.receipts-r.refunds,r.revenue,u.costs,r.revenue-u.costs,r.advance,r.debt
  from result r cross join used u
$$;

-- Месячные обороты группируются один раз. Для остатков учитываются также движения до первого месяца.
create or replace function glow.finance_month_series(p_first date,p_cut date,p_client uuid)
returns table(month date,cash bigint,revenue bigint,after_costs bigint,advance bigint,debt bigint)
language sql stable security invoker as $$
  with months as (
    select d::date as month from generate_series(p_first::timestamp,p_cut::timestamp,interval '1 month') d
  ), entries as (
    select p.client_id, p.recorded_on, case p.kind when 'receipt' then p.amount_sum else -p.amount_sum end as cash, 0::bigint as revenue
    from glow.payments p where p.recorded_on<=p_cut and (p_client is null or p.client_id=p_client)
    union all
    select c.client_id,c.recorded_on,0,c.amount_sum from glow.charges c
    where c.recorded_on<=p_cut and (p_client is null or c.client_id=p_client)
  ), buckets as materialized (
    select e.client_id, greatest(p_first,date_trunc('month',e.recorded_on)::date) as month,
      sum(e.cash-e.revenue) as net, sum(e.cash) filter(where e.recorded_on>=p_first) as cash,
      sum(e.revenue) filter(where e.recorded_on>=p_first) as revenue
    from entries e group by 1,2
  ), flows as (
    select b.month,sum(b.cash) as cash,sum(b.revenue) as revenue from buckets b group by b.month
  ), changes as (
    select client_id,month,net from buckets where net<>0
  ), balances as (
    select m.month,sum(coalesce(c.net,0)) over(partition by p.client_id order by m.month) as balance
    from (select distinct client_id from changes) p cross join months m
    left join changes c on c.client_id=p.client_id and c.month=m.month
  ), obligations as (
    select b.month,sum(greatest(0,b.balance)) as advance,sum(greatest(0,-b.balance)) as debt from balances b group by b.month
  ), costs as (
    select date_trunc('month',s.recorded_on)::date as month,sum(-s.amount_delta_sum) as cost
    from glow.stock_movements s where s.visit_id is not null and s.recorded_on between p_first and p_cut
      and (p_client is null or s.client_id=p_client) group by 1
  )
  select m.month,coalesce(f.cash,0)::bigint,coalesce(f.revenue,0)::bigint,
    (coalesce(f.revenue,0)-coalesce(c.cost,0))::bigint,coalesce(o.advance,0)::bigint,coalesce(o.debt,0)::bigint
  from months m left join flows f using(month) left join costs c using(month) left join obligations o using(month)
  order by m.month
$$;

revoke all on function glow.appointments_in_period(date,date), glow.finance_month_series(date,date,uuid) from public;
grant execute on function glow.appointments_in_period(date,date), glow.finance_month_series(date,date,uuid) to glow_app;

-- Сначала последний визит, только затем его услуга. Средний чек нужен только для причины «давно без визита».
create or replace function glow.retention_due(p_date date, p_client uuid default null)
returns table (
  client_id uuid, name text, phone text, channel text, kind text, due date,
  service_name text, visit_id uuid, amount bigint, amount_label text,
  detail text, last_sent timestamptz
)
language sql stable set search_path = pg_catalog, glow as $$
  with clients as materialized (
    select c.* from glow.clients c left join glow.retention_preferences p on p.client_id = c.id
    where (p_client is null or c.id = p_client)
      and not coalesce(p.do_not_contact, false)
      and (p.snoozed_until is null or p.snoozed_until <= p_date)
  ), latest as materialized (
    select c.id as client_id,v.id,v.visited_on from clients c
    join lateral (
      select id,visited_on from glow.visits where client_id=c.id and visited_on<=p_date
      order by visited_on desc,id limit 1
    ) v on true
  ), last_visit as materialized (
    select v.*,s.id as service_id,s.name as service_name,s.price_sum from latest v
    left join lateral (
      select s.id,s.name,s.price_sum from glow.charges ch join glow.services s on s.id=ch.service_id
      where ch.visit_id=v.id and ch.reversal_of is null and ch.amount_sum>=0 and ch.recorded_on<=p_date
      order by ch.amount_sum desc,ch.id limit 1
    ) s on true
  ), average_visit as (
    select client_id,round(avg(amount))::bigint as amount from (
      select v.client_id,v.id,sum(ch.amount_sum) as amount from latest l join glow.visits v on v.client_id=l.client_id
      join glow.charges ch on ch.visit_id=v.id and ch.recorded_on<=p_date
      where l.visited_on<=p_date-120 and v.visited_on<=p_date group by v.id
    ) checks group by client_id
  ), booked as (
    select distinct a.client_id from glow.appointments a join clients c on c.id = a.client_id
    where a.scheduled_on >= p_date and a.status = 'booked'
      and not exists (select from glow.visits v where v.appointment_id = a.id and v.visited_on <= p_date)
  ), accounts as (
    -- Тип обратной записи платежа противоположен исходному (glow.record_payment и glow.finance_totals).
    select x.client_id, sum(x.delta)::bigint as balance from (
      select p.client_id, case when p.kind = 'receipt' then p.amount_sum else -p.amount_sum end as delta
        from glow.payments p join clients c on c.id = p.client_id where p.recorded_on <= p_date
      union all
      select ch.client_id, -ch.amount_sum from glow.charges ch join clients c on c.id = ch.client_id
        where ch.recorded_on <= p_date
    ) x group by x.client_id
  ), last_sent as (
    select t.client_id, max(t.sent_at) as sent_at from glow.retention_touches t
    join clients c on c.id = t.client_id
    where (t.sent_at at time zone 'Asia/Tashkent')::date <= p_date group by t.client_id
  ), birthdays as (
    select c.id, min(make_date(y.year, extract(month from c.birthday)::int, 1)
      + (extract(day from c.birthday)::int - 1)) as due
    from clients c cross join lateral generate_series(extract(year from p_date)::int, extract(year from p_date)::int + 1) y(year)
    where c.birthday is not null
      and make_date(y.year, extract(month from c.birthday)::int, 1) + (extract(day from c.birthday)::int - 1)
        between p_date and p_date + 14
    group by c.id
  ), latest_cancel as (
    select distinct on (a.client_id) a.client_id, a.scheduled_on, s.name, s.price_sum
    from glow.appointments a join clients c on c.id = a.client_id
    left join last_visit v on v.client_id = a.client_id
    left join glow.services s on s.id = a.service_id
    where a.status = 'cancelled' and a.scheduled_on between p_date - 30 and p_date + 30
      and (v.id is null or v.visited_on < a.scheduled_on)
    order by a.client_id, a.scheduled_on desc, a.scheduled_at desc, a.id
  ), reasons(client_id, rank, kind, due, service_name, visit_id, amount, amount_label, detail, link_id) as (
    select p.client_id, 1, 'course', st.window_to, s.name, null::uuid,
      coalesce(st.estimate_sum, s.price_sum), 'следующая процедура', p.name, st.id
    from glow.plans p join clients c on c.id = p.client_id
    join lateral (
      select st.* from glow.plan_steps st where st.plan_id = p.id
        and st.status in ('agreed', 'booked', 'postponed') order by st.position limit 1
    ) st on true
    join glow.services s on s.id = st.service_id
    where p.status = 'active' and st.window_to < p_date
      and exists (select from glow.plan_steps done where done.plan_id = p.id and done.status = 'done')
    union all
    select a.client_id, case when a.note ~* 'контрол' then 3 else 2 end,
      case when a.note ~* 'контрол' then 'control' else 'repeat' end,
      a.window_from, v.service_name, a.visit_id, v.price_sum, 'по прайсу', a.note, a.id
    from glow.agreements a join clients c on c.id = a.client_id
    left join last_visit v on v.client_id = a.client_id
    where (a.resolved_on is null or a.resolved_on > p_date) and a.created_on <= p_date
      and a.window_from <= p_date + 7
      and (a.visit_id is null or a.visit_id = v.id)
      and not exists (select from glow.payment_dues d where d.agreement_id = a.id)
    union all
    select v.client_id, reason.rank, reason.kind, v.visited_on + reason.days, v.service_name, v.id,
      case when reason.kind = 'repeat' then v.price_sum end,
      case when reason.kind = 'repeat' then 'по прайсу' end,
      v.service_name, v.id
    from last_visit v join glow.retention_passport_rules() p on p.service_id = v.service_id
    cross join lateral (values (2, 'repeat', p.repeat_from_days), (3, 'control', p.control_days)) reason(rank, kind, days)
    where v.visited_on + reason.days <= p_date
      and not exists (
        select from glow.agreements a where a.visit_id = v.id and a.resolved_on <= p_date
          and ((reason.kind = 'control') = (a.note ~* 'контрол'))
      )
    union all
    select a.client_id, 4, 'cancelled', a.scheduled_on, a.name, null, a.price_sum, 'по прайсу', '', null
    from latest_cancel a
    union all
    select v.client_id, 5, 'long', v.visited_on, v.service_name, v.id, a.amount, 'средний чек', '', v.id
    from last_visit v left join average_visit a on a.client_id = v.client_id
    where v.visited_on <= p_date - 120
    union all
    select b.id, 6, 'birthday', b.due, null, null, null, null, '', null
    from birthdays b
    union all
    select a.client_id, 7, 'debt', p_date, null, null, -a.balance, 'долг', '', null
    from accounts a where a.balance < 0
  ), ranked as (
    select distinct on (r.client_id, r.rank) r.*
    from reasons r left join booked b on b.client_id = r.client_id
    where b.client_id is null or r.rank >= 6
    order by r.client_id, r.rank, r.due, r.link_id
  )
  select c.id, c.name, c.phone, c.contact_channel, r.kind, r.due, r.service_name, r.visit_id,
    r.amount, r.amount_label, r.detail, t.sent_at
  from ranked r join clients c on c.id = r.client_id left join last_sent t on t.client_id = r.client_id
  order by r.rank, r.due, c.name, c.id
$$;

commit;
