-- Напоминание относится к конкретному времени записи. После переноса оно понадобится снова.
create table if not exists glow.dayplan_reminders (
  cabinet_id uuid not null default glow.current_cabinet(),
  client_id uuid not null,
  appointment_id uuid not null,
  scheduled_on date not null,
  scheduled_at time(0) not null,
  primary key (cabinet_id, appointment_id, scheduled_on, scheduled_at),
  foreign key (cabinet_id, client_id, appointment_id) references glow.appointments(cabinet_id, client_id, id)
);
alter table glow.dayplan_reminders enable row level security;
do $$ begin
  if not exists (select from pg_policies where schemaname='glow' and tablename='dayplan_reminders' and policyname='cabinet_access') then
    create policy cabinet_access on glow.dayplan_reminders to glow_app using (cabinet_id=glow.current_cabinet());
  end if;
end $$;
grant select, insert on glow.dayplan_reminders to glow_app;
