-- Старые движения содержат только дату. Не назначаем им время задним числом.
alter table glow.charges add column if not exists entered_at timestamptz;
alter table glow.payments add column if not exists entered_at timestamptz;
alter table glow.charges alter column entered_at set default clock_timestamp();
alter table glow.payments alter column entered_at set default clock_timestamp();
