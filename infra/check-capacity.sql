-- Только агрегаты, без содержимого записей, адресов и идентификаторов.
begin read only;
select pg_database_size(current_database()) as db_bytes,
  (select count(*) from admin.visible_cabinets) as cabinets,
  (select count(*) from glow.clients) as clients,
  (select count(*) from glow.visits) as visits,
  (select count(*) from glow.photos where uploaded_at is not null) as photos,
  (select coalesce(sum(byte_size),0) from glow.photos where uploaded_at is not null) as recorded_bytes,
  (select count(*) from glow.photos where uploaded_at is not null and byte_size is null) as missing_sizes,
  exists(select from pg_collation where collname='ru-x-icu') as russian_sort,
  to_regprocedure('glow.client_record_batch(uuid[],boolean)') is not null as batch_ready;
rollback;
