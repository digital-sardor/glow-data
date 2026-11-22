// Управление: токены, доступность, передача в код, версии.
const I = (n, c = '') => `<svg class="i ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
export default [
  {
    id: 'tokens', group: 'Управление', title: 'Реестр токенов',
    lead: 'Все значения книги лежат в одном файле и переносятся в приложение без переименования. Смысловые имена одинаковы в обеих темах — меняются только значения.',
    html: ({ tokens }) => {
      const names = Object.keys(tokens.light).filter((k) => k !== 'color-scheme');
      const isColor = (v) => /^#|^rgba?\(/.test(v);
      return `<div class="spec"><div class="spec-scroll" style="max-height:520px;overflow:auto"><table><thead><tr><th>Токен</th><th>Светлая</th><th>Тёмная</th></tr></thead><tbody>
${names.filter((k) => !k.startsWith('shadow')).map((k) => `<tr><td><code>--${k}</code></td><td>${isColor(tokens.light[k]) ? `<span class="key"><i style="background:${tokens.light[k]};box-shadow:inset 0 0 0 1px var(--line-strong)"></i><code>${tokens.light[k]}</code></span>` : `<code>${tokens.light[k]}</code>`}</td><td>${isColor(tokens.dark[k]) ? `<span class="key"><i style="background:${tokens.dark[k]};box-shadow:inset 0 0 0 1px var(--line-strong)"></i><code>${tokens.dark[k]}</code></span>` : `<code>${tokens.dark[k]}</code>`}</td></tr>`).join('')}
</tbody></table></div></div>
<p class="cap">${names.length} смысловых токенов на тему. Шкалы размеров, радиусов, отступов и движения от темы не зависят и описаны в главах «Сетка и размеры» и «Движение».</p>
<div class="sub"><h3>Как подключить</h3></div>
<pre class="code-block" tabindex="0">/* 1. Токены: docs/brand/glow-tokens.css → web/app/tokens.css */
@import "./tokens.css";

/* 2. Тема ставится атрибутом на html. Светлая — по умолчанию (D-013). */
&lt;html lang="ru" data-theme="light"&gt;

/* 3. Компонент читает только смысловые имена */
.btn-primary {
  background: var(--accent);
  color: var(--on-accent);
  border-radius: var(--r-md);
  transition: background-color var(--d-fast) var(--e-out),
              transform var(--d-press) var(--e-out);
}
.btn-primary:active { transform: scale(0.97); background: var(--accent-press); }

/* 4. Наведение — только там, где есть точный указатель */
@media (hover: hover) and (pointer: fine) {
  .btn-primary:hover { background: var(--accent-hover); }
}

/* 5. Пиктограмма из спрайта docs/brand/icons.svg */
&lt;svg class="i" aria-hidden="true"&gt;&lt;use href="/icons.svg#i-syringe"/&gt;&lt;/svg&gt;</pre>`;
    },
  },
  {
    id: 'a11y', group: 'Управление', title: 'Доступность',
    lead: 'Требования, которые проверяются до показа экрана владельцу. Книга сама им следует: у неё есть пропуск к содержанию, кольца фокуса, управление с клавиатуры и режим без движения.',
    html: () => `<div class="g2">
${[['eye', 'Зрение', ['Текст — контраст от 4,5 : 1, графика — от 3 : 1 (глава «Карта контраста»)', 'Смысл не держится на одном цвете: знак, слово, штриховка', 'Страница читается при увеличении шрифта до 200 %', 'Обе темы — полноценные, не перевёрнутые автоматически']], ['device', 'Касание', ['Цель касания — от 44 × 44 px, между целями 8 px', 'Главное действие — в зоне большого пальца', 'Жест всегда дублируется кнопкой: лист закрывается и смахиванием, и «Закрыть»', 'Наведение не несёт информации, которой нет при касании']], ['menu', 'Клавиатура и чтение с экрана', ['Все действия доступны с клавиатуры, порядок фокуса совпадает с порядком чтения', 'Кольцо фокуса видно на любой поверхности', 'У кнопок без подписи есть имя, у графика — описание и таблица', 'Занятая кнопка объявляет себя занятой, сообщения читаются вслух']], ['refresh', 'Движение и время', ['«Уменьшение движения» отключает сдвиги, рост и счёт', 'Ничего не мигает и не движется само дольше 5 секунд', 'Сообщение об ошибке не исчезает само', 'Введённое не теряется при ошибке сети']]].map(([i, t, l]) => `<div class="card card-pad rv">${I(i, 'i-24')}<h4 class="c-h">${t}</h4><ul class="inv-l">${l.map((x) => `<li>${I('check', 'i-16')}<span>${x}</span></li>`).join('')}</ul></div>`).join('')}
</div>`,
  },
  {
    id: 'handoff', group: 'Управление', title: 'Передача в код',
    lead: 'Книга — образец, а не макет для перерисовки. В приложение переносятся четыре файла и правила этой книги.',
    html: ({ version }) => `<div class="spec"><div class="spec-scroll"><table><thead><tr><th>Файл</th><th>Что внутри</th><th>Кто читает</th></tr></thead><tbody>
<tr><td><code>DESIGN.md</code></td><td>Дизайн-система словами: цвет, шрифт, размеры, движение, правила компонентов</td><td>Любой агент перед работой над экраном</td></tr>
<tr><td><code>docs/brand/glow-tokens.css</code></td><td>Все токены обеих тем. Создаётся сборкой книги</td><td>Переносится в <code>web/</code> как есть</td></tr>
<tr><td><code>docs/brand/icons.svg</code></td><td>Спрайт пиктограмм, имена на английском</td><td>Компонент пиктограммы</td></tr>
<tr><td><code>docs/brand/ui-kit-spec.md</code></td><td>Список компонентов: состояния, размеры, движение, поведение на телефоне</td><td>Страница <code>/ui-kit</code> и экраны</td></tr>
<tr><td><code>docs/demo-data/</code></td><td>Демонстрационный кабинет: генератор, данные, сводки</td><td>Загрузчик тестового кабинета</td></tr>
<tr><td><code>docs/brand/src/</code></td><td>Исходники книги и сборка: <code>node docs/brand/src/build.mjs ${version}</code></td><td>Следующее издание</td></tr>
</tbody></table></div></div>`,
  },
  {
    id: 'versions', group: 'Управление', title: 'Издания',
    lead: 'Прошлые издания хранятся рядом. Новое издание — новый файл и строка здесь.',
    html: ({ version }) => {
      const list = [
        [6, 'Третий круг критики', 'Доводка по замечаниям свежих проверяющих: мелкие расхождения размеров, тексты, поведение на крайних ширинах.'],
        [5, 'Второй круг критики', 'Исправления после четырёх независимых разборов: дизайн, движение, графики и таблицы, телефон и доступность.'],
        [4, 'Новая основа', 'Книга собрана заново из исходников. Демонстрационный кабинет на 12 месяцев, девять видов графиков, таблица с сортировкой и раскрытием, система движения, свой набор пиктограмм, пять экранов для iPhone и ноутбука с состояниями.'],
        [3, 'Финансовая студия', '43 раздела, атлас состояний, 53 пиктограммы. Один график, одна плотность таблицы, почти нет движения.'],
        [2, 'Детализация', 'Больше состояний и иконок, navy в акцентах (D-022).'],
        [1, 'Первый образец', 'Manrope, нейтральная тёмная тема, оглавление слева (D-019…D-021).'],
      ].filter(([v]) => v <= version);
      return list.map(([v, t, p]) => `<div class="ver ${v === version ? 'cur' : ''}"><b>${String(v).padStart(2, '0')}</b><h4>${t}${v === version ? ' <span class="tag tag-accent" style="margin-left:6px">это издание</span>' : ''}</h4><p>${p}</p></div>`).join('');
    },
  },
];
