\set ON_ERROR_STOP on
\echo Проверка контрольных примеров и обратных записей
begin;
set local plpgsql.check_asserts = on;

insert into glow.cabinets default values returning id as cabinet \gset
select set_config('glow.cabinet_id', :'cabinet', true);
set local role glow_app;

do $$
declare
  dilnoza uuid;
  other_client uuid;
  debt_client uuid;
  service uuid;
  product uuid;
  batch_a uuid;
  batch_b uuid;
  appointment uuid;
  visit uuid;
  entry uuid;
  replay uuid;
  close_key uuid;
  created boolean;
  totals record;
  fixture record;
begin
  insert into glow.clients (name) values ('Дилноза') returning id into dilnoza;
  insert into glow.clients (name) values ('Другой вымышленный клиент') returning id into other_client;
  insert into glow.clients (name) values ('Оплата частями') returning id into debt_client;
  insert into glow.services (name, price_sum) values ('Процедура курса', 1200000) returning id into service;
  insert into glow.products (name, unit) values ('Препарат курса', 'шприц') returning id into product;
  insert into glow.batches (product_id, series, expires_on, unit_cost_sum)
    values (product, 'A', '2027-08-25', 400000) returning id into batch_a;
  insert into glow.batches (product_id, series, expires_on, unit_cost_sum)
    values (product, 'B', '2027-11-10', 500000) returning id into batch_b;
  perform glow.move_stock(batch_a, '2026-08-25', 5);
  perform glow.move_stock(batch_b, '2026-11-10', 5);
  insert into glow.visits (client_id, visited_on) values (other_client, '2026-09-02') returning id into visit;
  perform glow.move_stock(batch_a, '2026-09-02', -3, other_client, visit);

  perform glow.record_payment(dilnoza, '2026-09-01', 4000000, 'cash', 'receipt', gen_random_uuid());
  for fixture in select * from (values
    ('2026-09-10'::date, batch_a, 3000000),
    ('2026-10-08'::date, batch_a, 2000000),
    ('2026-11-19'::date, batch_b, 1000000)
  ) as x(day, batch, balance) loop
    insert into glow.appointments (client_id, service_id, scheduled_on, scheduled_at)
      values (dilnoza, service, case when fixture.batch = batch_b then '2026-11-05'::date else fixture.day end, '10:00')
      returning id into appointment;
    update glow.appointments set scheduled_on = fixture.day where id = appointment;
    close_key := gen_random_uuid();
    if fixture.batch = batch_b then
      begin
        perform glow.close_appointment(appointment, close_key, fixture.day, service,
          1200000, 200000, fixture.batch, 1, 0, 'cash', 900000, '');
        assert false, 'Подтверждённая сумма зачёта должна совпадать с расчётом';
      exception when raise_exception then
        assert sqlerrm = 'При такой оплате из аванса засчитывается 1000000 сум.';
      end;
      begin
        perform glow.close_appointment(appointment, close_key, fixture.day, service,
          1200000, 200000, batch_a, 1, 500000, 'cash', 500000, '');
        assert false, 'Нельзя списать препарат из пустой партии';
      exception when raise_exception then
        assert sqlerrm = 'В партии недостаточно препарата или истёк срок годности.';
      end;
      assert not exists (select from glow.visits where appointment_id = appointment), 'Ошибочный приём откатывается';
    end if;
    select c.visit_id, c.created into visit, created from glow.close_appointment(
      appointment, close_key, fixture.day, service, 1200000, 200000, fixture.batch, 1, 0, 'cash', 1000000, ''
    ) c;
    assert created, 'Визит создан';
    select c.visit_id, c.created into replay, created from glow.close_appointment(
      appointment, gen_random_uuid(), fixture.day, service, 1200000, 200000, fixture.batch, 1, 0, 'cash', 1000000, ''
    ) c;
    assert visit = replay and not created, 'Вторая вкладка возвращает прежний визит';
    select * into totals from glow.finance_totals(fixture.day, fixture.day, dilnoza);
    assert totals.cash = 0 and totals.revenue = 1000000 and totals.advance = fixture.balance
      and totals.debt = 0, 'Каждая процедура уменьшает аванс ровно на 1 000 000';
  end loop;

  insert into glow.charges (client_id, recorded_on, amount_sum, note)
    values (dilnoza, '2026-11-26', 600000, 'Пересчёт: три процедуры по 200 000');
  select * into totals from glow.finance_totals('2026-11-26', '2026-11-26', dilnoza);
  assert totals.revenue = 600000 and totals.advance = 400000, 'Обязательство после пересчёта';
  perform glow.record_payment(dilnoza, '2026-11-26', 400000, 'cash', 'refund', gen_random_uuid());

  for fixture in select * from (values
    ('2026-09-01'::date, '2026-09-30'::date, 4000000, 1000000, 400000, 600000, 3000000),
    ('2026-10-01'::date, '2026-10-31'::date, 0, 1000000, 400000, 600000, 2000000),
    ('2026-11-01'::date, '2026-11-30'::date, -400000, 1600000, 500000, 1100000, 0),
    ('2026-09-01'::date, '2026-11-30'::date, 3600000, 3600000, 1300000, 2300000, 0)
  ) as x(day_from, day_to, cash, revenue, cost, margin, advance) loop
    select * into totals from glow.finance_totals(fixture.day_from, fixture.day_to, dilnoza);
    assert (totals.cash, totals.revenue, totals.costs, totals.after_costs, totals.advance, totals.debt)
      = (fixture.cash, fixture.revenue, fixture.cost, fixture.margin, fixture.advance, 0),
      'Итоги периода ' || fixture.day_from;
  end loop;
  assert totals.cash = totals.revenue + totals.advance, 'Касса = выручка + обязательство';
  assert (select (quantity, value_sum) = (0, 0) from glow.batch_balances where id = batch_a),
    'Партия A: 5 пришло, 5 списано, остаток 0';
  assert (select (quantity, value_sum) = (4, 2000000) from glow.batch_balances where id = batch_b),
    'Партия B: 5 пришло, 1 списано, остаток 4 × 500 000';
  assert (select sum(quantity_delta * unit_cost_sum) filter (where quantity_delta > 0) = 4500000
    and sum(-quantity_delta * unit_cost_sum) filter (where quantity_delta < 0) = 2500000
    and sum(quantity_delta * unit_cost_sum) = 2000000 from glow.stock_movements), 'Закупки = списания + остаток';

  insert into glow.appointments (client_id, service_id, scheduled_on, scheduled_at)
    values (debt_client, service, '2026-12-01', '10:00') returning id into appointment;
  close_key := gen_random_uuid();
  select c.visit_id into visit from glow.close_appointment(
    appointment, close_key, '2026-12-01', service, 800000, 0, null, 0, 500000, 'cash', 0, ''
  ) c;
  select c.visit_id into replay from glow.close_appointment(
    appointment, close_key, '2026-12-01', service, 800000, 0, null, 0, 500000, 'cash', 0, ''
  ) c;
  assert visit = replay and (select count(*) = 1 from glow.payments where visit_id = visit),
    'Повтор завершения с поступлением оставляет один визит и один платёж';

  select * into totals from glow.finance_totals('2026-12-01', '2026-12-01', debt_client);
  assert (totals.cash, totals.revenue, totals.debt) = (500000, 800000, 300000), 'Первый платёж и долг';
  close_key := gen_random_uuid();
  entry := glow.record_payment(debt_client, '2026-12-08', 300000, 'transfer', 'receipt', close_key);
  replay := glow.record_payment(debt_client, '2026-12-08', 300000, 'transfer', 'receipt', close_key);
  assert entry = replay, 'Повтор самостоятельного платежа';
  select * into totals from glow.finance_totals('2026-12-08', '2026-12-08', debt_client);
  assert (totals.cash, totals.revenue, totals.debt) = (300000, 0, 0), 'Второй платёж закрывает долг';

  replay := glow.reverse_entry('payments', entry, '2026-12-09');
  assert glow.reverse_entry('payments', entry, '2026-12-09') = replay, 'Повтор отмены';
  select * into totals from glow.finance_totals('2026-12-09', '2026-12-09', debt_client);
  assert (totals.cash, totals.debt) = (-300000, 300000), 'Отмена второго платежа восстанавливает долг';
  select id into entry from glow.charges where visit_id = visit;
  perform glow.reverse_entry('charges', entry, '2026-12-09');
  select * into totals from glow.finance_totals('2026-12-09', '2026-12-09', debt_client);
  assert (totals.revenue, totals.advance) = (-800000, 500000), 'Отмена начисления сохраняет поступление';
  select id into entry from glow.stock_movements where batch_id = batch_b and quantity_delta < 0;
  perform glow.reverse_entry('stock', entry, '2026-11-20');
  assert (select (quantity, value_sum) = (5, 2500000) from glow.batch_balances where id = batch_b), 'Отмена списания';
  select * into totals from glow.finance_totals('2026-11-20', '2026-11-20', dilnoza);
  assert totals.costs = -500000, 'Обратная запись учитывается в себестоимости';
end $$;

reset role;
do $$
declare
  relation text;
begin
  foreach relation in array array['payments', 'charges', 'stock_movements'] loop
    begin
      execute format('delete from glow.%I where cabinet_id = glow.current_cabinet()', relation);
      assert false, 'Удаление журнала должно быть запрещено';
    exception when raise_exception then
      assert sqlerrm = 'Учётные записи исправляются обратной записью.';
    end;
  end loop;
end $$;
-- Месячный ряд после оптимизации должен совпадать с отдельным расчётом каждого месяца,
-- включая старый аванс в начале периода, долг другого клиента, отмены и неполный декабрь.
do $$
begin
  assert (select count(*) = 4 from glow.finance_month_series('2026-09-01','2026-12-09',null)),
    'Нужны также месяцы без движений';
  assert not exists (
    with targets as (select null::uuid as id union all select id from glow.clients),
    cutoffs as (select f::date as first, '2026-12-09'::date as last from (values ('2026-09-01'),('2026-12-01')) x(f))
    select from targets t cross join cutoffs d cross join lateral glow.finance_month_series(d.first,d.last,t.id) series
    cross join lateral glow.finance_totals(series.month,least((series.month+interval '1 month - 1 day')::date,d.last),t.id) expected
    where (series.cash,series.revenue,series.after_costs,series.advance,series.debt) is distinct from
      (expected.cash,expected.revenue,expected.after_costs,expected.advance,expected.debt)
  ), 'Месячный ряд расходится с журналом';
end $$;
rollback;
\echo PASS: оба примера, остатки партий, повтор закрытия и платежа, обратные записи и запрет удаления.
