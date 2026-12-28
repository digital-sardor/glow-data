import type { TransactionSql } from "postgres";
import { directoryKey, PAGE_SIZE, filterCount, type State } from "../components/clients/directory";
import { directoryMatch } from "./directory-match";
import { nameDetails } from "./client-choice";
import { summarize, type ClientRecord } from "./clients";
import { packClients } from "./client-list";
import type { DirectoryPage } from "./directory-page";

// Для свободного списка и таблицы PostgreSQL отдаёт подробности только одной страницы.
// Остальные режимы используют общий алгоритм directoryResult.
export function supportsWindow(state: State) {
  return (state.view === "list" || state.view === "table") && state.group === "none" &&
    state.seg === "all" && (!state.sort || state.sort === "name") && !filterCount(state.f);
}

type Window = {
  rows: ClientRecord[]; counts: DirectoryPage["counts"]; balance: string; revision: string;
  sources: string[]; services: string[]; contacts: DirectoryPage["contacts"]; names: { id:string; name:string; tail:string }[];
  append: boolean;
};

export async function readWindow(sql: TransactionSql, day: string, active: boolean, state: State,
  offset=0, previous="", selecting=false): Promise<DirectoryPage> {
  if (!selecting) {
    const light = await importedPage(sql,day,active,state,offset,previous);
    if (light) return light;
  }
  const key=directoryKey(state);
  const match=directoryMatch(sql,state.q);
  const searchFields=!state.q.trim() ? sql`` : state.q.replace(/\D/g,"").length<3
    ? sql`,tags` : sql`,tags,regexp_replace(phone,'[^0-9]','','g') as num`;
  const orderBy=state.desc ? sql`name collate "ru-x-icu" desc,id desc` : sql`name collate "ru-x-icu",id`;
  // After imports the planner can estimate a whole cabinet as one row and
  // repeat every aggregate per client. Scope the guard to this statement.
  const [settings] = await sql`
    with original as materialized (select current_setting('enable_nestloop') loops, current_setting('jit') jit)
    select loops,jit,set_config('enable_nestloop','off',true),set_config('jit','off',true) from original`;
  const [win]=await sql<Window[]>`
    with directory as materialized (
      select id,name,source,phone,birthday::text,xmin::text as version
        ${searchFields}
      from glow.clients where not ${active} or archived_at is null
    ), candidates as (
      select id,name,source,phone,birthday,version from directory where ${match}
    ), visit_stats as (
      select client_id,min(visited_on) first,max(visited_on) last,count(*) n
      from glow.visits group by client_id
    ), revenue as (
      select client_id,sum(amount_sum) n from glow.charges group by client_id
    ), paid as (
      select client_id,sum(case when kind='receipt' then amount_sum else -amount_sum end) n
      from glow.payments group by client_id
    ), upcoming as (
      select distinct a.client_id from glow.appointments a where a.status='booked' and a.scheduled_on>=${day}::date
        -- The unique (cabinet_id, appointment_id) index guarantees zero or one row.
        -- Probe it only for upcoming bookings instead of scanning all visits twice.
        and (select v.appointment_id from glow.visits v where v.appointment_id=a.id) is null
    ), plans as (
      select distinct on (p.client_id) p.client_id,p.id,p.name,
        count(*) filter(where st.status='done') as done,count(*) filter(where st.status<>'declined') as total,
        p.name<>'' and bool_or(st.status not in ('done','declined')) as course
        from glow.plans p join glow.plan_steps st on st.plan_id=p.id where p.status='active'
        group by p.id order by p.client_id,p.name,p.id
    ), scope as materialized (
      select d.*,v.n as visits,ch.n as revenue,pl.id as plan_id,pl.name as plan_name,pl.done,pl.total,v.first,${day}::date-v.last as gap,
        greatest(14,coalesce(round((v.last-v.first)::numeric/nullif(v.n-1,0))::int,45)) as rhythm,
        pl.course,v.first is null or v.first>=${day}::date-29 as fresh,
        nx.client_id as "nextDay",coalesce(pm.n,0)-coalesce(ch.n,0) as balance
      from candidates d left join visit_stats v on v.client_id=d.id
      left join revenue ch on ch.client_id=d.id left join paid pm on pm.client_id=d.id
      left join upcoming nx on nx.client_id=d.id left join plans pl on pl.client_id=d.id
    ), classified as (
      select *,case when course then 'course' when fresh then 'new'
        when "nextDay" is not null then 'regular'
        when gap>greatest(120,rhythm*3) then 'lost'
        when gap>=rhythm+greatest(7,round(rhythm::numeric/4)) then 'due' else 'regular' end status
      from scope
    ), birthdays as (
      select to_char(dt,'MM-DD') md from generate_series(${day}::date,${day}::date+14, interval '1 day') dt
      union select '02-29' where exists(select from generate_series(${day}::date,${day}::date+14, interval '1 day') dt
        where to_char(dt,'MM-DD')='02-28' and to_char(dt+interval '1 day','MM-DD')='03-01')
    ), totals as (
      select jsonb_build_object('all',count(*),'new',count(*) filter(where first::date>=${day}::date-29),
        'regular',count(*) filter(where status='regular'),'due',count(*) filter(where status='due'),
        'lost',count(*) filter(where status='lost'),'course',count(*) filter(where course),
        'debt',count(*) filter(where balance::bigint<0),'advance',count(*) filter(where balance::bigint>0),
        'booked',count("nextDay"),'birthday',count(*) filter(where right(birthday,5) in (select md from birthdays))) counts,
        coalesce(sum(balance::bigint),0)::text balance,
        md5(${key}||${day}||coalesce(bit_xor(hashtextextended(s::text,0))::text,'')||
          coalesce((select bit_xor(hashtextextended(id::text||xmin::text,1))::text from glow.photos),'')||
          coalesce((select bit_xor(hashtextextended(id::text||xmin::text,2))::text from glow.client_notes),'')||
          coalesce((select bit_xor(hashtextextended(id::text||xmin::text,3))::text from glow.appointments),'')||
          coalesce((select bit_xor(hashtextextended(id::text||xmin::text,4))::text from glow.plan_steps),'')||
          coalesce((select bit_xor(hashtextextended(id::text||xmin::text,5))::text from glow.agreements),'')||
          coalesce((select bit_xor(hashtextextended(id::text||xmin::text,6))::text from glow.services),'')||
          coalesce((select bit_xor(hashtextextended(id::text||xmin::text,7))::text from glow.plans),'')) revision
      from classified s
    ), page as materialized (
      select * from scope order by ${orderBy} limit ${PAGE_SIZE}
        offset (select case when revision=${previous} then ${offset}::int else 0 end from totals)
    )
    select counts,balance,revision,revision=${previous} and ${offset}::int>0 as append,
      (select coalesce(jsonb_agg(to_jsonb(p)-'notes' order by ${orderBy}),'[]') from glow.client_record_batch(array(select id from page),${active}) p) rows,
      (select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'tail',right(regexp_replace(phone,'[^0-9]','','g'),4))),'[]')
        from directory where lower(trim(regexp_replace(name,'[[:space:]]+',' ','g')) collate "ru-x-icu") in (
          select lower(trim(regexp_replace(name,'[[:space:]]+',' ','g')) collate "ru-x-icu") from page)) names,
      array(select distinct coalesce(nullif(source,''),'Не указан') from directory) sources,
      array(select distinct s.name from glow.services s join glow.charges ch on ch.service_id=s.id
        join directory d on d.id=ch.client_id where ch.reversal_of is null) services,
      case when ${selecting} and not (revision=${previous} and ${offset}::int>0)
        then (select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'phone',phone) order by ${orderBy}),'[]') from scope)
        else '[]'::jsonb end contacts from totals`;
  await sql`select set_config('enable_nestloop',${settings.loops},true),set_config('jit',${settings.jit},true)`;
  const details=nameDetails(win.names);
  const order=(a:string,b:string)=>a.localeCompare(b,"ru");
  return {
    key, revision:win.revision, append:win.append, selecting, counts:win.counts, total:win.counts.all,
    balance:Number(win.balance), sizes:win.counts.all ? {"":win.counts.all} : {}, preview:[],
    options:{sources:win.sources.sort(order),services:win.services.sort(order)}, contacts:win.contacts,
    rows:packClients(win.rows.map(row=>({...summarize(row,day),detail:details.get(row.id)}))),
  };
}

// A newly imported directory may have no linked records yet. Check that
// invariant and read the page in ONE statement, so the first visit, payment
// or note automatically switches the next request to the full ledger query.
async function importedPage(sql: TransactionSql, day: string, active: boolean, state: State, offset: number, previous: string): Promise<DirectoryPage | null> {
  const key = directoryKey(state);
  const order = state.desc ? sql`name collate "ru-x-icu" desc,id desc` : sql`name collate "ru-x-icu",id`;
  const phone = state.q.replace(/\D/g,"").length >= 3
    ? sql`,regexp_replace(phone,'[^0-9]','','g') as num` : sql``;
  type Row = Pick<ClientRecord, "id"|"name"|"phone"|"source"|"contraindications"|"birthday"|"tags"|"channel">;
  const [win] = await sql<{rows:Row[]; names:Window["names"]; sources:string[]; revision:string; total:number; birthdays:number}[]>`
    with directory as materialized (
      select id,name,phone,source,birthday,tags,xmin::text as version ${phone}
      from glow.clients where not ${active} or archived_at is null
    ), filtered as materialized (
      select * from directory where ${directoryMatch(sql,state.q)}
    ), summary as materialized (
      select count(*)::int total,
        count(*) filter(where to_char(birthday,'MM-DD') in (
          select to_char(d,'MM-DD') from generate_series(${day}::date,${day}::date+14,interval '1 day') d
          union select '02-29' where exists(select from generate_series(${day}::date,${day}::date+14,interval '1 day') d
            where to_char(d,'MM-DD')='02-28' and to_char(d+interval '1 day','MM-DD')='03-01')
        ))::int birthdays,
        md5('contacts:'||${day}||${key}||coalesce((select bit_xor(hashtextextended(id::text||version,0))::text from directory),'')) revision
      from filtered
    ), page as materialized (
      select id,name from filtered order by ${order} limit ${PAGE_SIZE}
      offset (select case when revision=${previous} then ${offset}::int else 0 end from summary)
    )
    select total,birthdays,revision,
      array(select distinct coalesce(nullif(source,''),'Не указан') from directory) sources,
      (select json_agg(p order by ${order}) from (
        select id,name,phone,source,contraindications,birthday::text,tags,contact_channel as channel
        from glow.clients where id in (select id from page)
      ) p) rows,
      (select json_agg(json_build_object('id',id,'name',name,'tail',right(regexp_replace(phone,'[^0-9]','','g'),4)))
        from directory where lower(trim(regexp_replace(name,'[[:space:]]+',' ','g')) collate "ru-x-icu") in
        (select lower(trim(regexp_replace(name,'[[:space:]]+',' ','g')) collate "ru-x-icu") from page)) names
    -- A plain EXISTS can scan another tenant's entire history when
    -- statistics are dominated by one large cabinet. Ordered probes can
    -- use the existing (cabinet_id, client_id, ...) indexes even for a miss.
    from summary where (select true from glow.visits order by client_id limit 1) is null and (select true from glow.appointments order by client_id limit 1) is null
      and (select true from glow.charges order by client_id limit 1) is null and (select true from glow.payments order by client_id limit 1) is null
      and (select true from glow.plans order by client_id limit 1) is null and (select true from glow.photos order by client_id limit 1) is null
      and (select true from glow.agreements order by client_id limit 1) is null and (select true from glow.client_notes order by client_id limit 1) is null`;
  if (!win) return null;
  const details=nameDetails(win.names ?? []);
  const rows=(win.rows ?? []).map(row=>({...summarize({...row, notes:"",created:null,
    visits:0,first:null,last:null,revenue:"0",balance:"0",services:[],nextDay:null,nextTime:null,
    nextService:null,lastService:null,planName:null,planDone:null,planTotal:null,agreementNote:null,
    agreementFrom:null,agreementTo:null,agreementsOpen:0,photoBefore:null,photoAfter:null,photoDay:null,
    photoAngle:null,photos:0,pinned:null,avatarPhoto:null,avatarHash:null,photoBeforeHash:null,photoAfterHash:null
  },day),detail:details.get(row.id)}));
  return {key,revision:win.revision,append:offset>0 && previous===win.revision,selecting:false,
    counts:{all:win.total,new:0,regular:0,due:0,lost:0,course:0,debt:0,advance:0,booked:0,birthday:win.birthdays},
    total:win.total,balance:0,sizes:win.total?{"":win.total}:{},preview:[],contacts:[],
    options:{sources:win.sources.sort((a,b)=>a.localeCompare(b,"ru")),services:[]},rows:packClients(rows)
  };
}
