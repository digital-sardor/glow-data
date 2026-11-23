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

-- Порядок зон массива фиксирован в face-zones.ts. Эти записи не двигают склад.
begin;
create table if not exists glow.medical_face_maps (
  cabinet_id uuid not null default glow.current_cabinet(), client_id uuid not null,
  appointment_id uuid not null, product_id uuid not null,
  amounts integer[] not null check (array_ndims(amounts)=1 and array_lower(amounts,1)=1
    and cardinality(amounts)=6 and array_position(amounts,null) is null and 0<=all(amounts)),
  revision uuid not null default gen_random_uuid(),
  primary key (cabinet_id,appointment_id,product_id),
  foreign key (cabinet_id,client_id,appointment_id) references glow.appointments(cabinet_id,client_id,id),
  foreign key (cabinet_id,product_id) references glow.products(cabinet_id,id)
);
create index if not exists medical_face_history on glow.medical_face_maps(cabinet_id,client_id,product_id);
alter table glow.medical_face_maps enable row level security;
do $$ begin
  if not exists (select from pg_policies where schemaname='glow' and tablename='medical_face_maps' and policyname='cabinet_access') then
    create policy cabinet_access on glow.medical_face_maps to glow_app using (cabinet_id=glow.current_cabinet());
  end if;
end $$;
grant select, insert, update, delete on glow.medical_face_maps to glow_app;
commit;

begin;
create table if not exists glow.medical_service_angles (
  cabinet_id uuid not null default glow.current_cabinet(), service_id uuid not null,
  angles text[] not null check(cardinality(angles)<=8 and array_position(angles,null) is null),
  primary key(cabinet_id,service_id),
  foreign key(cabinet_id,service_id) references glow.services(cabinet_id,id)
);
alter table glow.medical_service_angles enable row level security;
do $$ begin
  if not exists (select from pg_policies where schemaname='glow' and tablename='medical_service_angles' and policyname='cabinet_access') then
    create policy cabinet_access on glow.medical_service_angles to glow_app using (cabinet_id=glow.current_cabinet());
  end if;
end $$;
grant select,insert,update on glow.medical_service_angles to glow_app;
commit;

begin;
create table if not exists glow.medical_passport_entries (
  cabinet_id uuid not null default glow.current_cabinet(), client_id uuid not null, visit_id uuid not null, service_id uuid not null,
  service_name text not null, aftercare text not null, repeat_from date, repeat_to date, agreed boolean not null,
  primary key (cabinet_id,visit_id,service_id),
  foreign key (cabinet_id,client_id,visit_id) references glow.visits(cabinet_id,client_id,id),
  foreign key (cabinet_id,service_id) references glow.services(cabinet_id,id),
  check ((repeat_from is null)=(repeat_to is null) and repeat_from<=repeat_to)
);
alter table glow.medical_passport_entries enable row level security;
do $$ begin
  if not exists (select from pg_policies where schemaname='glow' and tablename='medical_passport_entries' and policyname='cabinet_access') then
    create policy cabinet_access on glow.medical_passport_entries to glow_app using (cabinet_id=glow.current_cabinet());
  end if;
end $$;
grant select,insert on glow.medical_passport_entries to glow_app;
commit;
