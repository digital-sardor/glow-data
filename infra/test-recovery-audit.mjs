// Local, disposable PostgreSQL. No network, application env or real snapshots.
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
import assert from "node:assert/strict";
const name="gd-audit-test-"+randomUUID();
const sql=readFileSync(new URL("./recovery-audit.sql",import.meta.url),"utf8");
const funcs=sql.slice(sql.indexOf("create or replace function gd_vault.audit_summary"),sql.indexOf("create or replace function gd_vault.run_audit"));
const docker=(args,input)=>execFileSync("docker",args,{input,stdio:["pipe","pipe","pipe"],encoding:"utf8",timeout:60000});
const setup=`
create schema gd_vault;
create schema storage;
create schema glow;
create role glow_app;
create role glow_auth;
create role glow_admin;
create role anon;
create role gd_mirror;
create table glow.clients(id int);
create table glow.photos(object_key text,thumbnail_key text,byte_size bigint,uploaded_at timestamptz,thumbnail_prepared_at timestamptz);
create table storage.objects(bucket_id text,name text,metadata jsonb);
create table storage.buckets(id text,public boolean);
create table gd_vault.archives(saved timestamptz,verified_at timestamptz,body bytea,sha text);
create table gd_vault.chunks(bytes bytea);
insert into gd_vault.chunks values('part');
create table gd_vault.nights(confirmed_at timestamptz);
create function gd_vault.chunks_intact() returns boolean language sql as 'select true';
create function gd_vault.restore_once(text,text,jsonb) returns boolean language sql as 'select false';
revoke all on function gd_vault.restore_once(text,text,jsonb) from public;
insert into storage.buckets values('demo-photos',false);
insert into storage.objects values('demo-photos','demo','{"size":5}');
insert into glow.photos values('demo',null,5,now(),null);
insert into gd_vault.archives values(now(),now(),'hello',encode(sha256('hello'::bytea),'hex'));
insert into gd_vault.nights values(now());
`;
const cases=[
  ["missing archive","delete from gd_vault.archives"],
  ["old archive","update gd_vault.archives set saved=now()-interval '37 hours'"],
  ["damaged fallback","insert into gd_vault.archives values(now()-interval '1 hour',now(),'x','invalid')"],
  ["corrupt archive","update gd_vault.archives set body='corrupt'"],
  ["unverified","update gd_vault.archives set verified_at=null"],
  ["night overdue","update gd_vault.nights set confirmed_at=now()-interval '40 hours'"],
  ["photo missing","delete from storage.objects"],
  ["photo truncated",`update storage.objects set metadata='{"size":4}'`],
  ["bucket public","update storage.buckets set public=true"],
  ["import open","grant execute on function gd_vault.restore_once(text,text,jsonb) to gd_mirror"],
  ["client data exposed","grant select on glow.clients to anon"],
  ["login enabled","alter role glow_app login"],
  ["auth enabled","alter role glow_auth login"],
];
const check="select gd_vault.audit_summary()->>'ok';";
const input=setup+funcs.replace("2026-12-16 22:00:00+00","2000-01-01 00:00:00+00")+"select gd_vault.audit_summary()->>'bytes';"+check+
  cases.map(([,statement])=>"begin;"+statement+";"+check+"rollback;").join("\n")+check;
docker(["run","-d","--rm","--network","none","--name",name,"-e","POSTGRES_HOST_AUTH_METHOD=trust","--tmpfs","/var/lib/postgresql/data","postgres:17-alpine"]);
try{
  docker(["exec",name,"sh","-c","until pg_isready -U postgres -h 127.0.0.1; do sleep 0.25; done"]);
  const result=docker(["exec","-i",name,"psql","-XqAt","-v","ON_ERROR_STOP=1","-U","postgres"],input).trim().split("\n");
  assert.equal(result.shift(),"9","5 байт индекса и 4 байта части");
  assert.equal(result.length,cases.length+2);
  assert.equal(result[0],"true");
  cases.forEach(([label],i)=>assert.equal(result[i+1],"false",label));
  assert.equal(result.at(-1),"true");
  console.log("PASS",cases.length,"failures, clean baseline and recovery");
}finally{docker(["stop","-t","3",name])}
