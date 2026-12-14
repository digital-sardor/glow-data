begin;

-- Кабинет ограничен политикой таблицы. Диапазон дня нужен расписанию, фото — карточке клиента.
create index if not exists clients_by_name on glow.clients (cabinet_id,name,id) include (archived_at);
create index if not exists schedule_absences on glow.appointments (cabinet_id,client_id,scheduled_on)
  where status in ('no_show','cancelled');
create index if not exists visits_by_day on glow.visits (cabinet_id, visited_on, appointment_id) include (client_id);
create index if not exists payments_by_visit on glow.payments (cabinet_id, visit_id) where visit_id is not null;
create index if not exists stock_reversed_entries on glow.stock_movements (cabinet_id,reversal_of) where reversal_of is not null;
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
create or replace function glow.finance_snapshot(p_from date,p_to date,p_client uuid,with_names boolean)
returns table(receipts bigint,refunds bigint,cash bigint,revenue bigint,costs bigint,after_costs bigint,advance bigint,debt bigint,balances jsonb)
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
  ), names as (
    select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'balance',p.balance::text)
      order by p.balance,c.id),'[]'::jsonb) as balances from people p
    join glow.clients c on c.id=p.client_id where with_names and p.balance<>0
  ), result as (
    select coalesce(sum(receipts),0)::bigint as receipts,coalesce(sum(refunds),0)::bigint as refunds,
      coalesce(sum(revenue),0)::bigint as revenue,coalesce(sum(greatest(0,balance)),0)::bigint as advance,
      coalesce(sum(greatest(0,-balance)),0)::bigint as debt from people
  ), used as (
    select coalesce(sum(-m.amount_delta_sum),0)::bigint as costs from glow.stock_movements m
    where (m.visit_id is not null or (p_client is null and
      (m.stock_reason='loss' or (m.stock_reason='count' and (m.quantity_milli<0) <> (m.reversal_of is not null)))))
      and m.recorded_on between p_from and p_to and (p_client is null or m.client_id=p_client)
  )
  select r.receipts,r.refunds,r.receipts-r.refunds,r.revenue,u.costs,r.revenue-u.costs,r.advance,r.debt,n.balances
  from result r cross join used u cross join names n
$$;

create or replace function glow.finance_totals(p_from date,p_to date,p_client uuid default null)
returns table(receipts bigint,refunds bigint,cash bigint,revenue bigint,costs bigint,after_costs bigint,advance bigint,debt bigint)
language sql stable security invoker as $$
  select receipts,refunds,cash,revenue,costs,after_costs,advance,debt
  from glow.finance_snapshot(p_from,p_to,p_client,false)
$$;
revoke all on function glow.finance_snapshot(date,date,uuid,boolean) from public;
grant execute on function glow.finance_snapshot(date,date,uuid,boolean) to glow_app;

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
    from glow.stock_movements s where (s.visit_id is not null or (p_client is null and
      (s.stock_reason='loss' or (s.stock_reason='count' and (s.quantity_milli<0) <> (s.reversal_of is not null)))))
      and s.recorded_on between p_first and p_cut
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
    select distinct on (v.client_id) v.client_id,v.id,v.visited_on from glow.visits v
    where v.visited_on<=p_date and (p_client is null or v.client_id=p_client)
    order by v.client_id,v.visited_on desc,v.id
  ), last_visit as materialized (
    select distinct on (l.client_id) l.client_id,l.id,l.visited_on,s.id as service_id,s.name as service_name,s.price_sum
    from latest l left join (glow.charges ch join glow.services s on s.id=ch.service_id)
      on ch.visit_id=l.id and ch.reversal_of is null and ch.amount_sum>=0 and ch.recorded_on<=p_date
    order by l.client_id,ch.amount_sum desc,ch.id
  ), average_visit as (
    select client_id,round(avg(amount))::bigint as amount from (
      select v.client_id,v.id,sum(ch.amount_sum) as amount from latest l join glow.visits v on v.client_id=l.client_id
      join glow.charges ch on ch.visit_id=v.id and ch.recorded_on<=p_date
      where l.visited_on<=p_date-120 and v.visited_on<=p_date group by v.id
    ) checks group by client_id
  ), booked as (
    select distinct a.client_id from glow.appointments a
    where (p_client is null or a.client_id=p_client) and a.scheduled_on >= p_date and a.status = 'booked'
      and not exists (select from glow.visits v where v.appointment_id = a.id and v.visited_on <= p_date)
  ), accounts as (
    -- Тип обратной записи платежа противоположен исходному (glow.record_payment и glow.finance_totals).
    select x.client_id, sum(x.delta)::bigint as balance from (
      select p.client_id, case when p.kind = 'receipt' then p.amount_sum else -p.amount_sum end as delta
        from glow.payments p where p.recorded_on<=p_date and (p_client is null or p.client_id=p_client)
      union all
      select ch.client_id, -ch.amount_sum from glow.charges ch where ch.recorded_on<=p_date and (p_client is null or ch.client_id=p_client)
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

-- Одна строка каталога и карточки. Политики всех таблиц продолжают работать от имени вызывающего.
do $$ begin
  if to_regtype('glow.client_directory_row') is null then
    create type glow.client_directory_row as (
      id uuid,name text,phone text,source text,contraindications text,notes text,birthday text,tags text[],
      channel text,created text,visits integer,first text,last text,revenue text,balance text,
      "nextDay" text,"nextTime" text,"nextService" text,"lastService" text,services text[],
      "planName" text,"planDone" integer,"planTotal" integer,"agreementNote" text,"agreementFrom" text,
      "agreementTo" text,"agreementsOpen" integer,"photoBefore" uuid,"photoAfter" uuid,"photoDay" text,
      "photoAngle" text,photos integer,pinned text
    );
  end if;
  if not exists(select from pg_attribute where attname='avatarPhoto' and attrelid=(
    select typrelid from pg_type where oid='glow.client_directory_row'::regtype)) then
    alter type glow.client_directory_row add attribute "avatarPhoto" uuid;
    alter type glow.client_directory_row add attribute "avatarHash" text;
    alter type glow.client_directory_row add attribute "photoBeforeHash" text;
    alter type glow.client_directory_row add attribute "photoAfterHash" text;
  end if;
end $$;

create or replace function glow.client_record_batch(p_clients uuid[],p_active_only boolean)
returns setof glow.client_directory_row language sql stable security invoker set search_path = pg_catalog,glow as $$
with selected as materialized (
      select * from glow.clients c where (p_clients is null or c.id = any(p_clients))
        and (not p_active_only::boolean or c.archived_at is null)
    ), visit_rows as materialized (
      select v.id,v.client_id,v.visited_on,v.created_at from glow.visits v join selected c on c.id=v.client_id
    ), bills as materialized (
      select k.id,k.client_id,k.visit_id,k.service_id,k.amount_sum,k.reversal_of
      from glow.charges k join selected c on c.id=k.client_id
    ), catalog as materialized (
      select id,name from glow.services
    ), visit_stats as (
      select client_id,count(*)::int as visits,min(visited_on) as first,max(visited_on) as last
      from visit_rows group by client_id
    ), charges as (
      select k.client_id, sum(k.amount_sum) as revenue,
        array_agg(distinct s.name order by s.name) filter (where k.reversal_of is null and s.id is not null) as services
      from bills k left join catalog s on s.id=k.service_id group by k.client_id
    ), payments as (
      select p.client_id, sum(case when p.kind='receipt' then p.amount_sum else -p.amount_sum end) as cash
      from glow.payments p join selected c on c.id = p.client_id group by p.client_id
    ), next_booking as (
      select distinct on (a.client_id) a.client_id, a.scheduled_on as day, to_char(a.scheduled_at,'HH24:MI') as time, s.name as service
      from glow.appointments a join selected c on c.id = a.client_id left join glow.services s on s.id = a.service_id
      where a.scheduled_on >= glow.business_date() and a.status='booked'
        and not exists (select from glow.visits v where v.appointment_id=a.id)
      order by a.client_id, a.scheduled_on, a.scheduled_at, a.id
    ), last_service as (
      select last_bill.client_id,s.name as service from (
        select distinct on (v.client_id) v.client_id,k.service_id from visit_rows v join bills k on k.visit_id=v.id
        where k.reversal_of is null and k.service_id is not null order by v.client_id,v.visited_on desc,v.created_at desc,k.id
      ) last_bill join catalog s on s.id=last_bill.service_id
    ), active_plan as (
      select distinct on (p.client_id) p.client_id, p.name, count(*) filter (where st.status='done')::int as done,
        count(*) filter (where st.status<>'declined')::int as total
      from glow.plans p join selected c on c.id=p.client_id join glow.plan_steps st on st.plan_id=p.id
      where p.status='active' group by p.id order by p.client_id,p.name,p.id
    ), next_agreement as (
      select distinct on (a.client_id) a.client_id, a.note, a.window_from, a.window_to,
        (count(*) over (partition by a.client_id))::int as open from glow.agreements a join selected c on c.id=a.client_id
      where a.resolved_on is null order by a.client_id, a.window_from nulls last, a.created_on, a.id
    ), uploaded as materialized (
      select p.id, p.client_id, p.visit_id, p.kind, p.angle, p.created_at, p.thumb_hash, p.appointment_id
      from glow.photos p join selected c on c.id=p.client_id where p.uploaded_at is not null
    ), first_photo as (
      select distinct on (visit_id,kind) id, client_id, visit_id, kind, angle, thumb_hash from uploaded
      where visit_id is not null and kind in ('before','after') order by visit_id, kind, created_at, id
    ), pairs as (
      select distinct on (v.client_id) v.client_id, v.visited_on as day, b.id as before, a.id as after, b.angle, b.thumb_hash as before_hash, a.thumb_hash as after_hash
      from first_photo b join first_photo a on a.visit_id=b.visit_id and a.kind='after'
      join glow.visits v on v.id=b.visit_id where b.kind='before'
      order by v.client_id, v.visited_on desc, v.created_at desc, v.id
    ), latest_after as (
      select distinct on (p.client_id) p.client_id,p.id,p.thumb_hash from uploaded p
      left join glow.visits v on v.id=p.visit_id left join glow.appointments a on a.id=p.appointment_id
      where p.kind='after' order by p.client_id,
        coalesce(v.visited_on,a.scheduled_on,(p.created_at at time zone 'Asia/Tashkent')::date) desc,p.created_at desc,p.id
    ), photo_counts as (
      select client_id,count(*)::int as photos from uploaded group by client_id
    ), pinned_note as (
      select distinct on (n.client_id) n.client_id,n.body from glow.client_notes n join selected c on c.id=n.client_id
      where n.pinned order by n.client_id,n.created_at desc,n.id
    )
    select c.id, c.name, c.phone, c.source, c.contraindications, c.notes, c.birthday::text as birthday, c.tags,
      c.contact_channel as channel, c.created_on::text as created, coalesce(v.visits,0) as visits, v.first::text, v.last::text,
      coalesce(ch.revenue,0)::text as revenue, (coalesce(pm.cash,0)-coalesce(ch.revenue,0))::text as balance,
      nx.day::text as "nextDay", nx.time as "nextTime", nx.service as "nextService", ls.service as "lastService",
      coalesce(ch.services,'{}') as services, pl.name as "planName", pl.done as "planDone", pl.total as "planTotal",
      ag.note as "agreementNote", ag.window_from::text as "agreementFrom", ag.window_to::text as "agreementTo",
      coalesce(ag.open,0) as "agreementsOpen", ph.before as "photoBefore", ph.after as "photoAfter", ph.day::text as "photoDay",
      ph.angle as "photoAngle", coalesce(pc.photos,0) as photos, pn.body as pinned,
      avatar.id, avatar.thumb_hash, ph.before_hash, ph.after_hash
    from selected c left join visit_stats v on v.client_id=c.id left join charges ch on ch.client_id=c.id
    left join payments pm on pm.client_id=c.id left join next_booking nx on nx.client_id=c.id
    left join last_service ls on ls.client_id=c.id left join active_plan pl on pl.client_id=c.id
    left join next_agreement ag on ag.client_id=c.id left join pairs ph on ph.client_id=c.id
    left join latest_after avatar on avatar.client_id=c.id
    left join photo_counts pc on pc.client_id=c.id left join pinned_note pn on pn.client_id=c.id order by c.name,c.id
$$;

revoke all on function glow.client_record_batch(uuid[],boolean) from public;
grant execute on function glow.client_record_batch(uuid[],boolean) to glow_app;

create or replace function glow.client_records(p_client uuid,p_active_only boolean)
returns setof glow.client_directory_row language sql stable security invoker set search_path = pg_catalog,glow as $$
  select * from glow.client_record_batch(case when p_client is null then null else array[p_client] end,p_active_only)
$$;

-- Только для полного списка. До ANALYZE после импорта планировщик оценивал 24 000 визитов как одну
-- строку и соединял две временные выборки вложенными циклами. Настройка действует лишь внутри функции.
create or replace function glow.client_directory(p_active_only boolean)
returns setof glow.client_directory_row language sql stable security invoker
set search_path = pg_catalog,glow set enable_nestloop = off as $$
  select * from glow.client_records(null,p_active_only)
$$;

revoke all on function glow.client_records(uuid,boolean),glow.client_directory(boolean) from public;
grant execute on function glow.client_records(uuid,boolean),glow.client_directory(boolean) to glow_app;

-- Конечная выборка расписания. Ограничение стратегии действует только на эти соединения,
-- чтобы сразу после массового импорта не пересматривать все записи для каждого визита.
create or replace function glow.scheduled_rows(p_from date,p_to date)
returns table(id uuid,client_id uuid,client_name text,service_id uuid,service_name text,service_minutes integer,
  price_sum bigint,scheduled_on date,scheduled_at time,created_at timestamptz,duration_minutes integer,
  confirmed_at timestamptz,status text,visit_id uuid,day date)
language sql stable security invoker rows 128 set search_path=pg_catalog,glow set enable_nestloop=off as $$
  select a.id,a.client_id,c.name,s.id,s.name,s.minutes,s.price_sum,a.scheduled_on,a.scheduled_at,a.created_at,
    a.duration_minutes,a.confirmed_at,a.status,d.visit_id,d.day
  from glow.appointments_in_period(p_from,p_to) d join glow.appointments a on a.id=d.appointment_id
  join glow.clients c on c.cabinet_id=a.cabinet_id and c.id=a.client_id
  left join glow.services s on s.cabinet_id=a.cabinet_id and s.id=a.service_id
$$;
revoke all on function glow.scheduled_rows(date,date) from public;
grant execute on function glow.scheduled_rows(date,date) to glow_app;

commit;
