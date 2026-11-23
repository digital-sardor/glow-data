begin;
create table if not exists glow.medical_health (
  cabinet_id uuid not null default glow.current_cabinet(),
  client_id uuid not null,
  allergies text not null default '' check (length(allergies) <= 1000),
  medications text not null default '' check (length(medications) <= 1000),
  conditions text not null default '' check (length(conditions) <= 1000),
  revision uuid not null default gen_random_uuid(),
  reviewed_on date not null default glow.business_date(),
  primary key (cabinet_id, client_id),
  foreign key (cabinet_id, client_id) references glow.clients(cabinet_id, id)
);
alter table glow.medical_health enable row level security;
do $$ begin
  if not exists (select from pg_policies where schemaname='glow' and tablename='medical_health' and policyname='cabinet_access') then
    create policy cabinet_access on glow.medical_health to glow_app using (cabinet_id=glow.current_cabinet());
  end if;
end $$;
grant select, insert, update on glow.medical_health to glow_app;
commit;
