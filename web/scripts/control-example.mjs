import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { query } from "./local-db.mjs";
import { localStorage } from "./local-s3.mjs";

export async function seedControlExample(email) {
  assert.match(email, /^[a-z\d._+-]+@example\.test$/, "Укажите вымышленную почту кабинета в example.test.");
  const client = randomUUID();
  const appointment = randomUUID();
  const previousPhoto = randomUUID();
  const object = randomUUID();
  const { storage, bucket } = localStorage();
  const demoImage = await readFile(new URL("../tests/fixtures/demo-photo.png", import.meta.url));

  try {
    await storage.send(new PutObjectCommand({ Bucket: bucket, Key: object, Body: demoImage, ContentType: "image/png" }));
    query(`begin;
      select cabinet_id from glow.accounts where email = '${email}' \\gset
      select set_config('glow.cabinet_id', :'cabinet_id', true) as cabinet \\gset
      set local role glow_app;

      do $$
      declare
        today date := glow.business_date();
        control_year integer := extract(year from today)::integer;
        other uuid;
        service uuid;
        product uuid;
        batch_a uuid;
        batch_b uuid;
        plan uuid;
        step uuid;
        step_three uuid;
        old_appointment uuid;
        other_visit uuid;
        last_visit uuid;
        date_of_visit date;
        service_no integer;
      begin
        perform glow.lock_cabinet();
        if exists (select from glow.clients) or exists (select from glow.products) or exists (select from glow.services) then
          raise exception 'Для контрольного примера создайте пустой локальный кабинет.';
        end if;
        if today < make_date(control_year, 11, 19) then control_year := control_year - 1; end if;

        insert into glow.clients (id, name) values ('${client}', 'Дилноза');
        insert into glow.clients (name) values ('Учебный клиент склада') returning id into other;
        insert into glow.services (name, price_sum) values ('Процедура курса', 1200000) returning id into service;
        insert into glow.products (name, unit) values ('Препарат курса', 'шприц') returning id into product;
        insert into glow.batches (product_id, series, expires_on, unit_cost_sum)
          values (product, 'A', today + 365, 400000) returning id into batch_a;
        insert into glow.batches (product_id, series, expires_on, unit_cost_sum)
          values (product, 'B', today + 365, 500000) returning id into batch_b;
        perform glow.move_stock(batch_a, make_date(control_year, 8, 25), 5);
        perform glow.move_stock(batch_b, make_date(control_year, 11, 10), 5);

        insert into glow.visits (client_id, visited_on)
          values (other, make_date(control_year, 9, 2)) returning id into other_visit;
        perform glow.move_stock(batch_a, make_date(control_year, 9, 2), -3, other, other_visit);

        insert into glow.plans (client_id, name) values ('${client}', 'Курс процедур') returning id into plan;
        perform glow.record_payment('${client}', make_date(control_year, 9, 1), 4000000, 'cash', 'receipt', gen_random_uuid());
        for service_no in 1..2 loop
          date_of_visit := case service_no when 1 then make_date(control_year, 9, 10) else make_date(control_year, 10, 8) end;
          insert into glow.plan_steps (client_id, plan_id, service_id, position, estimate_sum, status)
            values ('${client}', plan, service, service_no, 1000000, 'booked') returning id into step;
          insert into glow.appointments (client_id, service_id, plan_step_id, scheduled_on, scheduled_at)
            values ('${client}', service, step, date_of_visit, '10:00') returning id into old_appointment;
          select v.visit_id into last_visit from glow.close_appointment(old_appointment, gen_random_uuid(),
            date_of_visit, service, 1200000, 200000, batch_a, 1, 0, 'cash', 1000000, '') v;
        end loop;
        insert into glow.photos (id, client_id, appointment_id, visit_id, object_key, kind, angle, content_type, byte_size)
          values ('${previousPhoto}', '${client}', old_appointment, last_visit, '${object}', 'after', 'Учебный кадр',
            'image/png', ${demoImage.byteLength});

        insert into glow.plan_steps (client_id, plan_id, service_id, position, estimate_sum, status)
          values ('${client}', plan, service, 3, 1000000, 'booked') returning id into step_three;
        insert into glow.plan_steps (client_id, plan_id, service_id, position, estimate_sum, status)
          values ('${client}', plan, service, 4, 1000000, 'proposed');
        insert into glow.appointments (id, client_id, service_id, plan_step_id, scheduled_on, scheduled_at)
          values ('${appointment}', '${client}', service, step_three, today, '10:00');
      end $$;
      commit;`);
    return { client, appointment, previousPhoto };
  } catch (error) {
    await storage.send(new DeleteObjectCommand({ Bucket: bucket, Key: object }));
    throw error;
  } finally {
    storage.destroy();
  }
}
