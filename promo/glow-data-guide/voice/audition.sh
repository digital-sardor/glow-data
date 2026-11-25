#!/bin/bash
# Проба голосов: 4 голоса × 2 зерна × одна и та же пара фраз. Движок VoiceStudio возвращается в прежнее состояние.
set -u; API=http://127.0.0.1:3900; cd "$(dirname "$0")/audition"
TEXT="Это Глоу Дата — ваш рабочий кабинет косметолога. Откройте запись клиента прямо из расписания. Из аванса спишется один миллион двести тысяч сум, а остаток на складе посчитается сам."
declare -a IDS=(anna maria vera ilya)
declare -a MODELS=(qwen3-tts qwen3-tts voxcpm2 qwen3-tts)
declare -a INS=(
"Спокойный тёплый женский голос, около тридцати лет. Говорит дружелюбно и уверенно, как опытная коллега объясняет коллеге. Обычный разговорный темп, чёткая русская речь."
"Светлый приветливый женский голос, около двадцати пяти лет. Живая, бодрая подача ведущей обучающего ролика, улыбка в голосе. Обычный темп, чёткая русская речь."
"A calm, warm woman around thirty, friendly and clear, explaining things to a colleague at a natural conversational pace, native Russian speaker."
"Спокойный низкий мужской голос, около тридцати пяти лет. Говорит дружелюбно и ясно, без пафоса, как коллега объясняет коллеге. Обычный разговорный темп, чёткая русская речь."
)
for i in 0 1 2 3; do for s in 7 21; do
  f="${IDS[$i]}_s$s.wav"; [ -s "$f" ] && continue
  curl -s -X POST $API/engines/select -H 'Content-Type: application/json' -d "{\"family\":\"tts\",\"backend_id\":\"mlx-audio\",\"model_id\":\"${MODELS[$i]}\"}" >/dev/null
  curl -s -o "$f" -X POST $API/generate -F language=ru -F seed=$s -F effect_preset=raw -F "instruct=${INS[$i]}" -F "text=$TEXT"
  ffprobe -v error "$f" >/dev/null 2>&1 && echo "$f $(ffprobe -v error -show_entries format=duration -of csv=p=0 $f)" || { echo "$f FAILED $(head -c 200 $f)"; rm -f "$f"; }
done; done
python3 - <<'PY'
import json, subprocess
e=json.load(open('../engine_before.json'))
subprocess.run(['curl','-s','-X','POST','http://127.0.0.1:3900/engines/select','-H','Content-Type: application/json','-d',json.dumps({'family':'tts','backend_id':e['active'],'model_id':'voxcpm2' if 'VoxCPM2' in e['active_model'] else e['active_model']})],capture_output=True)
print('engine restored', e)
PY
echo ALL_DONE
