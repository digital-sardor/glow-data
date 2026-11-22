begin;
create table if not exists public.demo_status (
  id smallint primary key check (id = 1),
  message text not null
);
alter table public.demo_status enable row level security;
revoke all privileges on public.demo_status from public, anon;
grant select on public.demo_status to anon;
drop policy if exists demo_read on public.demo_status;
create policy demo_read on public.demo_status for select to anon using (id = 1);
insert into public.demo_status (id, message)
values (1, 'Тестовая запись из базы Glow Data.')
on conflict (id) do nothing;
commit;
