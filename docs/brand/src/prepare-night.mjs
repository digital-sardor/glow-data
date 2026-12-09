// Готовит снимки экранов для главы «Чистовик» (издание 09): первые экраны iPhone 390 и MacBook 16"
// из съёмки ночи 10.12 → docs/brand/src/assets/night/*.webp. Запуск: node docs/brand/src/prepare-night.mjs
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, '../../../web/package.json'));
const sharp = require('sharp');
const night = join(here, '../../../ops/night-design-2026-12-10');
const from = existsSync(join(night, 'after/today')) ? join(night, 'after') : join(night, 'after-1');
const out = join(here, 'assets/night');
mkdirSync(out, { recursive: true });

export const shots = [
  ['today', 'Сегодня'], ['client', 'Карточка клиента'], ['appointment-open', 'Закрытие приёма'],
  ['finances', 'Финансы'], ['clients', 'Клиенты'], ['admin', 'Панель сервиса'],
];
for (const [key] of shots) {
  for (const [device, width] of [['390-light', 360], ['390-dark', 360], ['mbp16-light', 900], ['mbp16-dark', 900]]) {
    const src = join(from, key, `${device}-chromium-fold.jpg`);
    if (!existsSync(src)) continue;
    await sharp(src).resize({ width }).webp({ quality: 68 }).toFile(join(out, `${key}-${device}.webp`));
  }
}
console.log('Снимки главы «Чистовик» из ' + from);
