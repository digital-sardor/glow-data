-- Списки и отчёты уже ограничены своим кабинетом. Второй ключ — визит или клиент.
create index if not exists charges_cabinet_visit
  on glow.charges (cabinet_id, visit_id) where visit_id is not null;
create index if not exists uploaded_photos_cabinet_visit
  on glow.photos (cabinet_id, visit_id, kind, created_at, id) where uploaded_at is not null;
create index if not exists booked_client_schedule
  on glow.appointments (cabinet_id, client_id, scheduled_on, scheduled_at) where status = 'booked';
