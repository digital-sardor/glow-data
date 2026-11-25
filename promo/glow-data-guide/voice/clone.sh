#!/bin/bash
# Клон каждого голоса-образца движком VoxCPM2: так звучал бы весь фильм. Движок возвращается в прежнее состояние.
set -u; API=http://127.0.0.1:3900; cd "$(dirname "$0")"
REFTXT="Это Глоу Дата — ваш рабочий кабинет косметолога. Откройте запись клиента прямо из расписания. Из аванса спишется один миллион двести тысяч сум, а остаток на складе посчитается сам."
TEXT="${TEXT:-Откройте запись клиента прямо из расписания и сделайте фото «до». Из аванса спишется один миллион двести тысяч сум, а остаток на складе посчитается сам.}"
OUT=${OUT:-clone}; mkdir -p $OUT
for v in ${VOICES:-anna maria vera ilya}; do for s in ${SEEDS:-7 21}; do
  f="$OUT/${v}_s$s.wav"; [ -s "$f" ] && continue
  RT="$REFTXT"; [ "$v" = ilya ] && RT="Это Глоу Дата — ваш рабочий кабинет косметолога. Откройте запись клиента прямо из расписания. Из аванса спишется один миллион двести тысяч сум"
  curl -s -X POST $API/engines/select -H 'Content-Type: application/json' -d '{"family":"tts","backend_id":"mlx-audio","model_id":"voxcpm2"}' >/dev/null
  curl -s -o "$f" -X POST $API/generate -F "ref_audio=@refs/$v.wav" -F "ref_text=$RT" -F language=ru -F seed=$s -F effect_preset=raw -F "text=$TEXT"
  ffprobe -v error "$f" >/dev/null 2>&1 && echo "$f $(ffprobe -v error -show_entries format=duration -of csv=p=0 $f)" || { echo "$f FAILED $(head -c 200 $f)"; rm -f "$f"; }
done; done
echo ALL_DONE
