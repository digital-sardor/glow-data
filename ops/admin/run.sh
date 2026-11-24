#!/bin/zsh
# Поток панели владельца в Codex. Использование: run.sh <буква> <модель> <effort> ['условие ожидания']
# Перезапускается с места из ops/admin/<буква>.md, пока там не «СТАТУС: ГОТОВО». Остановить: файл ops/admin/STOP.
cd /Users/sardormacbookpro/Desktop/ServiceSaaS || exit 1
L=$1; M=${2:-gpt-6.2-astra}; E=${3:-xhigh}; WAIT=$4
S=ops/admin/$L.md; LOG=web/tmp/admin/$L.log; mkdir -p web/tmp/admin
if [ -n "$WAIT" ]; then until eval "$WAIT" || [ -f ops/admin/STOP ] || [ -f ops/admin/GO-$L ]; do sleep 60; done; fi
for i in 1 2 3 4 5 6 7 8; do
  [ -f ops/admin/STOP ] && break
  head -1 "$S" 2>/dev/null | grep -q "СТАТУС: ГОТОВО" && break
  echo "=== запуск $i · $(date '+%d.%m %H:%M') · $M $E" >> "$LOG"
  print -r -- "Работаем в /Users/sardormacbookpro/Desktop/ServiceSaaS. Ты — поток $L: панель владельца сервиса Glow Data. Ты запущен без человека через codex exec: вопросов не задавай и не заканчивай, пока раздел не выполнен.

Прочитай AGENTS.md, затем целиком ops/admin/PLAN.md: зачем панель, главное правило (владелец не видит данные клиенток — закреплено ролью базы), состав, архитектуру и свой раздел «$L». Устройство проекта — ops/NIGHT2-PLAN.md (раздел «Архитектура») и ops/night2/REPORT.md. Параллельно работает поток ускорения (ops/perf/PLAN.md): файлы web/lib/session.ts, web/lib/db.ts, страницы web/app/cabinet/** и модули web/features/* не трогай, пока в ops/perf/O.md нет «СТАТУС: ГОТОВО»; до этого работай только в web/app/admin/**, web/features/admin/**, web/lib/admin-*.ts, infra/n3-admin.sql, web/tests/n3-admin-*.mjs, web/scripts/admin-*.mjs.

Файл статуса — $S. Если он есть, продолжай с записанного места (это запуск номер $i). Если нет — создай с первой строкой «СТАТУС: В РАБОТЕ» и веди: что сделано, что решил сам, что не сделано. После каждой законченной части: npm run typecheck, свои тесты, локальный коммит только своих путей. Когда раздел выполнен — первая строка «СТАТУС: ГОТОВО».

Сервер разработки на 3000 не останавливай; порты 3100 и 3200 заняты другими. Секреты из web/.env.local и infra/.env.local не печатай. Все люди и данные вымышленные. Без git push и публикаций, облако не трогай. Статус пиши по-русски, простыми словами." | caffeinate -i codex exec -m "$M" -c model_reasoning_effort="\"$E\"" -C /Users/sardormacbookpro/Desktop/ServiceSaaS - >> "$LOG" 2>&1
  sleep 20
done
echo "=== поток $L остановлен · $(date '+%d.%m %H:%M') · $(head -1 "$S" 2>/dev/null)" >> "$LOG"
