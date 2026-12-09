// Снимки вставлены с одинарными кавычками: сборка заменяет <img src="data:image/webp…"> на фото лица.
// Издание 09 · «Чистовик» (ночь 10.12.2026): что изменилось, движение, атлас состояний, экраны iPhone и MacBook.
// Цифры образцов — из контрольного примера docs/domain.md: Дилноза, партия B, 1 000 000 сум из аванса.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const shot = (name) => {
  const file = join(here, '../assets/night', name + '.webp');
  return existsSync(file) ? `data:image/webp;base64,${readFileSync(file).toString('base64')}` : null;
};
const screens = [
  ['today', 'Сегодня', 'Срочное строкой-алертом, записи дня выше «Плана дня», одна navy-кнопка.'],
  ['appointment-open', 'Закрытие приёма', 'Прошлый визит и фото первыми, итог над «Завершить», без лишней «‹».'],
  ['client', 'Карточка клиента', 'Шапка без цветной плиты, вкладки сразу под ней и закреплены.'],
  ['clients', 'Клиенты', 'Четыре сегмента и «Ещё», подписанные виды, долг словом.'],
  ['finances', 'Финансы', 'Неполный период пунктиром, ряды без «ржавого», плитки без декоративных точек.'],
  ['admin', 'Панель сервиса', 'Панель разделов — бумага с линией, ⌘K — палитра с клавиатурой.'],
];

const changes = [
  ['Тёмная тема', 'синева h 271° (#101218 / #1b1e29)', 'графит #0E0E10 / #18181A', 'D-020: фото кожи без синевы'],
  ['Подложки статусов (тёмная)', 'color-mix in oklch → сиреневые', 'color-mix in oklab', 'зелёный, янтарный и красный различимы'],
  ['Карточка', 'линия + трёхслойная тень', 'линия, без тени', 'тень только у поднятого'],
  ['«Героические» плашки', 'градиент + тень + пунктир внутри', 'строка-алерт 64 px', 'одна фраза — одна строка'],
  ['Насыщенности', '12 значений', '500 / 600 / 650 / 700', 'ритм вместо случайности'],
  ['Межбуквенный', '17 значений', '−0.035 / −0.02 / −0.006 / +0.06 em', 'четыре роли'],
  ['Минимальный кегль', '10 px', '11 px', 'читаемость на телефоне'],
  ['Нажатие', '0.92 … 0.99', '.97 и .96 у значков', 'одна «пружина» под пальцем'],
  ['Ease-out', '(.22, 1, .36, 1)', '(.23, 1, .32, 1)', 'сильнее отклик в начале'],
  ['Лист снизу', 'пружина с перелётом, 320 мс', 'iOS (.32, .72, 0, 1), 360 мс', 'лист iOS не перелетает'],
  ['Нижняя панель', '97 % + размытие', 'сплошная поверхность + тень вверх', 'в Safari строки не просвечивают'],
  ['Шапка телефона', 'кегль 20–25 px, слова рвутся', '26 px, кнопки → значки 44', 'нет «Сегодн/я» на 320'],
  ['Панель админки', 'тёмная / синяя плита', 'бумага с линией', 'одна система поверхностей'],
];

const motion = [
  ['Нажатие', '120 мс', '--e-out', 'scale(.97), значки .96'],
  ['Наведение и цвет', '120 мс', 'ease', 'только при мыши'],
  ['Раскрытие, вкладка, меню', '200 мс', '--e-out', 'opacity + сдвиг 4–6 px'],
  ['Выход', '160 мс', '--e-out', 'всегда быстрее входа'],
  ['Лист снизу', '360 мс', '--e-sheet', 'тянется пальцем, порог 35 % или рывок'],
  ['Лесенка строк', '200 мс, шаг 30 мс', '--e-out', 'не больше 5 шагов'],
  ['График', '360–520 мс', '--e-out', 'линия рисуется, без застывшего кадра'],
  ['⌘K, Esc, стрелки', '0 мс', '—', 'с клавиатуры — без анимации'],
  ['Смена темы', '0 мс', '—', 'переходы гасятся на кадр'],
];

export default [
  {
    id: 'night-changes', group: 'Чистовик · издание 09', title: 'Что изменилось',
    lead: 'Канон прежний: бумага, чернила, один navy, Manrope, точные цифры. Изменилось исполнение — всё собрано из одной системы, а не из заплаток. Решение — D-058.',
    html: () => `<div class="spec"><div class="spec-scroll"><table><thead><tr><th>Что</th><th>Было</th><th>Стало</th><th>Зачем</th></tr></thead><tbody>
${changes.map(([a, b, c, d]) => `<tr><td>${a}</td><td><code>${b}</code></td><td><code>${c}</code></td><td>${d}</td></tr>`).join('')}
</tbody></table></div></div>
<p class="cap">Значения — в <code>web/components/ui/tokens.css</code> (блок «Чистовик») и в <code>docs/brand/glow-tokens.css</code>.</p>`,
  },
  {
    id: 'night-motion', group: 'Чистовик · издание 09', title: 'Движение',
    lead: 'Рабочий кабинет быстрый и тихий. Движение объясняет, откуда пришло и куда ушло. Только transform и opacity; при «уменьшить движение» — сразу.',
    html: () => `<div class="spec"><div class="spec-scroll"><table><thead><tr><th>Что</th><th>Время</th><th>Кривая</th><th>Как</th></tr></thead><tbody>
${motion.map(([a, b, c, d]) => `<tr><td>${a}</td><td>${b}</td><td><code>${c}</code></td><td>${d}</td></tr>`).join('')}
</tbody></table></div></div>
<div class="nt-motion" aria-hidden="true"><button class="nt-btn nt-primary nt-press" type="button" tabindex="-1">Завершить</button><span class="cap">Нажмите и держите: сжатие .97 за 120 мс, отпускание быстрее.</span></div>`,
  },
  {
    id: 'night-states', group: 'Чистовик · издание 09', title: 'Атлас состояний',
    lead: 'У каждого элемента шесть состояний: покой, наведение, нажатие, фокус, выключено, загрузка. Пустое, ошибка и успех — у каждого блока.',
    html: ({ lib }) => {
      const I = (n) => lib.ico(n);
      const states = ['Покой', 'Наведение', 'Нажатие', 'Фокус', 'Выключено', 'Загрузка'];
      const cls = ['', 'is-hover', 'is-press', 'is-focus', '', ''];
      return `<div class="nt-states">${states.map((s, i) => `<div><small>${s}</small>
  <span class="nt-btn nt-primary ${cls[i]}${i === 4 ? ' is-off' : ''}">${i === 5 ? '<i class="nt-spin"></i>Сохраняем…' : 'Завершить'}</span>
  <span class="nt-btn ${cls[i]}${i === 4 ? ' is-off' : ''}">Записать</span>
  <span class="nt-field ${i === 3 ? 'is-focus' : ''}${i === 4 ? ' is-off' : ''}">1 000 000 <em>сум</em></span></div>`).join('')}</div>
<div class="nt-row">
  <span class="nt-seg"><b>День</b><span>Неделя</span><span>Месяц</span></span>
  <span class="nt-chip">через 2 недели</span><span class="nt-chip is-on">${I('check')} через 3–4 недели</span><span class="nt-chip">точная дата</span>
</div>
<div class="nt-alerts">
  <div class="nt-alert" data-tone="warn"><i>${I('clock')}</i><p><b>Есть незакрытые приёмы</b><span>19 ноября · 11:00 · Дилноза</span></p><span class="nt-btn">Закрыть приём</span></div>
  <div class="nt-alert" data-tone="accent"><i>${I('advance')}</i><p><b>Останется аванса 1 000 000 сум</b><span>Из аванса 1 000 000 · партия B · 1 шприц</span></p></div>
  <div class="nt-alert" data-tone="bad"><i>${I('debt')}</i><p><b>Долг 300 000 сум</b><span>Визит 800 000 · получено 500 000</span></p><span class="nt-btn">Принять</span></div>
  <div class="nt-alert"><i>${I('today')}</i><p><b>Свободный день</b><span>Записей пока нет</span></p><span class="nt-btn">Записать</span></div>
  <div class="nt-toast">${I('success')} Приём завершён · из аванса 1 000 000 сум</div>
</div>
<p class="cap">Живые образцы со всеми состояниями — на витрине приложения <code>/ui-kit</code> (раздел «Основы Чистовика»).</p>`;
    },
  },
  {
    id: 'night-screens', group: 'Чистовик · издание 09', title: 'Экраны iPhone и MacBook',
    lead: 'iPhone 390 × 844 — главный экран косметолога у кушетки. MacBook Pro 16" (1728 × 990) — вечер, деньги и панель сервиса. Снимки сделаны с рабочей сборки на вымышленных данных демо-кабинета.',
    html: () => screens.map(([key, title, note]) => {
      const phone = shot(`${key}-390-light`), phoneDark = shot(`${key}-390-dark`), laptop = shot(`${key}-mbp16-light`);
      if (!phone && !laptop) return '';
      return `<div class="sub"><h3>${title}</h3><p class="cap">${note}</p></div>
<div class="nt-screens">${phone ? `<figure class="nt-phone"><img src='${phone}' alt='${title}, iPhone, светлая тема' loading='lazy'></figure>` : ''}${phoneDark ? `<figure class="nt-phone"><img src='${phoneDark}' alt='${title}, iPhone, тёмная тема' loading='lazy'></figure>` : ''}${laptop ? `<figure class="nt-laptop"><img src='${laptop}' alt='${title}, MacBook' loading='lazy'></figure>` : ''}</div>`;
    }).join(''),
  },
];
