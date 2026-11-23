-- Карточка услуги расширяет существующий прайс. Норма — в тысячных единицы препарата.
create table if not exists glow.service_passports (
  cabinet_id uuid not null default glow.current_cabinet(),
  service_id uuid not null,
  repeat_from_days integer,
  repeat_to_days integer,
  course_count integer check (course_count between 2 and 100),
  interval_days integer check (interval_days between 1 and 3650),
  buffer_minutes integer not null default 0 check (buffer_minutes between 0 and 1440),
  control_days integer check (control_days between 1 and 3650),
  before_note text not null default '' check (length(before_note) <= 1000),
  after_note text not null default '' check (length(after_note) <= 1000),
  course_price_sum bigint check (course_price_sum between 0 and 1000000000),
  product_id uuid,
  norm_milli integer,
  primary key (cabinet_id, service_id),
  foreign key (cabinet_id, service_id) references glow.services (cabinet_id, id),
  foreign key (cabinet_id, product_id) references glow.products (cabinet_id, id),
  check ((repeat_from_days is null) = (repeat_to_days is null)),
  check (repeat_from_days between 1 and 3650 and repeat_to_days between repeat_from_days and 3650),
  check ((course_count is null) = (interval_days is null)),
  check ((product_id is null) = (norm_milli is null)),
  check (norm_milli between 1 and 100000000)
);
alter table glow.service_passports enable row level security;
do $$ begin
  if not exists (select from pg_policies where schemaname='glow' and tablename='service_passports' and policyname='cabinet_access') then
    create policy cabinet_access on glow.service_passports to glow_app using (cabinet_id = glow.current_cabinet());
  end if;
end $$;
grant select, insert, update on glow.service_passports to glow_app;
grant update (name, price_sum, minutes) on glow.services to glow_app;

-- Данные приёма фиксируются одновременно с проводками. Норма сохраняется на день визита.
create table if not exists glow.service_visit_details (
  cabinet_id uuid not null default glow.current_cabinet(), client_id uuid not null, visit_id uuid not null,
  discount_reason text not null default '' check (length(discount_reason)<=240),
  product_id uuid, norm_milli integer check (norm_milli>0),
  primary key (cabinet_id,visit_id),
  foreign key (cabinet_id,client_id,visit_id) references glow.visits(cabinet_id,client_id,id),
  foreign key (cabinet_id,product_id) references glow.products(cabinet_id,id)
);
create table if not exists glow.service_client_reminders (
  cabinet_id uuid not null default glow.current_cabinet(), client_id uuid not null,
  note text not null check (length(note)<=1000), primary key(cabinet_id,client_id),
  foreign key (cabinet_id,client_id) references glow.clients(cabinet_id,id)
);
create table if not exists glow.service_courses (
  cabinet_id uuid not null default glow.current_cabinet(), client_id uuid not null, plan_id uuid not null,
  service_id uuid not null, payment_id uuid, primary key(cabinet_id, plan_id),
  foreign key (cabinet_id,client_id,plan_id) references glow.plans(cabinet_id,client_id,id),
  foreign key (cabinet_id,service_id) references glow.services(cabinet_id,id),
  foreign key (cabinet_id,client_id,payment_id) references glow.payments(cabinet_id,client_id,id)
);
do $$ declare t text; begin
  foreach t in array array['service_visit_details','service_client_reminders','service_courses'] loop
    execute format('alter table glow.%I enable row level security',t);
    if not exists (select from pg_policies where schemaname='glow' and tablename=t and policyname='cabinet_access') then
      execute format('create policy cabinet_access on glow.%I to glow_app using (cabinet_id=glow.current_cabinet())',t);
    end if;
    execute format('grant select,insert on glow.%I to glow_app',t);
  end loop;
end $$;
grant update(note) on glow.service_client_reminders to glow_app;

create table if not exists glow.service_templates (
  cabinet_id uuid not null default glow.current_cabinet(),service_id uuid not null,
  fields jsonb not null default '[]' check (jsonb_typeof(fields)='array' and jsonb_array_length(fields)<=16),
  revision uuid not null default gen_random_uuid(),
  timers jsonb not null default '[]' check (jsonb_typeof(timers)='array' and jsonb_array_length(timers)<=12),
  primary key(cabinet_id,service_id),foreign key(cabinet_id,service_id) references glow.services(cabinet_id,id)
);
create table if not exists glow.service_protocol_results (
  cabinet_id uuid not null default glow.current_cabinet(),client_id uuid not null,visit_id uuid not null,
  answers jsonb not null check (jsonb_typeof(answers)='array'), primary key(cabinet_id,visit_id),
  foreign key(cabinet_id,client_id,visit_id) references glow.visits(cabinet_id,client_id,id)
);
create table if not exists glow.service_prices (
  cabinet_id uuid not null default glow.current_cabinet(),service_id uuid not null,effective_on date not null,
  price_sum bigint not null check (price_sum between 0 and 1000000000),
  primary key(cabinet_id,service_id,effective_on),
  foreign key(cabinet_id,service_id) references glow.services(cabinet_id,id)
);
do $$ declare t text; begin
  foreach t in array array['service_templates','service_protocol_results','service_prices'] loop
    execute format('alter table glow.%I enable row level security',t);
    if not exists (select from pg_policies where schemaname='glow' and tablename=t and policyname='cabinet_access') then
      execute format('create policy cabinet_access on glow.%I to glow_app using (cabinet_id=glow.current_cabinet())',t);
    end if;
    execute format('grant select,insert on glow.%I to glow_app',t);
  end loop;
end $$;
grant update(fields,revision,timers) on glow.service_templates to glow_app;
grant update(price_sum), delete on glow.service_prices to glow_app;
create or replace function glow.service_price_on(p_service uuid,p_day date) returns bigint
language sql stable security invoker as $$
  select coalesce((select e.price_sum from glow.service_prices e where e.service_id=s.id
    and e.effective_on<=p_day order by e.effective_on desc limit 1),s.price_sum)
  from glow.services s where s.id=p_service;
$$;
