// Издание 7: справочник компонентов (один словарь для книги и web/) и словарь фраз.
import { I } from './kit.mjs';

// [имя в коде, класс в книге, варианты и свойства, состояния, где, есть ли в web/components/ui, глава книги]
const C = [
  ['Button', '.btn', 'variant: primary · secondary · ghost · quiet · danger · good; size: sm · md · lg; icon, iconEnd, block, loading + loadingLabel, done + doneLabel, kbd', 'обычное, наведение, нажатие, фокус, выключено, в работе, готово', 'везде', 1, 'buttons'],
  ['ActionLink', 'a.btn', 'те же variant и size; href. Ведёт на другой экран, а не выполняет действие', 'как у Button, без «в работе»', 'шапки, пустые состояния', 1, 'buttons'],
  ['IconButton', '.icon-btn', 'icon, label (обязателен), size: sm · md, variant: plain · line, pressed', 'обычное, наведение, фокус, включено (aria-pressed), выключено', 'шапки, строки таблиц', 0, 'buttons'],
  ['SegmentedControl', '.seg', 'options [{value, label, icon?, count?}], value, size, fullWidth, asLinks', 'выбран, наведение, фокус, выключен пункт; на 375 — прокрутка вбок', 'период, вид графика', 0, 'navigation'],
  ['Tabs', '.tabs', 'tabs [{id, label, count?}], value, variant: line · block', 'выбрана, есть новое (точка), шире экрана — прокрутка', 'карта клиента', 1, 'navigation'],
  ['Field + Input', '.field .input', 'label, hint, error, optional («необязательно»), prefix, suffix, inputMode', 'пусто, ввод, фокус, ошибка, только чтение, выключено, проверяется', 'формы', 1, 'fields'],
  ['MoneyInput', '.input + «сум»', 'value в сумах (целое), max = 1 000 000 000, quick [{label, value}]', 'как Field + «больше 1 млрд»', 'закрытие приёма, оплата', 1, 'fields'],
  ['PhoneInput', '.input', 'маска +998 __ ___-__-__, вставка в любом виде', 'как Field', 'новый клиент', 0, 'fields'],
  ['Select', '.input + список', 'options, searchable (от 8 пунктов), placeholder, emptyText', 'закрыт, открыт, ничего не найдено, выключен', 'услуга, препарат', 1, 'fields'],
  ['DateInput · DateRangePicker', '.input · .pp', 'min, max (будущее закрыто для операций), presets, compare', 'см. главу «Период и сравнение»', 'финансы, отчёты', 1, 'period'],
  ['Checkbox · Radio · Switch', '.check · .radio · .switch', 'checked, indeterminate, disabled, label, description', 'вкл, выкл, частично, фокус, выключено, ошибка группы', 'формы, таблицы', 0, 'fields'],
  ['Stepper', '.stepper', 'min, max, step, unit («шприц»), value', 'на границе — кнопка выключена, подпись «в партии B осталось 4»', 'закрытие приёма', 0, 'fields'],
  ['Tag', '.tag', 'tone: neutral · accent · good · warn · bad, icon, now, size: sm · md', 'длинный текст — усечение с подсказкой', 'списки, карточки', 1, 'details'],
  ['FilterChip', '.chip', 'selected, count, removable, disabled', 'выбран, наведение, с крестиком, выключен', 'фильтры таблиц', 0, 'tables'],
  ['Count', '.count', 'tone: neutral · accent · bad, max = 99 («99+»)', '—', 'навигация, чипы', 0, 'details'],
  ['Avatar', '.avatar', 'name, size: sm · md · lg, tone. Фото клиента в аватар не ставится', '—', 'списки', 1, 'details'],
  ['Banner', '.banner', 'tone, title, action, onClose, sticky', 'закрываемый и нет; во всю ширину и в карточке', 'экраны', 1, 'feedback'],
  ['Toast', '.toast', 'tone, message, action, duration, sticky', 'появление, с действием «Отменить», закрепление', 'после действий', 0, 'feedback'],
  ['Dialog', '.dialog', 'title, body, confirmLabel, confirmTone: danger · primary, cancelLabel, requireCheck', 'первый фокус — «Отмена»; на телефоне — лист', 'опасные действия', 0, 'feedback'],
  ['Sheet', '.sheet', 'title, open, onClose, size: auto · half · full, footer, dismissible', 'закреплённая шапка и подвал; с клавиатурой растягивается вверх', 'телефон', 1, 'overlays'],
  ['Menu', '.menu', 'trigger, items [{label, icon, kbd, danger, disabled}], align. Подменю нет', 'открыто, пункт в фокусе, опасный пункт', 'действия строки, профиль', 0, 'overlays'],
  ['Tooltip · ChartTip', '.tip', 'content, delay, placement; переворот у края', 'на касании — только у графиков', 'графики, сокращения', 0, 'charts'],
  ['Skeleton', '.sk', 'shape: line · block · circle · chart-bars · chart-line · donut · row', 'показывается через 300 мс, держится от 500 мс', 'загрузка', 0, 'loading'],
  ['EmptyState', '.state', 'kind: first-run · filtered · period · error · offline, icon, title, text, action', '—', 'списки, графики', 1, 'states'],
  ['ListRow', '.lrow', 'title, sub, meta, end, href, selected, chevron. Свайп-действий нет', 'наведение, выбран, длинное имя — усечение', 'клиенты, записи', 0, 'details'],
  ['Appt', '.appt', 'time, minutes, client, service, status: done · now · upcoming, balance, firstVisit', 'прошёл, идёт, впереди', '«Сегодня»', 0, 'domain'],
  ['Agreement', '.agree', 'text, window {from, to, label}, status: waiting · overdue · done', 'отметка с «Отменить» в сообщении', '«Сегодня», карта клиента', 0, 'domain'],
  ['BatchPick', '.batch', 'letter, expires, left, qty, unitCost, disabled', 'выбрана, пуста — выключена', 'закрытие приёма', 0, 'domain'],
  ['BalanceBar', '.bal', 'segments [{kind, value, label}]', 'аванс, долг, сошлись, переплата', 'карта клиента', 0, 'domain'],
  ['KpiTile', '.kpi', 'label, value, unit, delta {value, betterWhen}, spark, compareLabel', 'нет базы для сравнения, разная длина периодов', 'финансы', 0, 'kpi'],
  ['ChartCard', '.cc', 'title, subtitle, legend, tools, state, tableView, footnote', 'данные, загрузка, пусто, ошибка, один ряд', 'финансы', 0, 'charts'],
  ['DataTable', '.tbl · .tbl2', 'см. контракт в главе «Таблицы»', 'данные, загрузка, пусто, пусто по фильтру, ошибка', 'операции, клиенты', 0, 'tables'],
  ['PageHeader', '.ph', 'title, subtitle, back, actions, profile', 'на телефоне заголовок уменьшается при прокрутке', 'все экраны', 1, 'navigation'],
  ['CabinetNav: TabBar · SideNav', '.tabbar · .rail', 'items [{href, label, icon, count}], current', 'текущий, есть просроченное (точка)', 'оболочка', 1, 'navigation'],
  ['ProfileMenu', '.pmenu', 'name, cabinet, theme: light · dark · system, onLogout', 'выход — последним, с подтверждением', 'шапка', 0, 'profile'],
];

export const reference = {
  id: 'reference', group: 'Компоненты', title: 'Справочник компонентов',
  lead: 'Один словарь для книги и кода. Имя в коде — как в web/components/ui, класс — как в книге. Метка «нужен» значит: в книге образец есть, в приложении компонента пока нет.',
  html: () => {
    const have = C.filter((c) => c[5]).length;
    return `
<div class="ref-tools stage-bar">
  <div class="input ref-search">${I('search')}<input type="search" data-ref-q placeholder="Имя, класс или свойство" aria-label="Поиск по справочнику"></div>
  <div class="seg seg-sm" data-role="ref" role="group" aria-label="Наличие в коде">
    <button type="button" aria-pressed="true" data-v="all">Все <span class="count">${C.length}</span></button>
    <button type="button" aria-pressed="false" data-v="1">Есть в коде <span class="count">${have}</span></button>
    <button type="button" aria-pressed="false" data-v="0">Нужен <span class="count">${C.length - have}</span></button>
  </div>
</div>
<div class="spec ref-spec"><div class="spec-scroll"><table class="stk ref-table"><thead><tr><th>Имя в коде</th><th>Класс</th><th>Варианты и свойства</th><th>Состояния</th><th>Где</th></tr></thead><tbody>
${C.map(([n, cls, props, st, where, ok, ch]) => `<tr data-ok="${ok}"><td data-l="Имя в коде"><a href="#${ch}"><b>${n}</b></a><span class="tag ${ok ? 'tag-good' : ''} ref-st">${ok ? 'в коде' : 'нужен'}</span></td><td data-l="Класс"><code>${cls}</code></td><td data-l="Свойства">${props}</td><td data-l="Состояния">${st}</td><td data-l="Где">${where}</td></tr>`).join('')}
</tbody></table></div><p class="ref-none" hidden>Ничего не нашли. Измените запрос.</p></div>
<div class="sub"><h3>Общие правила для всех компонентов</h3></div>
<div class="spec"><div class="spec-scroll"><table><thead><tr><th>Правило</th><th>Как</th></tr></thead><tbody>
<tr><td>Имена</td><td>Свойства называются как в уже существующем коде: <code>variant</code>, <code>size</code>, <code>tone</code>, <code>icon</code>. Новые — только если старое не подходит</td></tr>
<tr><td>Размеры</td><td>Текст и высоты полей — в rem, линии и радиусы — в px. Проверка: увеличение шрифта до 200 % ничего не ломает</td></tr>
<tr><td>Касание</td><td>Цель не меньше 44 × 44 px на телефоне, даже если видимая кнопка меньше</td></tr>
<tr><td>Фокус</td><td>Видимое кольцо <code>--focus</code> у всего, что нажимается. Порядок Tab — как читается экран</td></tr>
<tr><td>Подпись</td><td>У кнопки-значка всегда есть <code>aria-label</code>. Цвет не единственный носитель смысла</td></tr>
<tr><td>Деньги и склад</td><td>Не правятся в строке и не удаляются. Исправление — обратная запись</td></tr>
</tbody></table></div></div>`;
  },
};

const ok = (t) => `<span class="pb-ok">${I('check', 'i-16')}${t}</span>`;
const no = (t) => `<span class="pb-no">${I('close', 'i-16')}${t}</span>`;

export const phrasebook = {
  id: 'phrasebook', group: 'Бренд', title: 'Словарь фраз',
  lead: 'Готовые слова для кнопок, ошибок, дат и чисел. Если нужной фразы нет — пишите по тем же правилам и добавляйте сюда.',
  html: () => `
<div class="sub"><h3>Кнопки: глагол и что произойдёт</h3></div>
<div class="spec"><div class="spec-scroll"><table><thead><tr><th>Где</th><th>Так</th><th>Не так</th></tr></thead><tbody>
<tr><td>Закрытие приёма</td><td>${ok('Завершить приём')}</td><td>${no('Готово')} ${no('ОК')}</td></tr>
<tr><td>Новая запись</td><td>${ok('Записать клиента')}</td><td>${no('Добавить')}</td></tr>
<tr><td>Форма</td><td>${ok('Сохранить')}</td><td>${no('Применить')}</td></tr>
<tr><td>Возврат</td><td>${ok('Вернуть 400 000 сум')}</td><td>${no('Подтвердить')}</td></tr>
<tr><td>Исправление операции</td><td>${ok('Обратная запись')}</td><td>${no('Удалить')} ${no('Изменить')}</td></tr>
<tr><td>После ошибки</td><td>${ok('Повторить')}</td><td>${no('Попробовать снова?')}</td></tr>
<tr><td>Окно</td><td>${ok('Отмена')}</td><td>${no('Нет')}</td></tr>
<tr><td>Лист на телефоне</td><td>${ok('Закрыть')}</td><td>${no('Назад')} — если ничего не теряется</td></tr>
<tr><td>Фильтры</td><td>${ok('Сбросить все')}</td><td>${no('Очистить')}</td></tr>
</tbody></table></div></div>
<div class="sub"><h3>Ошибки полей</h3></div>
<div class="spec"><div class="spec-scroll"><table><thead><tr><th>Случай</th><th>Текст</th><th>Откуда</th></tr></thead><tbody>
<tr><td>Пустое поле</td><td>Заполните это поле.</td><td><code>validity.ts</code></td></tr>
<tr><td>Пустой список</td><td>Выберите значение из списка.</td><td><code>validity.ts</code></td></tr>
<tr><td>Дата не указана</td><td>Укажите дату.</td><td><code>validity.ts</code></td></tr>
<tr><td>Дата не полностью</td><td>Введите дату полностью.</td><td><code>validity.ts</code></td></tr>
<tr><td>Не число</td><td>Введите число.</td><td><code>validity.ts</code></td></tr>
<tr><td>Дробь в сумме</td><td>Введите целое число.</td><td><code>validity.ts</code></td></tr>
<tr><td>Сумма больше предела</td><td>Сумма больше 1 000 000 000 сум — разбейте на две операции.</td><td>D-027</td></tr>
<tr><td>Дата в будущем</td><td>Дата не может быть в будущем.</td><td>правило операций</td></tr>
<tr><td>Телефон</td><td>Телефон: 9 цифр после +998.</td><td>маска поля</td></tr>
<tr><td>Больше, чем в партии</td><td>В партии B осталось 4 шприца.</td><td>склад</td></tr>
</tbody></table></div></div>
<div class="g2" style="align-items:start">
<div><div class="sub"><h3>Даты</h3></div>
<div class="spec"><div class="spec-scroll"><table><thead><tr><th>Где</th><th>Вид</th></tr></thead><tbody>
<tr><td>Ближние дни</td><td>сегодня · вчера · завтра</td></tr>
<tr><td>В тексте</td><td>19 ноября</td></tr>
<tr><td>В узком месте</td><td>19 ноя · 19.11</td></tr>
<tr><td>Диапазон в месяце</td><td>1–19 ноября</td></tr>
<tr><td>Диапазон через месяц</td><td>28 окт – 3 ноя</td></tr>
<tr><td>Срок и поле ввода</td><td>03.02.2028</td></tr>
<tr><td>Окно договорённости</td><td>через 3–4 недели</td></tr>
<tr><td>Неделя</td><td>с понедельника</td></tr>
</tbody></table></div></div></div>
<div><div class="sub"><h3>Числа и склонения</h3></div>
<div class="spec"><div class="spec-scroll"><table><thead><tr><th>1</th><th>2–4</th><th>5 и больше</th></tr></thead><tbody>
<tr><td>1 визит</td><td>2 визита</td><td>5 визитов</td></tr>
<tr><td>21 клиент</td><td>22 клиента</td><td>35 клиентов</td></tr>
<tr><td>1 шприц</td><td>4 шприца</td><td>11 шприцев</td></tr>
<tr><td>1 ампула</td><td>3 ампулы</td><td>7 ампул</td></tr>
<tr><td>1 флакон</td><td>3 флакона</td><td>12 флаконов</td></tr>
</tbody></table></div></div>
<p class="ref-note">11–14 всегда как «5 и больше»: 11 визитов, 12 шприцев. Склонение делает одна функция <code>plural(n, 'визит', 'визита', 'визитов')</code>.</p></div>
</div>
<div class="sub"><h3>Длина</h3></div>
<div class="spec"><div class="spec-scroll"><table><thead><tr><th>Что</th><th>До</th><th>Если длиннее</th></tr></thead><tbody>
<tr><td>Заголовок экрана</td><td>20 знаков</td><td>Сократить слово, не переносить</td></tr>
<tr><td>Подпись плитки</td><td>16 знаков</td><td>Короче: «Выручка», не «Общая выручка за период»</td></tr>
<tr><td>Кнопка</td><td>24 знака</td><td>Убрать лишнее: «Записать», а не «Записать клиента на приём»</td></tr>
<tr><td>Сообщение</td><td>80 знаков</td><td>Разбить: что случилось — в сообщении, подробности — на экране</td></tr>
<tr><td>Пустое состояние</td><td>140 знаков</td><td>Одна мысль и одно действие</td></tr>
</tbody></table></div></div>
<p class="ref-note">Обращение на «вы» со строчной. Без восклицательных знаков и без «Упс».</p>`,
};
