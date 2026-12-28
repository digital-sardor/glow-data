-- Apply only to the dedicated mirror, after recovery-vault and before recovery-audit.
-- Does not re-open a sealed import window.
begin;
do $$ begin
 if to_regnamespace('gd_ops') is not null or to_regclass('gd_vault.archives') is null
 then raise exception 'wrong target'; end if;
end $$;
create table if not exists gd_vault.chunks(
 id text primary key check(id ~ '^[a-f0-9]{64}$'),
 bytes bytea not null, sha text not null
);
create table if not exists gd_vault.references_by_copy(
 path text not null references gd_vault.archives(path) on delete cascade,
 id text not null references gd_vault.chunks(id), primary key(path,id)
);
revoke all on gd_vault.chunks,gd_vault.references_by_copy from public,anon,authenticated,glow_app,glow_admin,gd_mirror;
create or replace function gd_vault.store_chunk(k text,b bytea,h text) returns void
 language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 perform pg_advisory_xact_lock(20881281);
 if octet_length(b) not between 29 and 67108864 or encode(sha256(b),'hex')<>h then raise exception 'invalid part'; end if;
 insert into gd_vault.chunks values(k,b,h) on conflict(id) do nothing;
 if not exists(select from gd_vault.chunks where id=k and sha=h) then raise exception 'different content'; end if;
end $$;
create or replace function gd_vault.fetch_chunk(k text) returns bytea
 language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select bytes from gd_vault.chunks where id=k and encode(sha256(bytes),'hex')=sha
$$;
create or replace function gd_vault.attach_chunks(p text,ids text[]) returns void
 language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 perform pg_advisory_xact_lock(20881281);
 insert into gd_vault.references_by_copy select distinct p,k from unnest(ids) k on conflict do nothing;
end $$;
-- Check the retained set at commit. A failed fourth generation must leave all
-- three previously verified copies and their shared parts untouched.
create or replace function gd_vault.check_capacity() returns trigger
 language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 if (select coalesce(sum(octet_length(bytes)),0) from gd_vault.chunks)+
    (select coalesce(sum(octet_length(body)),0) from gd_vault.archives)>220000000
 then raise exception 'mirror capacity';end if;
 return null;
end $$;
revoke all on function gd_vault.check_capacity() from public,anon,authenticated,glow_app,glow_admin,gd_mirror;
drop trigger if exists check_chunk_bytes on gd_vault.chunks;
create constraint trigger check_chunk_bytes after insert or update on gd_vault.chunks
 deferrable initially deferred for each row execute function gd_vault.check_capacity();
drop trigger if exists check_archive_bytes on gd_vault.archives;
create constraint trigger check_archive_bytes after insert or update of body on gd_vault.archives
 deferrable initially deferred for each row execute function gd_vault.check_capacity();
create or replace function gd_vault.chunks_intact() returns boolean
 language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select not exists(select from gd_vault.chunks where encode(sha256(bytes),'hex')<>sha)
   and (select coalesce(sum(octet_length(bytes)),0) from gd_vault.chunks)+
       (select coalesce(sum(octet_length(body)),0) from gd_vault.archives)<=220000000
$$;
create or replace function gd_vault.release_chunks() returns trigger
 language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 delete from gd_vault.chunks c where not exists(select from gd_vault.references_by_copy r where r.id=c.id);
 return null;
end $$;
drop trigger if exists release_unreferenced on gd_vault.references_by_copy;
create trigger release_unreferenced after delete on gd_vault.references_by_copy
 for each statement execute function gd_vault.release_chunks();
revoke all on function gd_vault.store_chunk(text,bytea,text),gd_vault.fetch_chunk(text),
 gd_vault.attach_chunks(text,text[]),gd_vault.chunks_intact(),gd_vault.release_chunks() from public,anon,authenticated,glow_app,glow_admin,gd_mirror;
grant execute on function gd_vault.store_chunk(text,bytea,text),gd_vault.fetch_chunk(text),
 gd_vault.attach_chunks(text,text[]) to gd_mirror;
commit;
