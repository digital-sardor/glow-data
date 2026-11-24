import postgres from 'postgres';
const sql = postgres(process.env.APP_DATABASE_URL, { max: 1, prepare: false, onnotice: () => {} });
const t = await sql`select relname, n_live_tup::int as rows, seq_scan::int, coalesce(idx_scan,0)::int as idx_scan, seq_tup_read::bigint as seq_rows from pg_stat_user_tables where schemaname = 'glow' order by seq_tup_read desc limit 16`;
for (const r of t) console.log(`${r.relname}: строк ${r.rows}, полных просмотров ${r.seq_scan}, по индексу ${r.idx_scan}, прочитано полным просмотром ${r.seq_rows}`);
const i = await sql`select count(*)::int as n, count(*) filter (where indexdef ilike '%cabinet_id%')::int as with_cabinet from pg_indexes where schemaname = 'glow'`;
console.log('индексов всего', i[0].n, 'из них с cabinet_id', i[0].with_cabinet);
const c = await sql`select n_live_tup::int as n from pg_stat_user_tables where schemaname='glow' and relname='cabinets'`;
console.log('кабинетов в базе:', c[0].n);
await sql.end();
