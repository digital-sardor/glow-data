# Glow Data — промо-ролик и ролик «Как пользоваться»

Два файла: `renders/glow-data-promo-16x9.mp4` (1920×1080) и `renders/glow-data-promo-9x16.mp4` (1080×1920). Оба идут 57,6 секунды, 30 кадров в секунду.

Второй ролик «Как пользоваться» (один рабочий день по шагам): `renders/glow-data-howto-16x9.mp4` и `renders/glow-data-howto-9x16.mp4`, 36,0 секунды. Он собирается из сцен промо, поэтому сначала собирается промо. Папка `renders/` в git не попадает: после клонирования ролики нужно собрать заново.

## Где что менять
| Что | Файл |
|---|---|
| Все надписи, призыв и контакт | `src/copy.mjs` |
| Контакт в финале (ник, ссылка, телефон) | `src/copy.mjs` → `CTA.contact`. Если он пустой, строка контакта не показывается |
| Цифры, имена, лица | `tools/film_data.mjs` читает `docs/demo-data` и пишет `src/data.json`; руками числа не правятся |
| Время сцен и шумов | `src/timing.mjs` |
| Движение | `src/lib.js` (общие приёмы) и `src/acts/*.js` по актам, `src/acts/main.js` собирает шкалу |
| Раскладка и цвета | `src/film.css` (`.fmt-h` — горизонталь, `.fmt-v` — вертикаль) |
| Разметка сцен | `src/markup.html` |
| Музыка и сведение | `audio/make_audio.py` |
| Ролик «Как пользоваться»: куски, плашки шагов, свои надписи | `src/howto.mjs`, сборка — `build-howto.mjs`, звук — `audio/make_howto_audio.py` |

## Как пересобрать
Нужны Node 20+, Python 3 с numpy и scipy, ffmpeg и Chrome.

```bash
cd promo/glow-data-launch
```

0. Шумы и звуковая дорожка в git не лежат: лицензия Sonniss запрещает раздавать сами файлы. После клонирования скопируйте шумы из исходных наборов (пути внутри скрипта):
```bash
sh tools/fetch_sfx.sh
```
1. Данные из демо-кабинета (нужно, только если менялся `docs/demo-data`):
```bash
node tools/film_data.mjs
```
2. Собрать страницы обоих форматов (`build/16x9`, `build/9x16`) и `audio/cues.json`:
```bash
node build.mjs
```
3. Звук. После клонирования он нужен обязательно, потом — когда менялись `src/timing.mjs` или музыка. Результат — `assets/audio/soundtrack.wav`, около −14 LUFS:
```bash
python3 audio/make_audio.py && node build.mjs
```
4. Проверить надписи (длительность, запрещённые слова, суммы целиком):
```bash
node tools/check_copy.mjs
```
5. Рендер:
```bash
cd build/16x9 && npx -y hyperframes@0.9.85 render --quality delivery -o ../../renders/glow-data-promo-16x9.mp4
```
```bash
cd build/9x16 && npx -y hyperframes@0.9.85 render --quality delivery -o ../../renders/glow-data-promo-9x16.mp4
```
5а. Ролик «Как пользоваться». Куски промо и плашки шагов — `src/howto.mjs`. Собрать страницы (`build/howto-16x9`, `build/howto-9x16`), нарезать звук из дорожки промо и собрать ещё раз, чтобы звук попал в страницы:
```bash
node build.mjs && node build-howto.mjs && python3 audio/make_howto_audio.py && node build-howto.mjs
```
```bash
cd build/howto-16x9 && npx -y hyperframes@0.9.85 render --quality delivery -o ../../renders/glow-data-howto-16x9.mp4
```
```bash
cd build/howto-9x16 && npx -y hyperframes@0.9.85 render --quality delivery -o ../../renders/glow-data-howto-9x16.mp4
```
6. Листы кадров и замеры звука для проверки:
```bash
python3 tools/sheets.py frames renders/glow-data-promo-16x9.mp4 checks/frames-16x9
```
```bash
python3 tools/audio_report.py renders/glow-data-promo-16x9.mp4 checks/audio.md
```

Смотреть ролик в живом предпросмотре: `cd build/16x9 && npx -y hyperframes@0.9.85 preview`.

## Папки
- `src/` — исходники. Правки вносятся здесь, `build/` пересобирается.
- `assets/` — шрифт, GSAP, картинки, готовая звуковая дорожка.
- `audio/` — синтез музыки, шумы (`sfx/`), промежуточные дорожки (`out/`, в git не попадает).
- `checks/` — рабочие снимки и журналы (в git не попадают).
- `review/` — раскладка по времени и ответы критиков по кругам.
- `archive/v1/` — исходники первой версии.
- `REPORT.md` — отчёт: оценки критиков по кругам, что менялось, вопросы владельцу, что не проверено.
- `PLAN-v2.md` — замысел второй версии.
- `CREDITS.md` — источники и лицензии.
