# Источники и лицензии

## Музыка
Своя. Написана кодом в `audio/make_audio.py` (синтез на numpy и scipy, без чужих сэмплов и без нейросетей). Чужих прав на неё нет, в рекламе использовать можно.

## Шумы
Копии лежат в `audio/sfx/`, переведены в WAV 48 кГц. Оригиналы не менялись и остались на месте.

### Sonniss — GDC 2026 Game Audio Bundle
Лицензия: https://sonniss.com/gdc-bundle-license/. Разрешено коммерческое использование в видео без указания автора. Запрещено перепродавать и раздавать сами файлы как звуковую библиотеку и обучать на них нейросети.
Откуда взяты: `Youtube Money/automation/assets/sfx/sonniss_gdc2026/` (только чтение).

| В проекте | Оригинал |
|---|---|
| snap.wav | Misc/Interface Accept Glassy Snap.wav |
| pop.wav | Misc/Interface Pop High Short.wav |
| swipe.wav | Misc/Woosh Sweep Slide Infographics Basic.wav |
| coins.wav | Misc/Ting Coins.wav |
| click.wav | UIClick/UIClick_UI Button Analog Vintage Double Click Neutral Dry Press 11_ESM_BG.wav |
| kalimba.wav | UIMisc/UIMisc_Kalimba 3 Up_CB Sounddesign_APPlicable Sounds.wav |
| page.wav | Misc/Encyclopedia Glossy Page Turn Muted.wav |
| cut.wav | Misc/Impact Cut Sweep.wav |
| twinkle.wav | Misc/Button Arp Twinkle.wav |
| plucks.wav | Misc/Interface Plucks Happy.wav |
| readout.wav | Misc/Readout Thin Long.wav |
| psnap.wav | Misc/Interface Percussion Snap.wav |
| latch.wav | MECHLtch/MECHLtch_Click Deep Mechanism Latch Button Nearfield Thunk 02_ESM_HDLM.wav |
| paper.wav | Misc/A4 Printing Paper Rattle Page Turn Tail.wav |
| arpdown.wav | Misc/Interface Arp Reveal Down Long.wav (скопирован, в ролике не звучит) |

Затвор камеры собран из двух звуков, click.wav и latch.wav: готового затвора с проверенной лицензией в наборах не нашлось.

### Pixabay
Лицензия: Pixabay Content License, https://pixabay.com/service/license-summary/. Разрешено коммерческое использование и использование в производных работах без указания автора.
Откуда взяты: набор скилла media-use (`~/.claude/skills/media-use/audio/assets/sfx/`).

| В проекте | Оригинал |
|---|---|
| px-whoosh.wav | whoosh.mp3 |
| px-whoosh-short.wav | whoosh-short.mp3 |
| px-impact-bass-1.wav | impact-bass-1.mp3 |
| px-sparkle.wav | sparkle.mp3 |
| px-click-soft.wav | click-soft.mp3 |
| px-riser.wav | riser.mp3 (скопирован, в ролике не звучит: подъём теперь синтезирован) |
| px-chime.wav | chime.mp3 |

Удар на вспышке и на «+7 000 000», подъём перед вспышкой и закрывающий аккорд финала (`synth:hit`, `synth:riser`, `synth:close` в `src/timing.mjs`) синтезированы скриптом `audio/make_audio.py`, как и вся музыка.

Набор `motion-video-director/sound-effects` не использовался: лицензия на него нигде не записана.

## Шрифт
Manrope, лицензия SIL Open Font License 1.1. Файл взят из `web/app/fonts/`.

## Анимация
GSAP 3 (`assets/js/gsap.min.js`), стандартная лицензия GreenSock: бесплатно, в том числе для коммерческих проектов.

## Лица и данные
Лица `assets/img/` сгенерированы нейросетью (Google Flow, Nano Banana) и взяты из `docs/demo-data/photos/` (в том числе face-01 и face-06 — «до» и «после»). Настоящих людей на снимках нет.

## Зерно
`assets/img/grain.png` — шум, сгенерированный скриптом проекта.
Имена, суммы, даты и препараты взяты из вымышленного демо-кабинета `docs/demo-data/`.
