#!/bin/sh
# Копирует шумы из исходных наборов в audio/sfx/ (WAV 48 кГц). Источники только читаются.
# Файлы в git не лежат: лицензия Sonniss запрещает раздавать их как библиотеку (см. CREDITS.md).
set -e
cd "$(dirname "$0")/.."
S="${SONNISS:-$HOME/Desktop/Youtube Money/automation/assets/sfx/sonniss_gdc2026}"
P="${PIXABAY:-$HOME/.claude/skills/media-use/audio/assets/sfx}"
mkdir -p audio/sfx
conv() { ffmpeg -loglevel error -y -i "$1" -ar 48000 -ac 2 -c:a pcm_s16le "audio/sfx/$2.wav"; }
conv "$S/Misc/Interface Accept Glassy Snap.wav" snap
conv "$S/Misc/Interface Pop High Short.wav" pop
conv "$S/Misc/Woosh Sweep Slide Infographics Basic.wav" swipe
conv "$S/Misc/Ting Coins.wav" coins
conv "$S/UIClick/UIClick_UI Button Analog Vintage Double Click Neutral Dry Press 11_ESM_BG.wav" click2
conv "$S/UIMisc/UIMisc_Kalimba 3 Up_CB Sounddesign_APPlicable Sounds.wav" kalimba
conv "$S/Misc/Encyclopedia Glossy Page Turn Muted.wav" page
conv "$S/Misc/Button Arp Twinkle.wav" twinkle
conv "$S/Misc/Interface Plucks Happy.wav" plucks
conv "$S/Misc/Interface Percussion Snap.wav" psnap
conv "$S/MECHLtch/MECHLtch_Click Deep Mechanism Latch Button Nearfield Thunk 02_ESM_HDLM.wav" latch
for f in click click-soft key-press whoosh whoosh-short chime ping pop sparkle; do conv "$P/$f.mp3" "px-$f"; done
echo "audio/sfx: готово"
