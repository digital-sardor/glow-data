-- Шаг 1. В открытом доступе только техническая строка.
-- Два вымышленных пользователя не должны видеть метаданные чужих фото.
-- Проверка проходит в транзакции и не сохраняет пробные записи.
begin;
do $$
begin
  if not exists (select from storage.buckets where id = 'demo-photos' and not public) then
    raise exception 'Private demo bucket missing';
  end if;
end $$;

insert into storage.objects (bucket_id, name, owner_id)
values
  ('demo-photos', gen_random_uuid()::text, '00000000-0000-4000-8000-000000000001'),
  ('demo-photos', gen_random_uuid()::text, '00000000-0000-4000-8000-000000000002');

set local role anon;
do $$
begin
  if (select count(*) from public.demo_status) <> 1 or
     has_table_privilege(current_user, 'public.demo_status', 'INSERT, UPDATE, DELETE') or
     exists (select from storage.objects where bucket_id = 'demo-photos') then
    raise exception 'Unexpected anonymous access';
  end if;
end $$;

set local role authenticated;
do $$
declare
  actor text;
begin
  foreach actor in array array['00000000-0000-4000-8000-000000000001',
                                '00000000-0000-4000-8000-000000000002'] loop
    perform set_config('request.jwt.claim.sub', actor, true);
    perform set_config('request.jwt.claims', json_build_object('sub', actor, 'role', 'authenticated')::text, true);
    if exists (select from storage.objects where bucket_id = 'demo-photos' and owner_id <> actor) then
      raise exception 'Another user can read photo metadata';
    end if;
  end loop;
end $$;
rollback;
