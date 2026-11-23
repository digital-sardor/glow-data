#!/bin/zsh
# Запуск одного потока Codex ночного плана ops/NIGHT2-PLAN.md.
# Использование: run-stream.sh <буква> <модель> <effort> ['условие ожидания (выражение zsh)']
# Поток перезапускается с места из файла статуса, пока там не появится «СТАТУС: ГОТОВО».
# Остановить все потоки: создать файл ops/night2/STOP.
cd /Users/sardormacbookpro/Desktop/ServiceSaaS || exit 1
L=$1; M=$2; E=$3; WAIT=$4
S=ops/night2/$L.md
LOG=web/tmp/night2/logs/$L.log
mkdir -p web/tmp/night2/logs
if [ -n "$WAIT" ]; then
  until eval "$WAIT" || [ -f ops/night2/STOP ] || [ -f ops/night2/GO-$L ]; do sleep 60; done
fi
for i in 1 2 3 4 5 6 7 8 9 10; do
  [ -f ops/night2/STOP ] && break
  head -1 "$S" 2>/dev/null | grep -q "СТАТУС: ГОТОВО" && break
  echo "=== запуск $i · $(date '+%d.%m %H:%M') · $M $E" >> "$LOG"
  print -r -- "Работаем в /Users/sardormacbookpro/Desktop/ServiceSaaS. Ты — поток $L ночного плана. Владелец спит, ты запущен без человека через codex exec: вопросов не задавай и не заканчивай, пока твой раздел не выполнен.

Прочитай AGENTS.md, затем целиком ops/NIGHT2-PLAN.md: общие правила, архитектуру, договорённости между модулями и свой раздел «$L». Посмотри ops/night2/board.md, если он уже есть.

Твой файл статуса — $S. Если он существует, продолжай с места, которое в нём записано (это запуск номер $i). Если нет — создай его с первой строкой «СТАТУС: В РАБОТЕ» и веди: что сделано, что решил сам, что не сделано. После каждой законченной части делай локальный коммит только своих путей. Когда часть А сделана и проверена, добавь отдельную строку «ЧАСТЬ А ГОТОВА». Когда раздел выполнен целиком — первая строка «СТАТУС: ГОТОВО».

Проверка перед каждым «готово»: npm run typecheck и свой тест из web/tests. Секреты из web/.env.local не печатай. Без git push и публикаций, облако не трогай. Отвечай и пиши статусы по-русски, простыми словами." | caffeinate -i codex exec -m "$M" -c model_reasoning_effort="\"$E\"" -C /Users/sardormacbookpro/Desktop/ServiceSaaS - >> "$LOG" 2>&1
  sleep 20
done
echo "=== поток $L остановлен · $(date '+%d.%m %H:%M') · $(head -1 "$S" 2>/dev/null)" >> "$LOG"
