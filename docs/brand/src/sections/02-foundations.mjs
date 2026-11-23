// Основы: цвет, контраст, типографика, деньги и даты, сетка, глубина, пиктограммы, движение.
import rules from '../parts/rules.mjs';
const sw = (v, name, note) => `<div class="swatch"><div class="swatch-c" style="background:var(--${v})"></div><div class="swatch-t"><b>${name}</b><span>${note}</span></div></div>`;

export default [
  {
    id: 'color', group: 'Основы', title: 'Цвет и темы',
    lead: 'Бумага и чернила, один насыщенный navy и три цвета состояний. Светлая тема открывается первой. Тёмная — нейтральный графит без синевы, чтобы фото кожи выглядели так же, как при свете.',
    html: ({ tokens, lib }) => {
      const pane = (t) => {
        const v = tokens[t];
        const row = (keys) => `<div class="sw-row">${keys.map((k) => `<div style="background:${v[k]}"><span style="color:${lib.contrast(v[k], '#FFFFFF') >= lib.contrast(v[k], '#121212') ? '#FFFFFF' : '#121212'}">${v[k]}</span></div>`).join('')}</div>`;
        return `<div data-theme="${t}"><span class="duo-tag">${t === 'light' ? 'Светлая · по умолчанию' : 'Тёмная · графит'}</span>
<div class="pal-title">Поверхности: фон · карточка · подложка · нажатие</div>${row(['bg', 'surface', 'surface-2', 'surface-3'])}
<div class="pal-title">Чернила: текст · второй · подпись · неактивно</div>${row(['ink', 'ink-2', 'ink-3', 'ink-4'])}
<div class="pal-title">Акцент: заливка · нажатие · текст · подложка</div>${row(['accent', 'accent-press', 'accent-ink', 'accent-soft'])}
<div class="pal-title">Состояния: хорошо · внимание · плохо</div>${row(['good', 'warn', 'bad'])}${row(['good-soft', 'warn-soft', 'bad-soft'])}</div>`;
      };
      return `<div class="duo">${pane('light')}${pane('dark')}</div>
<div class="sub"><h3>Роли цвета</h3><p>Компоненты читают только смысловые имена. Сырой цвет в экране — ошибка.</p></div>
<div class="sw-grid">
${sw('bg', 'bg', 'Фон приложения')}${sw('surface', 'surface', 'Карточки, поля, листы')}${sw('surface-2', 'surface-2', 'Шапка таблицы, сцена')}${sw('line', 'line', 'Границы и разделители')}
${sw('ink', 'ink', 'Главный текст, цифры')}${sw('ink-2', 'ink-2', 'Вторичный текст')}${sw('ink-3', 'ink-3', 'Подписи, единицы')}${sw('accent', 'accent', 'Главное действие')}
${sw('accent-soft', 'accent-soft', 'Выбранное, текущее')}${sw('good', 'good', 'Оплачено, готово')}${sw('warn', 'warn', 'Срок, внимание')}${sw('bad', 'bad', 'Долг, ошибка, возврат')}
</div>
<div class="sub"><h3>Ряды данных</h3><p>Шесть цветов в постоянном порядке. Цвет закреплён за сущностью, а не за местом в списке. Седьмая и дальше уходят в «Остальное».</p></div>
<div class="duo">${['light', 'dark'].map((t) => `<div data-theme="${t}"><span class="duo-tag">${t === 'light' ? 'Светлая' : 'Тёмная'}</span><div class="series-demo">${[72, 100, 54, 86, 40, 64].map((h, i) => `<i style="--c:var(--s${i + 1});--h:${h}%"></i>`).join('')}<i style="--c:var(--s-other);--h:28%"></i></div><div class="cc-legend" style="margin:12px 0 0">${['Ряд 1', 'Ряд 2', 'Ряд 3', 'Ряд 4', 'Ряд 5', 'Ряд 6', 'Остальное'].map((n, i) => `<span class="key" style="--c:var(--${i < 6 ? 's' + (i + 1) : 's-other'})"><i></i>${n}</span>`).join('')}</div>
<div class="pal-title">Шкала величины: один оттенок, от светлого к тёмному</div><div class="sw-row">${[1, 2, 3, 4, 5, 6].map((n) => `<div style="background:var(--seq-${n});height:28px"></div>`).join('')}</div></div>`).join('')}</div>
<p class="cap">Палитра рядов проверена скриптом на различимость при нарушениях цветового зрения и на контраст с поверхностью в обеих темах: худшая соседняя пара — ΔE 21 (светлая) и 19 (тёмная) при норме не ниже 8.</p>`;
    },
  },
  {
    id: 'contrast', group: 'Основы', title: 'Карта контраста',
    lead: 'Числа посчитаны по формуле WCAG из тех же значений, что стоят в токенах. Текст — не ниже 4,5 : 1, крупные цифры и графика — не ниже 3 : 1.',
    html: ({ tokens, lib: { contrast } }) => {
      const pairs = [
        ['ink', 'surface', 'Главный текст на карточке', 4.5], ['ink', 'bg', 'Главный текст на фоне', 4.5], ['ink-2', 'surface', 'Вторичный текст', 4.5],
        ['ink-3', 'surface', 'Подписи и единицы', 4.5], ['ink-3', 'surface-2', 'Подпись на подложке', 4.5], ['on-accent', 'accent', 'Текст на главной кнопке', 4.5],
        ['on-accent', 'accent-press', 'Текст на нажатой кнопке', 4.5], ['accent-ink', 'surface', 'Синий текст и ссылки', 4.5], ['accent-ink', 'accent-soft', 'Синий текст на подложке', 4.5],
        ['good', 'good-soft', 'Метка «оплачено»', 4.5], ['warn', 'warn-soft', 'Метка «внимание»', 4.5], ['bad', 'bad-soft', 'Метка «долг»', 4.5], ['bad', 'surface', 'Отрицательная сумма', 4.5],
        ['field-line', 'surface', 'Граница поля и флажка', 3], ['focus', 'surface', 'Кольцо фокуса', 3],
        ['s1', 'surface', 'Ряд 1 на графике', 3], ['s2', 'surface', 'Ряд 2', 3], ['s3', 'surface', 'Ряд 3', 3], ['s4', 'surface', 'Ряд 4', 3], ['s5', 'surface', 'Ряд 5', 3], ['s6', 'surface', 'Ряд 6', 3],
      ];
      const cell = (t, a, b, need) => {
        const r = contrast(tokens[t][a], tokens[t][b]);
        const cls = r >= 7 ? 'ratio-aaa' : r >= need ? 'ratio-aa' : 'ratio-ui';
        return `<td><span class="chip-ex" data-theme="${t}" style="background:${tokens[t][b]};color:${tokens[t][a]};border-color:${a === 'field-line' ? tokens[t][a] : 'transparent'}">${a.startsWith('s') && a.length === 2 ? '●●●' : a === 'field-line' || a === 'focus' ? '' : 'Аа 123'}</span></td><td class="r"><span class="ratio ${cls}">${r.toFixed(1).replace('.', ',')}</span></td>`;
      };
      const low = [];
      for (const t of ['light', 'dark']) for (const [a, b, l, need] of pairs) if (contrast(tokens[t][a], tokens[t][b]) < need) low.push(`${l} (${t === 'light' ? 'светлая' : 'тёмная'})`);
      return `<div class="spec"><div class="spec-scroll"><table>
<thead><tr><th>Пара</th><th>Токены</th><th>Светлая</th><th class="r">Отношение</th><th>Тёмная</th><th class="r">Отношение</th><th class="r">Нужно</th></tr></thead>
<tbody>${pairs.map(([a, b, l, need]) => `<tr><td>${l}</td><td><code>${a} / ${b}</code></td>${cell('light', a, b, need)}${cell('dark', a, b, need)}<td class="r">${String(need).replace('.', ',')}</td></tr>`).join('')}</tbody></table></div></div>
<p class="cap">${low.length ? 'Ниже порога: ' + low.join('; ') + '. Эти пары сопровождаются подписью или таблицей.' : 'Все пары проходят свой порог в обеих темах.'}</p>`;
    },
  },
  {
    id: 'type', group: 'Основы', title: 'Типографика',
    lead: 'Один шрифт — Manrope (D-020). Иерархию держат размер, насыщенность и плотность набора. Цифры везде табличные: разряды стоят друг под другом.',
    html: ({ d, lib: { num } }) => `
<div class="stage stage-plain"><div class="weights">${[[500, 'Текст'], [600, 'Подписи, кнопки'], [650, 'Заголовки'], [700, 'Цифры, знак']].map(([w, l]) => `<span style="font-weight:${w}">Курс процедур<small>${w} · ${l}</small></span>`).join('')}</div></div>
<div style="margin-top:24px">
${[
    ['Обложка', 'clamp 52–136 px · 700 · −0,078em · 0,88', 'font-size:clamp(3rem,7vw,5.5rem);font-weight:700;letter-spacing:-.078em;line-height:.9', 'Glow Data'],
    ['Заголовок главы', 'clamp 32–52 px · 650 · −0,04em · 1,04', 'font-size:var(--t-display);font-weight:650;letter-spacing:-.04em;line-height:1.04', 'Закрытие приёма'],
    ['Заголовок экрана', '26–34 px · 650 · −0,028em', 'font-size:var(--t-h1);font-weight:650;letter-spacing:-.028em', 'Сегодня, 19 ноября'],
    ['Заголовок блока', '22 px · 650', 'font-size:var(--t-h2);font-weight:650;letter-spacing:-.028em', 'Детали визита'],
    ['Крупное число', '36–52 px · 700 · −0,045em', 'font-size:var(--t-num-xl);font-weight:700;letter-spacing:-.045em;line-height:1.1', `${num(d.dilnoza.balanceAfter)} <span style="font-size:.36em;font-weight:600;color:var(--ink-3);letter-spacing:0">сум</span>`],
    ['Основной текст', '15 px · 500 · 1,55', 'font-size:var(--t-body);max-width:62ch', 'Перед процедурой специалист видит прошлый визит: препарат, партию и фото. После — остаток аванса и следующий шаг.'],
    ['Мелкий текст', '13 px · 550', 'font-size:var(--t-sm);font-weight:550;color:var(--ink-2)', 'Биоревитализация · третья процедура из четырёх'],
    ['Подпись', '12 px · 600', 'font-size:var(--t-xs);font-weight:600;color:var(--ink-3)', 'Остаток аванса после визита'],
    ['Микро-метка', '11 px · 700 · прописные · +0,08em', 'font-size:var(--t-micro);font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3)', 'Партия · серия · срок'],
  ].map(([n, s, st, tx]) => `<div class="tspec"><small><b>${n}</b>${s}</small><div style="${st}">${tx}</div></div>`).join('')}
</div>
<div class="sub"><h3>Табличные цифры</h3><p>Суммы выравниваются по правому краю, разряд под разрядом. Единица меньше и тише числа.</p></div>
<div class="g2">
  <div class="dd dd-yes"><div class="dd-body"><div class="num-grid">${d.dilnoza.months.map((m) => `<span>${num(m.revenue)}</span>`).join('')}<span style="border-top:1px solid var(--line-strong)">${num(d.dilnoza.months.reduce((n, m) => n + m.revenue, 0))}</span></div></div><div class="dd-note"><svg class="i" aria-hidden="true"><use href="#i-check"/></svg>Табличные цифры, правый край, тонкий пробел между разрядами</div></div>
  <div class="dd dd-no"><div class="dd-body"><div class="num-grid" style="font-variant-numeric:proportional-nums;font-feature-settings:'tnum' 0;text-align:left">${d.dilnoza.months.map((m) => `<span>${m.revenue}</span>`).join('')}<span>${d.dilnoza.months.reduce((n, m) => n + m.revenue, 0)}</span></div></div><div class="dd-note"><svg class="i" aria-hidden="true"><use href="#i-close"/></svg>Без разрядов и выравнивания: сумму не прочитать с первого взгляда</div></div>
</div>`,
  },
  {
    id: 'money', group: 'Основы', title: 'Деньги и даты',
    lead: 'Суммы хранятся и показываются целыми числами в сумах. Правила записи одни для карточки, таблицы, графика и сообщения.',
    html: ({ d, lib: { money, dm, range, short, rounded } }) => {
      const p4 = d.dilnoza.plan.steps[3];
      return `<div class="spec"><div class="spec-scroll"><table>
<thead><tr><th>Что</th><th>Как выглядит</th><th>Правило</th></tr></thead>
<tbody>
<tr><td>Сумма</td><td>${money(1000000)}</td><td>Разряды через неразрывный пробел, «сум» после числа, без копеек и точек</td></tr>
<tr><td>Отрицательная</td><td>${money(-400000, { tone: true })}</td><td>Знак «−» (минус, не дефис) и цвет. Цвет никогда не один</td></tr>
<tr><td>Поступление</td><td>${money(4000000, { sign: true, tone: true })}</td><td>Плюс ставится только там, где рядом бывают минусы</td></tr>
<tr><td>Ноль</td><td>${money(0)}</td><td>В таблицах ноль заменяется тире, в итогах пишется числом</td></tr>
<tr><td>В плитке</td><td><b style="font-weight:650">${money(15750000)}</b></td><td>Если сумма помещается — пишется целиком. Короткая форма только там, где места нет</td></tr>
<tr><td>Коротко</td><td>${short(33700000)} · ${short(36450000)} · ${short(34000000)} · ${short(950000)}</td><td>Строки списков, подписи, узкие места. После запятой 0, 1 или 3 цифры — двух не бывает: «36,45 млн» нельзя (D-037)</td></tr>
<tr><td>Узкая плитка</td><td><b style="font-weight:650">${rounded(36450000)}</b> <span style="color:var(--ink-3);font-size:var(--t-xs)">млн</span><br><span style="color:var(--ink-3);font-size:var(--t-xs)">${money(36450000)}</span></td><td>Округлено до одной цифры, а точная сумма — мелко строкой ниже. Только когда плитка уже 190 px</td></tr>
<tr><td>На графике</td><td><span style="color:var(--ink-3);font-size:var(--t-xs)">0 · 20 · 40 млн</span></td><td>Деления оси могут быть короче правила выше. Точное число — в подсказке и в таблице под графиком</td></tr>
<tr><td>Аванс</td><td><span class="tag tag-accent">Аванс ${money(d.dilnoza.balanceMorning, { unit: false })}</span></td><td>Деньги клиента у специалиста. Синий: это обязательство, а не доход</td></tr>
<tr><td>Долг</td><td><span class="tag tag-bad">Долг ${money(300000, { unit: false })}</span></td><td>Услуга оказана, оплаты нет. Пишется положительным числом со словом «долг»</td></tr>
<tr><td>Точная дата</td><td>${dm('2026-11-19')}, чт</td><td>Месяц словом. Год — только если он не текущий</td></tr>
<tr><td>В таблице</td><td>19.11</td><td>Короткая запись допустима в плотных столбцах</td></tr>
<tr><td>Примерное окно</td><td><span class="tag tag-line tag-plain">${range(p4.from, p4.to)}</span></td><td>Диапазон через тире и слова «через 3–4 недели». Штриховая рамка, не сплошная</td></tr>
<tr><td>Время</td><td>11:30 · 60 мин</td><td>24 часа, длительность в минутах</td></tr>
</tbody></table></div></div>
<div class="sub"><h3>Баланс клиента читается одной фразой</h3></div>
<div class="g3">
  <div class="card card-pad"><span class="tag tag-accent">Аванс</span><div class="kpi-v" style="margin-top:12px">${money(d.dilnoza.balanceMorning)}</div><p class="c-p" style="margin-top:6px">Оплачено вперёд. Спишется при закрытии приёмов.</p></div>
  <div class="card card-pad"><span class="tag tag-good">Расчёт закрыт</span><div class="kpi-v" style="margin-top:12px">${money(0)}</div><p class="c-p" style="margin-top:6px">Никто никому не должен.</p></div>
  <div class="card card-pad"><span class="tag tag-bad">Долг</span><div class="kpi-v" style="margin-top:12px">${money(300000)}</div><p class="c-p" style="margin-top:6px">Визит на 800 000: 500 000 оплачено, 300 000 ждём.</p></div>
</div>`;
    },
  },
  {
    id: 'layout', group: 'Основы', title: 'Сетка и размеры',
    lead: 'Шаг 4 px. Касание — не меньше 44 px. Экран проектируется сначала для iPhone 17 Pro Max (440 × 956), затем растягивается до ноутбука и широкого монитора.',
    html: () => `
<div class="g2">
  <div class="stage stage-plain"><span class="stage-label">Отступы, px</span><div class="space-row" style="margin-top:16px">${[4, 8, 12, 16, 20, 24, 32, 40, 48, 64].map((v) => `<div><i style="--v:${v}px"></i>${v}</div>`).join('')}</div></div>
  <div class="stage stage-plain"><span class="stage-label">Радиусы, px</span><div class="radius-row" style="margin-top:16px">${[[6, 'Метка'], [8, 'Мелкая кнопка'], [12, 'Кнопка, поле'], [16, 'Карточка'], [22, 'Лист, сцена']].map(([v, l]) => `<div style="--v:${v}px">${v}<br>${l}</div>`).join('')}</div></div>
</div>
<div class="sub"><h3>Семь ширин</h3><p>У каждой — своя компоновка, а не просто сжатая соседняя.</p></div>
<div class="stage stage-plain"><div class="bp rank" style="display:grid;grid-template-columns:1fr" data-in>
${[[375, 'Малый телефон', 'Одна колонка, нижняя панель, кнопка во всю ширину'], [440, 'iPhone 17 Pro Max', 'Главный размер. Одна колонка, крупные цифры'], [768, 'Планшет в книжной', 'Одна широкая колонка, нижняя панель остаётся'], [1024, 'Планшет в альбомной', 'Узкая боковая панель с пиктограммами, две колонки'], [1280, 'Ноутбук 13″', 'Боковая панель с подписями, список и детали рядом'], [1440, 'Ноутбук 15″', 'Три зоны: панель, список, детали'], [1920, 'Широкий монитор', 'Содержание не шире 1320 px, поля растут']].map(([w, n, t]) => `<div class="bp-r"><b>${w} px</b><div class="bp-bar" style="--w:${w}">${n} · ${t}</div></div>`).join('')}
</div></div>
<div class="sub"><h3>Безопасные зоны и большой палец</h3></div>
<div class="g2" style="align-items:center">
  <div class="stage"><div class="safe"><i class="s-t">62 px · вырез и часы</i><i class="s-thumb">зона большого пальца</i><i class="s-b">34 px</i></div></div>
  <div class="spec"><div class="spec-scroll"><table style="min-width:0">
  <thead><tr><th>Размер</th><th>Значение</th></tr></thead><tbody>
  <tr><td>Касание</td><td>от 44 × 44 px, между целями 8 px</td></tr>
  <tr><td>Поля экрана на телефоне</td><td>16 px + <code>env(safe-area-inset-*)</code></td></tr>
  <tr><td>Главная кнопка</td><td>48 px высотой, закреплена над нижней зоной</td></tr>
  <tr><td>Нижняя панель</td><td>56 px + нижняя безопасная зона</td></tr>
  <tr><td>Альбомная ориентация</td><td>Поля слева и справа учитывают вырез, панель уходит вбок</td></tr>
  <tr><td>Строка списка</td><td>56 px на телефоне, 48 / 38 px в таблицах ноутбука</td></tr>
  <tr><td>Ширина текста</td><td>до 66 знаков в строке</td></tr>
  </tbody></table></div></div>
</div>`,
  },
  rules,
  {
    id: 'depth', group: 'Основы', title: 'Поверхности и глубина',
    lead: 'Глубину дают белая поверхность, волосяная линия и мягкая тень в цвет чернил. Серых заливок под блоками нет. Стекла как украшения нет. Нижняя панель телефона плотная: поверхность на 97 %, размытие 24 px и тень сверху — строки под ней не просвечивают.',
    html: () => `
<div class="duo">${['light', 'dark'].map((t) => `<div data-theme="${t}"><span class="duo-tag">${t === 'light' ? 'Светлая' : 'Тёмная'}</span><div class="elev">
<div style="border:1px solid var(--line-soft);background:var(--bg)">Фон<small>bg, без тени</small></div>
<div style="border:1px solid var(--line)">Карточка<small>линия 1 px</small></div>
<div style="box-shadow:var(--shadow-2);background:var(--raised)${t === 'dark' ? ';border:1px solid var(--line)' : ''}">Поднятая<small>меню, наведение</small></div>
<div style="box-shadow:var(--shadow-3);background:var(--raised)${t === 'dark' ? ';border:1px solid var(--line)' : ''}">Лист<small>шторка, окно</small></div></div></div>`).join('')}</div>
<div class="sub"><h3>Где что лежит</h3></div>
<div class="spec"><div class="spec-scroll"><table>
<thead><tr><th>Слой</th><th>Поверхность</th><th>Граница и тень</th><th>Примеры</th></tr></thead><tbody>
<tr><td>0 · Фон</td><td><code>bg</code></td><td>нет</td><td>Страница, боковая панель</td></tr>
<tr><td>1 · Карточка</td><td><code>surface</code></td><td>линия <code>line</code>, без тени</td><td>Запись, показатель, таблица, поле</td></tr>
<tr><td>2 · Поднятое</td><td><code>raised</code></td><td><code>shadow-2</code></td><td>Меню, карточка при наведении, раскрытый показатель</td></tr>
<tr><td>3 · Лист</td><td><code>raised</code></td><td><code>shadow-3</code> и затемнение фона</td><td>Шторка снизу, окно подтверждения, сообщение</td></tr>
<tr><td>Подсказка</td><td><code>tip-bg</code> — перевёрнутая</td><td><code>shadow-2</code></td><td>Единственная тёмная поверхность в светлой теме и наоборот</td></tr>
</tbody></table></div></div>`,
  },
  {
    id: 'icons', group: 'Основы', title: 'Пиктограммы',
    lead: 'Свой набор на сетке 24 × 24: линия 1,6, скруглённые концы, поле 2 px. У предметных знаков — шприц, ампула, партия, зоны лица, пара «до и после», примерное окно — тот же характер. Активный пункт получает мягкую заливку.',
    html: ({ icons, lib: { ico } }) => {
      const names = { today: 'Сегодня', clients: 'Клиенты', finance: 'Финансы', stock: 'Препараты', bars: 'Аналитика', plan: 'План', settings: 'Имя и кабинет', menu: 'Меню', search: 'Поиск', syringe: 'Шприц', ampoule: 'Ампула', vial: 'Флакон', batch: 'Партия', face: 'Лицо', zones: 'Зоны лица', compare: 'До и после', camera: 'Снять фото', image: 'Снимок', zoom: 'Увеличить', agreement: 'Договорённость', window: 'Примерное окно', course: 'Курс', advance: 'Аванс', debt: 'Долг', refund: 'Возврат', reverse: 'Обратная запись', cash: 'Наличные', card: 'Карта', transfer: 'Перевод', drop: 'Препарат', shield: 'Противопоказания', tag: 'Метка', percent: 'Скидка', bars: 'Столбцы', line: 'Линия', donut: 'Кольцо', table: 'Таблица', heat: 'Загрузка', waterfall: 'Водопад', filter: 'Фильтр', sort: 'Сортировка', 'sort-up': 'По возрастанию', 'sort-down': 'По убыванию', columns: 'Столбцы таблицы', density: 'Плотность', download: 'Скачать', plus: 'Добавить', minus: 'Убрать', close: 'Закрыть', check: 'Готово', more: 'Ещё', edit: 'Правка', trash: 'Удалить', copy: 'Копировать', link: 'Ссылка', external: 'Открыть', refresh: 'Обновить', phone: 'Позвонить', send: 'Написать', bell: 'Напоминание', lock: 'Доступ', eye: 'Показать', 'eye-off': 'Скрыть', logout: 'Выйти', expand: 'Развернуть', laptop: 'Ноутбук', device: 'Телефон', 'arrow-up': 'Вверх', 'arrow-down': 'Вниз', 'arrow-right': 'Стрелка вперёд', 'arrow-left': 'Стрелка назад', 'arrow-up-right': 'Рост', 'arrow-down-right': 'Спад', 'chevron-right': 'Перейти', 'chevron-left': 'Вернуться', 'chevron-down': 'Раскрыть', 'chevron-up': 'Свернуть', info: 'Справка', warn: 'Внимание', error: 'Ошибка', success: 'Успех', clock: 'Время', empty: 'Пусто', offline: 'Нет связи', sun: 'Светлая тема', moon: 'Тёмная тема', sparkle: 'Новое', grip: 'Перетащить' };
      const groups = [['Навигация', ['today', 'clients', 'finance', 'stock', 'plan', 'settings', 'menu', 'search']], ['Предметная область', ['syringe', 'ampoule', 'vial', 'batch', 'drop', 'face', 'zones', 'compare', 'camera', 'image', 'zoom', 'agreement', 'window', 'course', 'shield', 'advance', 'debt', 'refund', 'reverse', 'cash', 'card', 'transfer', 'tag', 'percent']], ['Данные', ['bars', 'line', 'donut', 'table', 'heat', 'waterfall', 'filter', 'sort', 'sort-up', 'sort-down', 'columns', 'density', 'download']], ['Действия', ['plus', 'minus', 'close', 'check', 'more', 'edit', 'trash', 'copy', 'link', 'external', 'refresh', 'phone', 'send', 'bell', 'lock', 'eye', 'eye-off', 'logout', 'expand', 'laptop', 'device', 'grip']], ['Стрелки и состояния', ['arrow-up', 'arrow-down', 'arrow-right', 'arrow-left', 'arrow-up-right', 'arrow-down-right', 'chevron-right', 'chevron-left', 'chevron-down', 'chevron-up', 'info', 'warn', 'error', 'success', 'clock', 'empty', 'offline', 'sun', 'moon', 'sparkle']]];
      const listed = new Set(groups.flatMap((g) => g[1]));
      const lost = Object.keys(icons).filter((n) => !listed.has(n));
      if (lost.length) groups[3][1].push(...lost);
      return `<div class="ico-anat">
  <div class="ico-big">${ico('syringe')}</div>
  <div class="spec"><div class="spec-scroll"><table style="min-width:0"><thead><tr><th>Параметр</th><th>Значение</th></tr></thead><tbody>
  <tr><td>Сетка</td><td>24 × 24, рисунок внутри 20 × 20 (поле 2 px)</td></tr>
  <tr><td>Линия</td><td>1,6 px при 20–24 px · 1,7 при 16 px · 1,4 при 32 px</td></tr>
  <tr><td>Концы и стыки</td><td>Скруглённые. Внутренние радиусы от 1,5 px</td></tr>
  <tr><td>Заливка</td><td>Активный вариант: тело знака залито тем же цветом на 18 %</td></tr>
  <tr><td>Цвет</td><td><code>currentColor</code> — знак берёт цвет текста рядом</td></tr>
  <tr><td>Размеры</td><td>16 — в метках и таблицах · 20 — в кнопках · 24 — в панели навигации</td></tr>
  </tbody></table></div></div>
</div>
<div class="sub"><h3>Весь набор — ${Object.keys(icons).length} знаков</h3></div>
<div class="stage" id="ico-stage">
  <div class="ico-tools">
    <div class="seg seg-sm" data-role="isize" role="group" aria-label="Размер"><button type="button" data-v="16" aria-pressed="false">16</button><button type="button" data-v="20" aria-pressed="false">20</button><button type="button" data-v="24" aria-pressed="true">24</button><button type="button" data-v="32" aria-pressed="false">32</button></div>
    <div class="seg seg-sm" data-role="ifill" role="group" aria-label="Вариант"><button type="button" data-v="line" aria-pressed="true">Линия</button><button type="button" data-v="fill" aria-pressed="false">Активный</button></div>
    <span class="stage-label">Нажмите на знак — имя скопируется</span>
  </div>
  ${groups.map(([g, list]) => `<div class="pal-title">${g}</div><div class="ico-grid">${list.map((n) => `<button type="button" class="ico-c" data-copy="${n}" data-tip="${n}">${ico(n)}<span>${names[n] || n}</span></button>`).join('')}</div>`).join('')}
</div>
<script>
(function(){var st=document.getElementById('ico-stage');st.addEventListener('gd:seg',function(e){var r=e.target.dataset.role;if(r==='isize'){st.style.setProperty('--isz',e.detail+'px');st.style.setProperty('--isw',e.detail==16?1.7:e.detail==32?1.4:1.55)}if(r==='ifill'){st.querySelectorAll('.ico-grid').forEach(function(g){g.classList.toggle('fill',e.detail==='fill')})}});
st.addEventListener('click',function(e){var b=e.target.closest('[data-copy]');if(!b)return;var n=b.dataset.copy;try{navigator.clipboard.writeText(n)}catch(x){}window.GDK&&GDK.toast('Скопировано: '+n,{icon:'copy'})})})();
</script>`;
    },
  },
  {
    id: 'motion', group: 'Основы', title: 'Движение',
    lead: 'Движение короткое и объясняющее: откуда пришло, куда уйдёт, что изменилось. Отклик на палец — мгновенный. Всё выключается, если в системе включено «Уменьшение движения».',
    html: () => `
<div class="stage">
  <div class="stage-bar"><span class="stage-label">Кривые и длительности</span><span class="grow"></span><button type="button" class="btn btn-sm" id="ease-go"><svg class="i" aria-hidden="true"><use href="#i-refresh"/></svg>Проиграть</button></div>
  <div class="ease-demo" id="ease-demo">
  ${[['Отклик на нажатие', '110 мс · e-out', 110, 'var(--e-out)'], ['Наведение, смена цвета', '160 мс · e-out', 160, 'var(--e-out)'], ['Вкладки, раскрытие', '240 мс · e-out', 240, 'var(--e-out)'], ['Лист и шторка', '380 мс · e-sheet', 380, 'var(--e-sheet)'], ['Отрисовка графика', '520 мс · e-out', 520, 'var(--e-out)'], ['Перемещение на экране', '380 мс · e-inout', 380, 'var(--e-inout)'], ['Так нельзя: ease-in', '380 мс — старт вязкий', 380, 'cubic-bezier(.55,0,1,.45)']].map(([n, s, dur, ease]) => `<div class="ease-r"><div><b>${n}</b><small>${s}</small></div><div class="ease-track" style="--dur:${dur}ms;--ease:${ease}"><i></i></div></div>`).join('')}
  </div>
</div>
<script>(function(){var d=document.getElementById('ease-demo');function size(){d.querySelectorAll('.ease-track').forEach(function(t){t.style.setProperty('--tw',t.clientWidth+'px')})}size();addEventListener('resize',size);document.getElementById('ease-go').addEventListener('click',function(){size();d.classList.remove('go');void d.offsetWidth;d.classList.add('go')});d.addEventListener('gd:in',function(){size();d.classList.add('go')},{once:true});d.setAttribute('data-in','')})();</script>
<div class="sub"><h3>Что и как движется</h3></div>
<div class="spec"><div class="spec-scroll"><table>
<thead><tr><th>Событие</th><th>Движение</th><th>Время и кривая</th><th>На сенсорном экране</th></tr></thead><tbody>
<tr><td>Нажатие кнопки</td><td>Сжатие до 0,97, строка списка — до 0,99</td><td>110 мс · e-out</td><td>То же. Это главный отклик вместо наведения</td></tr>
<tr><td>Наведение</td><td>Смена фона и границы, стрелка сдвигается на 2 px</td><td>160 мс · e-out</td><td>Не применяется: только при точном указателе</td></tr>
<tr><td>Смена подписи кнопки</td><td>Перетекание с размытием 3 px: «Завершить» → «Сохраняем» → «Готово»</td><td>160 мс</td><td>То же</td></tr>
<tr><td>Вкладки и сегменты</td><td>Один бегунок переезжает под выбранный пункт</td><td>240 мс · e-out</td><td>То же</td></tr>
<tr><td>Появление при прокрутке</td><td>Сдвиг на 8 px и проявление, соседние — с шагом 45 мс, не больше восьми шагов</td><td>320–360 мс · e-out</td><td>То же, один раз</td></tr>
<tr><td>График</td><td>Столбцы растут от нуля, линия прорисовывается слева направо, область проявляется следом</td><td>520–800 мс · e-out</td><td>То же, один раз за появление</td></tr>
<tr><td>Число</td><td>Счёт от прошлого значения к новому круглыми шагами</td><td>900 мс, при правке — 500 мс</td><td>То же</td></tr>
<tr><td>Подсказка графика</td><td>Появляется сразу и следует за пальцем без задержки</td><td>120 мс на появление</td><td>Касание и ведение. Держится 6 с или до касания в другом месте</td></tr>
<tr><td>Лист снизу</td><td>Выезжает снизу, тянется пальцем, закрывается рывком вниз. Вверх — с сопротивлением</td><td>380 мс · e-sheet</td><td>Жест смахивания</td></tr>
<tr><td>Раскрытие показателя</td><td>Плитка вырастает в подробный вид и складывается в то же место</td><td>380 мс / обратно 240 мс</td><td>То же</td></tr>
<tr><td>Строка таблицы</td><td>Высота раскрывается, стрелка поворачивается</td><td>240 мс · e-out</td><td>То же</td></tr>
<tr><td>Сообщение</td><td>Поднимается снизу, уходит туда же. Ошибка сама не исчезает</td><td>380 мс вход, 200 мс выход · 4 с показа</td><td>То же</td></tr>
<tr><td>Действия с клавиатуры</td><td>Без анимации: переход по строкам, поиск, смена сортировки</td><td>0 мс</td><td>—</td></tr>
<tr><td>Последний кадр</td><td>Анимация появления держит только первый кадр до старта — <code>backwards</code>. Не <code>both</code> и не <code>forwards</code>: застывший сдвиг ломает слои всплывающих окон (глава «Слои и всплывающие окна»)</td><td>—</td><td>То же</td></tr>
<tr><td>Уменьшение движения</td><td>Сдвиги, рост и счёт отключены. Остаются смена цвета и мгновенная смена состояния</td><td>—</td><td>—</td></tr>
</tbody></table></div></div>`,
  },
];
