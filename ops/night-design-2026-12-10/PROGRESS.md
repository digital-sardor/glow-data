# Ночь 09→10.12 · визуальный подъём Glow Data — журнал

Если контекст сжался: сначала перечитай этот файл и `PLAN.md`, потом продолжай.

## Среда
- Ветка `design/night-2026-12-10`, тег отката кода `pre-night-2026-12-10` (= `11b1b8b`).
- Node 22: `export PATH=~/.nvm/versions/node/v22.23.4/bin:$PATH` (по умолчанию в шелле Node 20).
- Docker через OrbStack (`orb start`), `npm run migrate:local`, `npm run demo:cabinet -- --replace` (35 клиентов, 532 фото), `npm run admin:demo` (40 кабинетов). Контрольный кабинет (`CONTROL_CABINET_EMAIL`) уже засеян ранее.
- Dev-сервер: `npm run dev` в `web/`, порт 3000, лог в scratchpad.
- **Production до ночи (для отката):** `https://glow-data-test-8shu45nva-digitalsardor-7541s-projects.vercel.app` (релиз `35d7bbc`, 3 дня). Откат: `npx vercel@latest promote <url>` или `vercel rollback`.
- Скиллы: web-design-guidelines поставлен (`~/.agents/skills`); frontend-design уже стоял (плагин claude-plugins-official); emilkowalski-набор (animate, apple-design, gestures, review-animations, improve-animations…) уже доступен; impeccable, emil-design-eng, dataviz, brandbook-builder на месте.

## Этапы
- [x] 0. Загрузка и среда
- [x] 1. Съёмка «до» (1940 кадров, галерея `before/index.html`; 404 у booking/review/missing — ожидаемо): `shoot.mjs` (матрица 13 устройств × 2 темы Chromium + 4 устройства WebKit + состояния: пусто, длинные данные, загрузка, офлайн, оверлеи). Запущена 09.12 вечером. Вспомогательные: `routes.mjs` (адреса из базы → routes.json), `prep-cabinets.mjs` (пустой и «длинный» кабинеты), `sessions.mjs` (файлы входа для агентов в scratchpad/sessions).
- [x] 2. Аудит: `audit/A.md` (109 находок, P0 1 / P1 32 / P2 51 / P3 25), `audit/B.md` (90 находок, P0 3 / P1 28 / P2 45 / P3 14). Снимки агентов в `audit/A-shots`, `audit/B-shots` (не в git).
- [x] 3. PLAN.md: направление «Чистовик», токены, кит, motion, библиотеки (не добавляем), план по экранам, порядок блоков 4.1–4.9.
- [ ] 4. Реализация — блоки 4.1…4.9 (см. PLAN 3.7).
