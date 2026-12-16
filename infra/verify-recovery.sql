-- One read-only statement. No archive bytes, names or individual rows leave PostgreSQL.
with history as (
  select max(checked_at) as latest from gd_vault.audit_log
)
select gd_vault.audit_summary() || jsonb_build_object(
  'scheduled',exists(select from cron.job where jobname='glow-archive-integrity-v1' and active
    and command='select gd_vault.run_audit()' and schedule='12 0,6,12,18 * * *'),
  'recent',coalesce(latest between now()-interval '6 hours 15 minutes' and now(),false),
  'lastAuditMinutes',floor(extract(epoch from now()-latest)/60)
) as report from history;
