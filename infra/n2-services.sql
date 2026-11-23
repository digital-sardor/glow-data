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
