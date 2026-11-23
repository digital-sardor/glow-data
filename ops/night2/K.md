СТАТУС: В РАБОТЕ

Поток K — Кит (UI kit v9 и новые экраны). Claude Opus 5.5. Старт 23.11, ночь.

## Где смотреть
- Витрина эскизов: `http://127.0.0.1:3000/ui-kit/screens` (только `npm run dev`). Каждый эскиз: `/ui-kit/screens/<ключ>`, тёмная тема — `?theme=dark`.
- Компоненты v9: `web/components/ui/` (файлы ниже), стили — `web/components/ui/v9.css` (подключается самими компонентами).
- Данные эскизов: `web/app/ui-kit/screens/data.ts` — всё считается из `docs/demo-data/demo-cabinet.json`, выдуманных чисел нет.

## Эскизы (по ним потоки собирают экраны)
(строки `ЭСКИЗ ГОТОВ` появляются по мере готовности; адрес — `/ui-kit/screens/<ключ>`, код эскиза — образец разметки)
ЭСКИЗ ГОТОВ: Услуги (прайс) — /ui-kit/screens/services, `web/app/ui-kit/screens/sketches-a.tsx` → ServicesSketch; классы `.price-list`, `.price-row`, `.price-name`, `.price-extra`, `.price-cost` (v9.css), `PageHeader`, `Section`
ЭСКИЗ ГОТОВ: Паспорт услуги — /ui-kit/screens/passport, sketches-a.tsx → PassportSketch; `QtyInput` (quantity.tsx) для нормы, `KpiTile` (cards.tsx) в `<dl className="kpis kpis-2">`, `MoneyInput`, `Input`, `.switch-row`
ЭСКИЗ ГОТОВ: Настройки и версия — /ui-kit/screens/settings, sketches-a.tsx → SettingsSketch; строки `.list` + `.lrow` с `.icon-tile` (data-tone="warn" для незаполненного), `TierSwitch` (tier.tsx)
ЭСКИЗ ГОТОВ: График, ёмкость, потолок, «какой день кормит» — /ui-kit/screens/schedule, sketches-a.tsx → ScheduleSketch; `WorkdayPicker` (schedule-pick.tsx), `Meter` (meters.tsx), `ValueBars` (charts.tsx), `Empty` для цены рабочего дня без аренды
ЭСКИЗ ГОТОВ: Неделя и месяц на «Сегодня» — /ui-kit/screens/week, sketches-a.tsx → WeekSketch; `WeekGrid`, `MonthLoad` (week.tsx), `.seg` День / Неделя / Месяц
ЭСКИЗ ГОТОВ: Приём — повтор прошлого, дробный расход, таймер, следующий визит — /ui-kit/screens/visit, sketches-b.tsx → VisitSketch; `.now-facts` для «как в прошлый раз», `QtyInput` с `max` из партии, `ProcedureTimer` (timer.tsx), `SlotPicker` (schedule-pick.tsx)
ЭСКИЗ ГОТОВ: Вернуть — /ui-kit/screens/return, sketches-b.tsx → ReturnSketch; `.chips` по причинам, `Section` на каждую причину, `ActionList` + `ActionItem` (cards.tsx) с суммой и кнопками «Написать» / «Через неделю», `Empty` для итогов
ЭСКИЗ ГОТОВ: Лист «Написать» — /ui-kit/screens/message, sketches-b.tsx → MessageSketch; `MessageComposer` (message.tsx): шаблоны, правка текста, кнопка открывает WhatsApp / Telegram / SMS — система сама ничего не шлёт (D-047)
ЭСКИЗ ГОТОВ: Расходы, прибыль, цель, доход в час, «что если» — /ui-kit/screens/profit, sketches-b.tsx → ProfitSketch; `KpiTile` ×5, `Meter` с `target` для цели, `.list`/`.lrow` расходов, `ValueBars`, `ActionList` для «что если»
ЭСКИЗ ГОТОВ: «Сегодня» — «Сейчас», «План дня», лента и счётчик дня — /ui-kit/screens/today, sketches-c.tsx → TodaySketch; `NowCard` (cards.tsx), `ActionList`/`ActionItem`, `DayTimeline` (week.tsx), `Meter` для счётчика
ЭСКИЗ ГОТОВ: Закрыть день — /ui-kit/screens/closeday, sketches-c.tsx → CloseDaySketch; `CloseDayList` (close-day.tsx) → `SuccessMark` «Всё закрыто. Вечер ваш.», `KpiTile` в `.kpis.kpis-2`
ЭСКИЗ ГОТОВ: Пульс и Советник — /ui-kit/screens/advice, sketches-c.tsx → AdvisorSketch; `KpiTile` ×5 в `.kpis`, `.advice-strip` + `AdviceCard` (одна мысль — одно действие, источник цифры внизу)
ЭСКИЗ ГОТОВ: Закрытая карточка Pro и переключатель версии — /ui-kit/screens/pro (базовая версия «Сегодня») и /ui-kit/screens/settings; `ProLock` (cards.tsx) с настоящей цифрой кабинета, `TierSwitch` (tier.tsx)

## Страж вёрстки
- Файл `web/tests/n2-layout.mjs`. Запуск из `web/` при работающем `npm run dev`: `npm run test:n2:layout`. Входит в `test:night2`.
- Что проверяет на каждом экране, на 375, 440, 768 и 1440, в светлой и тёмной теме: нет прокрутки вбок; текст не обрезан многоточием, числом строк или краем блока и не уходит за экран; текст не наезжает на текст; кнопки и ссылки не наезжают и стоят не ближе 8px; цель нажатия от 44px (на 1440 с мышью — от 32px); контраст текста от 4,5 (крупный текст — от 3).
- Экраны: все эскизы со страницы `/ui-kit/screens` и разделы демо-кабинета (вход по `DEMO_CABINET_EMAIL` / `DEMO_CABINET_PASSWORD` из `.env.local`; страницы только открываются, ничего не нажимается). Новые адреса модулей (`/cabinet/retention`, `/cabinet/services` и т. п.) подхватываются сами, когда начинают открываться.
- Быстрый прогон одного экрана: `N2_LAYOUT_PATHS=/ui-kit/screens/today N2_LAYOUT_WIDTHS=375 npm run test:n2:layout`. Снимки: `N2_LAYOUT_SHOTS=<папка>`. Без кабинета: `N2_LAYOUT_CABINET=0`.
- Сознательное исключение — атрибут `data-layout-ok` на элементе, с причиной в коде рядом. Сейчас таких нет.
- Не считаются нарушением: строки списка, разделённые линией (`ul`, `.list`, `.price-list`); составной переключатель (`.seg`, вкладки, нижняя панель, полоса дней недели) и календарная сетка; кнопка внутри поля (календарь у даты); текстовая ссылка внутри абзаца; подпись только для чтения с экрана.

## Решил сам
- День для «Сейчас», «Плана дня», «Закрыть день» и ленты дня — сценарный день демо-кабинета, четверг 19.11, 11:30 (`meta.scenarioDay`, приём Дилнозы из контрольного примера). Остальные эскизы — на «сегодня» демо-кабинета, 23.11.
- Расходов и аренды в демо-кабинете пока нет (их добавит поток G). Эскиз расходов показывает настоящие закупки партий, аренда — пустым состоянием с действием. Когда в `demo-cabinet.json` появится `expenses`, эскиз возьмёт их сам.
- «План дня» не зовёт клиенток, которые и так записаны на этот день (Дилноза не попадает в «Написать» в день своего приёма).
- Советник показывает подсказку про партию, только если срок годности ближе 60 дней; иначе — подсказку про долю визитов из аванса.
- Плитки показателей (`KpiTile`) в тесноте показывают короткую сумму с округлением, как плитки «Финансов» («959,2 тыс сум»); полная сумма — когда помещается.
- Страж требует 44px на ширинах до 1024 (касание) и 32px на 1440 (мышь): на ноутбуке маленькие кнопки `btn-sm` по 32px — принятый размер кита, на телефоне они и так вырастают до 44px.
- Контраст крупного текста (от 24px или 18,7px жирного) — от 3, как в WCAG; обычного — от 4,5.
- Полоса дней недели в «Рабочих днях» на узком телефоне — один сегментный переключатель без зазоров: семь кнопок по 44px с зазором 8px не помещаются в 375.
- Зазоры кита подняты до 8px: чипы (`.chips`), чипы количества, шаги таймера, стрелки недели на «Сегодня». Кнопка календаря в поле даты — 44px.
- График в эскизе — из настоящих визитов: дни недели, в которые были приёмы, и самые ранние и поздние часы.

## Ход работы
- [x] Компоненты v9 (первая партия): week.tsx, schedule-pick.tsx, quantity.tsx, cards.tsx, meters.tsx, message.tsx, timer.tsx, close-day.tsx, tier.tsx, v9.css
- [x] Эскизы: 13 экранов, телефон 375 и ноутбук 1440, светлая и тёмная темы
- [x] Страж вёрстки `web/tests/n2-layout.mjs` (эскизы: 104 страницы, 0 замечаний)
- [ ] Порядок в ките
- [ ] Проход по собранным экранам и флажки `ready`
- [ ] Два круга критиков
- [ ] `docs/brand/v9-changes.md`
