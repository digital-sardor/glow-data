-- Resolve the same transaction-local cabinet once per statement, including
-- sequential scans of large histories. Preserve policy roles and commands.
begin;
do $$
declare tab text;
begin
  foreach tab in array array['clients','visits','charges','payments','appointments','stock_movements','photos','plan_steps'] loop
    execute format('alter policy cabinet_access on glow.%I using (cabinet_id = (select glow.current_cabinet()))',tab);
  end loop;
end $$;
commit;
