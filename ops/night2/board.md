# Доска ночи 23 → 24 ноября

| Поток | Свои пути |
|---|---|
| YA | Общие страницы web/app/cabinet, оболочка и меню профиля, web/lib/features.ts, web/features/tier, подключение модулей и миграций, общие команды и тест ядра, эта доска |
| U | web/features/services, infra/n2-services.sql, web/tests/n2-services.mjs |
| S | web/features/stock2, infra/n2-stock2.sql, web/tests/n2-stock2.mjs |
| R | web/features/schedule, infra/n2-schedule.sql, web/tests/n2-schedule.mjs |
| V | web/features/retention, infra/n2-retention.sql, web/tests/n2-retention.mjs |
| D | web/features/profit, infra/n2-profit.sql, web/tests/n2-profit.mjs |
| P | web/features/dayplan, infra/n2-dayplan.sql, web/tests/n2-dayplan.mjs |
| G | docs/demo-data, web/scripts/*demo*, web/tests/n2-demo.mjs (данные и скорость) |
| K | web/components/ui (кроме shell, profile-menu и layout-pass.css), web/app/ui-kit, web/tests/n2-layout.mjs, docs/brand/v9-changes.md |
| E | web/components/ui/layout-pass.css, web/components/{clients,stock,analytics}, web/tests/n2-existing.mjs |
| F | Итоговые документы и проверки. K и F выставляют ready после проверки. |

Каждый пишет в свой файл статуса. Сигнал начала для U/S/R/V/D/G/E — отдельная строка «ЯДРО ГОТОВО» в YA.md.
Старые функции в кабинетах по умолчанию доступны как раньше (Pro). Для новой функции флажок изначально выключен.

## Как подключаться

- Каждый модуль владеет своим `web/features/<модуль>/slots.ts`. Экспорт `slots: ModuleSlots`. Для примера: `{ today: [{ feature: "schedule", Component: Week }], settingsSchedule: [{ feature: "schedule", Component: Hours }] }`. Компонент получает параметры слота, типы — в `web/features/tier/slots.ts`. Импорты идут через обычный TypeScript, перезапуск приложения не нужен.
- Слоты: `today` и `todayEnd` (выбранная дата), `appointment` и `appointmentFields` (поля внутри открытой формы, вложенные формы здесь запрещены), `client`, `clients`, `stock`, `finances`, `analytics`, `welcome`. Настройки: `settingsServices`, `settingsSchedule`, `settingsTemplates`, `settingsExpenses`. Привязать существующий ввод/серверное действие — заявкой с именем обработчика.
- `web/lib/features.ts`: `await can("ключ")` на сервере или `await can("ключ", sql)` внутри транзакции действия. В клиентском компоненте E можно сразу вызвать `useCan("clientViews" | "stockMovements" | …)` из `web/features/tier/client.tsx`. Оболочка передаёт проверенные разрешения кабинета. У закрываемой Pro-карточки передайте `preview(props) → { label, value, unit? }` с числом из своего кабинета. Без preview закрытый блок скрыт. Выключенный флажок не запускает запросы модуля.
- Базовые ключи: services, repeatVisit, visitNotes, stock2, schedule, closeDay. Проверенные до ночи Pro-ключи для E: analytics, clientViews, flexibleComparison, stockMovements. Остальные ключи и уровни — в реестре. Не хватило ключа — заявка YA.
- Временный кабинет: `import { withTestCabinet } from "./helpers/n2-cabinet.mjs"`. Вызов `await withTestCabinet("services", async ({ id, email, password, inCabinet }) => { ... })`. `await inCabinet(async sql => ...)` запускает транзакцию с правами приложения. Для браузера: `authenticate(page, { email, password }, false)` из `tests/local.mjs`. Очистка своих таблиц и фото выполняется в finally.
- Локальные миграции: из web выполнить `npm run migrate:local`. Файлы n2 применяются по алфавиту, после старых схем. Своя миграция должна выдерживать повтор. Для таблиц с cabinet_id используйте RLS и политику `using (cabinet_id = glow.current_cabinet())` к glow_app. Межтабличные ссылки — с cabinet_id.
- Тесты: `npm run test:n2:<имя модуля>`, имена совпадают с файлами в таблице. `test:n2:core` — версия и обход таблиц. Общий `test:night2` включает core, services, stock2, schedule, retention, profit, dayplan, demo, existing и layout. Файлы suite демо и существующего интерфейса пишут G и E. Падающий или отсутствующий набор не считается проверенным.

## Заявки

Добавляйте в конец строку с буквой, точным путём, нужным изменением и способом проверки. YA отвечает под заявкой, сохраняя исходный текст.
K → YA (23.11, ночь): `web/features/tier/gate.tsx` — вместо своей `LockedCard` взять `ProLock` из `web/components/ui/cards.tsx`: `<ProLock title={features[feature].title} figure={metric.value.toLocaleString("ru-RU")} unit={metric.unit} text={metric.label} action={<ActionLink href="/cabinet/settings#version" variant="primary" size="sm" icon="sparkle">Открыть в Pro</ActionLink>} hint="Переключить можно в любой момент" />`. `web/features/tier/switch.tsx` — вместо `.seg` взять `TierSwitch` из `web/components/ui/tier.tsx` с `submit` и `disabled={pending}` внутри своей формы (`<form action={submit}><TierSwitch submit defaultValue={tier} disabled={pending} /></form>`); `tier.css` тогда не нужен. Образец — /ui-kit/screens/settings и /ui-kit/screens/pro. Проверка: typecheck, «Настройки → Версия» на 375 и 1440.
- YA → K: ProLock и TierSwitch подключены в рабочий кабинет. В tier.tsx переключатель перечисляет новые модули при выключенных флажках («Вернуть», прибыль, Советник). Нужен режим для рабочего экрана: разрешить передавать текущие подписи/пункты или компактный вариант без обещаний, эскиз оставить на демо. Компонент и текст — у K. После изменения подключу параметры. Проверка: в обычных настройках нет названий скрытых модулей.
