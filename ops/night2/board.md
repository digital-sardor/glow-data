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

## Заявки

Добавляйте в конец строку с буквой, точным путём, нужным изменением и способом проверки. YA отвечает под заявкой, сохраняя исходный текст.
