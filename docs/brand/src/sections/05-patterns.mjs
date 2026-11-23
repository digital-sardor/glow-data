// Издание 7: паттерны — период и сравнение, профиль и настройки, первый запуск,
// сообщения и подтверждения, загрузка, ошибки. Числа — из демо-кабинета.
import { I, seg } from '../parts/kit.mjs';

const G = 'Паттерны';
const sw = (label, on = false, attrs = '') => `<label class="switch"><input type="checkbox" role="switch" ${on ? 'checked' : ''} ${attrs}><span class="track"></span>${label}</label>`;
const chk = (label, on = false, attrs = '') => `<label class="check"><input type="checkbox" ${on ? 'checked' : ''} ${attrs}><span class="box">${I('check')}</span>${label}</label>`;
const spec = (head, rows) => `<div class="spec"><div class="spec-scroll"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
const phone = (inner, label, cls = '') => `<div class="mini-phone ${cls}" role="img" aria-label="${label}"><div class="mp-notch"></div>${inner}</div>`;
const MG = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

const M = (v) => (v / 1e6).toFixed(2).replace('.', ',');
export default [
  /* ---------------- 1. Период и сравнение ---------------- */
  {
    id: 'period', group: G, title: 'Период и сравнение',
    lead: 'Как в рекламном кабинете: готовые периоды, свои даты на календаре из двух месяцев, сравнение с прошлым периодом, с месяцем или годом назад и с любым своим отрезком, даже другой длины. Образец живой: суммы считаются по дням демо-кабинета.',
    html: ({ d, lib: { num } }) => {
      const T = d.today.date, day = Number(T.slice(8)), mon = MG[Number(T.slice(5, 7)) - 1];
      return `
<div class="stage pp" data-period data-pp-state="range">
  <div class="pp-bar">
    <div class="pp-trig-wrap">
      <button type="button" class="pp-shift icon-btn icon-btn-line icon-btn-sm" data-pp-shift="-1" aria-label="Сдвинуть на период назад">${I('chevron-left')}</button>
      <button type="button" class="pp-trigger" data-pp-trigger aria-haspopup="dialog" aria-expanded="true">${I('today')}<span><b>1–${day} ${mon}</b><small>к прошлому периоду</small></span>${I('chevron-down')}</button>
      <button type="button" class="pp-shift icon-btn icon-btn-line icon-btn-sm" data-pp-shift="1" aria-label="Сдвинуть на период вперёд">${I('chevron-right')}</button>
    </div>
    <span class="grow"></span>
    <span class="stage-label pp-state"><i></i><span data-pp-statelabel>Отрезок выбран</span></span>
  </div>
  <div class="pp-win" role="dialog" aria-label="Выбор периода">
    <nav class="pp-presets" aria-label="Готовые периоды">
      ${[['today', 'Сегодня'], ['yesterday', 'Вчера'], ['7d', '7 дней'], ['30d', '30 дней'], ['this-month', 'Этот месяц'], ['last-month', 'Прошлый месяц'], ['quarter', 'Этот квартал'], ['ytd', 'С начала года'], ['12m', '12 месяцев'], ['all', 'Всё время']].map(([v, t]) => `<button type="button" data-pp-preset="${v}" aria-pressed="false">${t}</button>`).join('')}
      <button type="button" data-pp-preset="custom" aria-pressed="false" tabindex="-1" class="pp-custom">Свои даты</button>
    </nav>
    <div class="pp-main">
      <div class="pp-inputs">
        <label class="field"><span class="label">С</span><span class="input"><input data-pp-in="a" inputmode="numeric" autocomplete="off" aria-label="Дата начала, ДД.ММ.ГГГГ"></span></label>
        <span class="pp-dash">—</span>
        <label class="field"><span class="label">По</span><span class="input"><input data-pp-in="b" inputmode="numeric" autocomplete="off" aria-label="Дата конца, ДД.ММ.ГГГГ"></span></label>
      </div>
      <div class="pp-err banner banner-bad" data-pp-err hidden role="alert">${I('error')}<span></span></div>
      <div class="pp-cal" data-pp-cal></div>
      <div class="pp-cmp">
        <button type="button" class="pp-sw" role="switch" aria-checked="true" data-pp-cmp><span class="track"></span>Сравнить</button>
        <div class="pp-modes" role="group" aria-label="С чем сравнить">
          <button type="button" class="chip" data-pp-mode="prev" aria-pressed="true">Предыдущий период</button>
          <button type="button" class="chip" data-pp-mode="month" aria-pressed="false">Месяц назад</button>
          <button type="button" class="chip" data-pp-mode="year" aria-pressed="false">Год назад</button>
          <button type="button" class="chip" data-pp-mode="custom" aria-pressed="false">Свой отрезок</button>
        </div>
      </div>
      <div class="pp-cmpline" hidden>
        <div class="seg seg-sm pp-target" role="group" aria-label="Что выбираю на календаре"><button type="button" data-pp-target="main" aria-pressed="false">Основной</button><button type="button" data-pp-target="cmp" aria-pressed="true">Сравнение</button></div>
        <label class="field"><span class="label">С</span><span class="input"><input data-pp-in="ca" inputmode="numeric" aria-label="Начало отрезка сравнения"></span></label>
        <label class="field"><span class="label">По</span><span class="input"><input data-pp-in="cb" inputmode="numeric" aria-label="Конец отрезка сравнения"></span></label>
      </div>
      <div class="pp-foot">
        <div class="pp-sum" data-pp-sum aria-live="polite"></div>
        <div class="pp-actions"><button type="button" class="btn btn-ghost" data-pp-cancel>Отмена</button><button type="button" class="btn btn-primary" data-pp-apply>Применить</button></div>
      </div>
    </div>
  </div>
  <div class="pp-result">
    <div class="pp-tiles" data-pp-tiles></div>
    <div class="pp-chart"><div class="pp-ch-h"><b>Выручка накопленным итогом</b><span class="key" style="--c:var(--s1)"><i></i><span data-pp-tlabel></span></span><span class="key dash" style="--c:var(--ink-4)"><i></i>сравнение</span></div><div class="chart" data-pp-line></div></div>
  </div>
  <div class="pp-url"><span>Адрес страницы</span><code data-pp-url></code></div>
</div>

<div class="sub"><h3>Состояния</h3></div>
<div class="pp-states">
  <div class="pp-st"><div class="pp-st-v"><span class="pp-trigger static">${I('today')}<span><b>1–${day} ${mon}</b><small>к прошлому периоду</small></span>${I('chevron-down')}</span></div><b>Закрыто</b><span>Кнопка показывает период и с чем сравниваем. Стрелки по бокам сдвигают период на его длину.</span></div>
  <div class="pp-st"><div class="pp-st-v"><div class="pp-mini-cal">${Array.from({ length: 14 }, (_, i) => `<i class="${i === 4 ? 'a b' : ''}"></i>`).join('')}</div></div><b>Первый край</b><span>Один день выделен. Наведение тянет за собой полосу, Esc сбрасывает.</span></div>
  <div class="pp-st"><div class="pp-st-v"><div class="pp-mini-cal">${Array.from({ length: 14 }, (_, i) => `<i class="${i === 2 ? 'a in' : i === 9 ? 'b in' : i > 2 && i < 9 ? 'in' : ''}"></i>`).join('')}</div></div><b>Отрезок</b><span>Края — сплошной navy, середина — светлая полоса.</span></div>
  <div class="pp-st"><div class="pp-st-v"><div class="pp-mini-cal">${Array.from({ length: 14 }, (_, i) => `<i class="${i >= 8 && i <= 12 ? 'in' + (i === 8 ? ' a' : i === 12 ? ' b' : '') : i >= 1 && i <= 5 ? 'cin' : ''}"></i>`).join('')}</div></div><b>Со сравнением</b><span>Сравниваемый отрезок — штриховка, без заливки. Цвет не единственный признак.</span></div>
  <div class="pp-st"><div class="pp-st-v"><div class="banner banner-bad" style="padding:8px 10px;font-size:var(--t-xs)">${I('error')}<span>Дата «по» раньше даты «с»</span></div></div><b>Ошибка ввода</b><span>Под полями, обычными словами. «Применить» не пропускает.</span></div>
  <div class="pp-st"><div class="pp-st-v"><div class="pp-k" style="width:100%"><div class="kpi-l">Выручка</div><span class="sk sk-num"></span><span class="sk sk-line" style="width:70%;margin-top:6px"></span></div></div><b>Применяется</b><span>Плитки и график держат форму, числа в скелете не дольше ответа сервера.</span></div>
</div>

<div class="sub"><h3>Разная длина отрезков</h3></div>
<div class="g2" style="align-items:start">
  <div class="dd dd-no"><div class="dd-body" style="display:block;text-align:left"><div class="kpi-l">Выручка · 1–${day} ${mon} к октябрю целиком</div><div class="pp-k-v">−40 %</div></div><div class="dd-note">${I('close')}Процент от сумм разной длины: ${day} дней против 31. Падение мнимое</div></div>
  <div class="dd dd-yes"><div class="dd-body" style="display:block;text-align:left"><div class="kpi-l">Выручка · <i class="pp-neq-i" style="font-style:normal">≠</i> длина отрезков</div><div class="pp-k-cmp" style="margin-top:6px"><span>Сумма — подпись «≠ длина»</span><span>В день — главное сравнение</span></div></div><div class="dd-note">${I('check')}Две строки: сумма и «в среднем за день». Знак «≠» и подсказка объясняют, почему суммы не сравнивают</div></div>
</div>

<div class="sub"><h3>На телефоне — лист снизу</h3></div>
<div class="g2" style="align-items:start">
  ${phone(`<div class="mp-head"><b>Финансы</b><span class="avatar avatar-sm">НС</span></div>
  <div class="mp-scrim"></div>
  <div class="mp-sheet"><div class="sheet-grab"></div><div class="mp-sh-h"><b>Период</b><button type="button" class="icon-btn icon-btn-sm" aria-label="Закрыть">${I('close')}</button></div>
  <div class="seg seg-sm" style="width:100%"><button type="button" aria-pressed="true" style="flex:1">Период</button><button type="button" aria-pressed="false" style="flex:1">Сравнение</button></div>
  <div class="mp-chips"><span class="chip">7 дней</span><span class="chip">30 дней</span><span class="chip" aria-pressed="true">Этот месяц</span><span class="chip">Прошлый</span></div>
  <div class="mp-cal"><div class="pp-mh" style="text-align:left">${['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'][Number(T.slice(5, 7)) - 1]}</div><div class="pp-mini-cal wide">${Array.from({ length: 42 }, (_, i) => { const first = T.slice(0, 8) + '01', lead = (new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7, ml = new Date(Date.UTC(+T.slice(0, 4), +T.slice(5, 7), 0)).getUTCDate(); const dd = i - lead + 1; if (i >= 35 && dd > ml) return ''; return `<i class="${dd < 1 || dd > ml ? 'pad' : dd > day ? 'off' : dd === 1 ? 'a in' : dd === day ? 'b in' : 'in'}">${dd >= 1 && dd <= ml ? dd : ''}</i>`; }).join('')}</div></div>
  <div class="mp-foot"><small>1–${day} ${mon} · к 1–${day} ${MG[(Number(T.slice(5, 7)) + 10) % 12]}</small><span class="btn btn-primary btn-block">Показать</span></div></div>`, 'Телефон: выбор периода в листе снизу')}
  <div class="col" style="gap:12px">
    ${spec(['Часть', 'Телефон', 'Ноутбук'], [
      ['Где', 'Лист снизу на 92 % высоты, тянется вниз для закрытия', 'Окно 720 px от кнопки периода, тень <code>shadow-3</code>'],
      ['Готовые периоды', 'Лента чипов, прокрутка вбок с затуханием края', 'Колонка 176 px слева, пункты 36 px'],
      ['Календарь', 'Один месяц, листается вертикально, клетка 44 px', 'Два месяца рядом, клетка 36 px'],
      ['Сравнение', 'Вкладка «Сравнение» в том же листе', 'Выключатель и чипы под календарём'],
      ['Подвал', 'Закреплён: сводка и «Показать» 48 px', 'Сводка слева, «Отмена» и «Применить» справа'],
      ['Кнопка периода', '«1–23 ноя ▾», вторая строка мелко «к 1–23 окт»', 'Полная запись и сдвиг ‹ › по бокам'],
    ])}
  </div>
</div>

<div class="sub"><h3>Правила</h3></div>
${spec(['Правило', 'Как'], [
  ['Будущее закрыто', 'Дни после сегодняшнего не нажимаются и подписаны для чтения с экрана «будущее» (D-029)'],
  ['До первой записи', 'Дни раньше первой записи кабинета закрыты, при вводе — «Данных раньше 1 декабря 2025 нет»'],
  ['Готовый период живой', 'В адресе хранится слово (<code>p=this-month</code>), а не даты: ссылка «этот месяц» завтра покажет завтрашний месяц'],
  ['Свои даты', 'Нажатие на календарь или ввод с клавиатуры превращает период в <code>p=custom&amp;from=…&amp;to=…</code>'],
  ['Сравнение', 'Выключено — плитки без процентов. Включено — «Предыдущий период» по умолчанию: та же длина сразу перед выбранным'],
  ['Месяц и год назад', 'Те же числа месяца; 31-е в коротком месяце становится последним днём. Нет данных — «Нет базы» вместо процента'],
  ['Разная длина', 'Сумма со знаком «≠ длина» и среднее за день. Процент по сумме не выделяется цветом'],
  ['График', 'Ось — «день периода», сравнение выровнено по номеру дня, пунктиром. Меньше трёх дней — график не рисуется'],
  ['Запоминание', 'Последний выбор хранится на устройстве. Первый вход — «Этот месяц, к прошлому периоду»'],
  ['Клавиатура', 'Стрелки — по дням, PageUp и PageDown — по месяцам, Enter ставит край, Esc сбрасывает выбор или закрывает окно'],
  ['Только чтение', 'Выбор периода меняет отчёт, а не деньги: движения денег не правятся, запросы ограничены кабинетом'],
])}`;
    },
  },

  /* ---------------- 2. Профиль и настройки ---------------- */
  {
    id: 'profile', group: G, title: 'Профиль и настройки',
    lead: '«Выйти» уходит из нижней панели (D-026). Аватар в шапке открывает меню профиля: кто вошёл, тема, настройки и выход. Выход стоит последним, отдельно, и спрашивает подтверждение.',
    html: ({ lib: { initials } }) => {
      const who = 'Нигора Саидова', mail = 'nigora@example.test', cab = 'Кабинет на Чиланзаре';
      const menu = (cls = '') => `<div class="pmenu ${cls}" role="menu" aria-label="Меню профиля">
  <div class="pm-who"><span class="avatar avatar-lg">${initials(who)}</span><span><b>${who}</b><small>${mail}</small><em>${cab}</em></span></div>
  <div class="pm-sec"><span class="pm-l">Тема</span><div class="seg seg-sm pm-theme" role="group" aria-label="Тема"><button type="button" data-set-theme="light" aria-pressed="true">${I('sun')}Светлая</button><button type="button" data-set-theme="dark" aria-pressed="false">${I('moon')}Тёмная</button><button type="button" data-pm-system aria-pressed="false">${I('laptop')}Как в системе</button></div></div>
  <button type="button" role="menuitem" class="pm-i">${I('settings')}<span>Настройки профиля</span>${I('chevron-right', 'pm-end')}</button>
  <button type="button" role="menuitem" class="pm-i">${I('sparkle')}<span>Первые шаги</span><span class="count">2 из 5</span></button>
  <hr>
  <button type="button" role="menuitem" class="pm-i pm-out" data-pm-out>${I('logout')}<span>Выйти</span></button>
</div>`;
      return `
<div class="g2" style="align-items:start">
  <div class="stage"><span class="stage-label">Ноутбук · низ боковой панели, меню растёт вверх</span>
    <div class="pm-desk">
      ${menu('pop')}
      <button type="button" class="pm-row is-open" aria-haspopup="menu" aria-expanded="true"><span class="avatar">${initials(who)}</span><span><b>${who}</b><small>${mail}</small></span>${I('chevron-up')}</button>
    </div>
  </div>
  <div class="stage"><span class="stage-label">Телефон · аватар в шапке, меню — лист снизу</span>
    ${phone(`<div class="mp-head"><b>Сегодня</b><button type="button" class="pm-ava" aria-label="Профиль">${initials(who)}</button></div><div class="mp-scrim"></div><div class="mp-sheet">${'<div class="sheet-grab"></div>'}${menu('pm-sheet')}</div>`, 'Телефон: меню профиля в листе снизу')}
  </div>
</div>

<div class="sub"><h3>Подтверждение выхода</h3></div>
<div class="g2" style="align-items:start">
  <div class="stage stage-plain"><div class="dialog" role="alertdialog" aria-label="Подтверждение выхода"><h4>Выйти из Glow Data?</h4><p>На этом устройстве нужно будет снова ввести почту и пароль. Записи и деньги останутся в кабинете.</p><div class="dialog-foot"><button class="btn btn-ghost" type="button">Остаться</button><button class="btn btn-primary" type="button" data-toast="Вы вышли. До встречи" data-toast-icon="logout">Выйти</button></div></div></div>
  ${spec(['Правило', 'Почему'], [
    ['«Выйти» — последним, после черты, без цвета опасности', 'Выход обратим, но случайное нажатие во время приёма дорого: пришлось бы входить заново'],
    ['Подтверждение — окно с «Остаться» в фокусе', 'Enter по привычке не выводит из кабинета'],
    ['Тема меняется прямо в меню', 'Не нужен отдельный экран ради одного переключателя'],
    ['Аватар — инициалы, не фото', 'Фото в продукте — только клиентов и только в закрытом хранилище'],
    ['Шапка меню не нажимается', 'Это подпись «кто вошёл», а не пункт'],
  ])}
</div>

<div class="sub"><h3>Экран «Настройки»</h3></div>
<p style="margin:-4px 0 12px"><span class="reserve">${I('info', 'i-16')}Вид в запасе · в приложении пока нет: в базе нет имени и названия кабинета, тема живёт в меню профиля</span></p>
<div class="stage stage-flush"><div class="st-wrap">
  <nav class="st-nav" aria-label="Разделы настроек"><button type="button" aria-current="page">${I('clients')}Профиль</button><button type="button">${I('today')}Кабинет</button><button type="button">${I('sun')}Вид</button></nav>
  <div class="st-body">
    <h4>Профиль</h4>
    <div class="st-grid">
      <label class="field"><span class="label">Имя<span class="hint">как видят в шапке</span></span><span class="input"><input value="${who}"></span></label>
      <label class="field"><span class="label">Почта</span><span class="input is-readonly">${I('lock')}<input value="${mail}" readonly aria-readonly="true"></span><span class="hint">Почта — логин. Сменить можно через поддержку</span></label>
      <label class="field"><span class="label">Название кабинета</span><span class="input"><input value="${cab}"></span><span class="hint hint-ok">${I('check', 'i-16')}Сохранено · 14:02</span></label>
      <div class="field"><span class="label">Пароль</span><button type="button" class="btn">${I('lock')}Сменить пароль</button></div>
    </div>
    <div class="st-row">${sw('Тёмная тема, когда тёмная в системе', true)}<span class="hint">Работает, если в меню выбрано «Как в системе»</span></div>
  </div>
</div></div>
${spec(['Раздел', 'Что внутри', 'Сохранение'], [
  ['Профиль', 'Имя, почта (только чтение), пароль', 'Поле — при уходе с поля, тихая строка «Сохранено · время». Пароль — своей кнопкой'],
  ['Кабинет', 'Название, часовой пояс «Ташкент», валюта — сум без выбора', 'Так же'],
  ['Вид', 'Тема, плотность таблиц на ноутбуке', 'Сразу, без кнопки'],
  ['Не показываем', 'Роли, рассылки, оплату подписки — их нет в первой версии', '—'],
])}
<p class="cap">Телефон: список разделов строками 56 px → экран раздела со стрелкой «назад». Ноутбук: разделы слева 220 px, содержание справа до 640 px.</p>`;
    },
  },

  /* ---------------- 3. Первый запуск ---------------- */
  {
    id: 'onboarding', group: G, title: 'Первый запуск',
    lead: 'Без тура из слайдов. Новый кабинет открывается на «Сегодня» с лентой из пяти шагов; каждый шаг отмечается сам, когда сделан по данным. Пустые экраны объясняют, что здесь будет, и ведут к одному действию (D-032).',
    html: () => {
      const steps = [
        ['stock', 'Добавьте препарат на склад', 'Название, серия с упаковки, срок годности и цена закупки. При приёме выберете его одним касанием.', 'Добавить препарат'],
        ['clients', 'Запишите первого клиента', 'Хватит имени, времени и услуги. Телефон и заметки — потом.', 'Записать клиента'],
        ['check', 'Проведите приём', 'Откройте запись, выберите препарат и партию, снимите фото «до» и нажмите «Завершить приём».', 'Открыть запись'],
        ['agreement', 'Договоритесь о следующем визите', 'Выберите «через 3–4 недели» — клиент появится в списке «Кому написать».', ''],
        ['finance', 'Загляните в «Финансы»', 'Сколько заработали, кто должен и что осталось после препаратов.', 'Открыть «Финансы»'],
      ];
      const list = (done, cur) => steps.map(([ic, t, p, a], i) => `<li class="ob-s ${i < done ? 'done' : i === cur ? 'cur' : ''}"><span class="ob-mark">${i < done ? I('check') : `<b>${i + 1}</b>`}</span><div><b>${t}</b>${i === cur ? `<p>${p}</p>${a ? `<button type="button" class="btn btn-primary btn-sm">${I(ic)}${a}</button>` : ''}` : ''}</div></li>`).join('');
      const card = (done, extra = '') => `<div class="ob ${extra}"><div class="ob-h"><div><h4>${done >= 5 ? 'Готово' : 'Начните за 5 шагов'}</h4><p>${done >= 5 ? 'Кабинет настроен. Лента больше не появится, вернуть можно из меню профиля.' : 'Около 5 минут. Шаг отмечается сам, когда вы его сделали.'}</p></div><button type="button" class="icon-btn icon-btn-sm" aria-label="Скрыть ленту" data-tip="Скрыть. Вернуть — в меню профиля">${I('close')}</button></div><div class="prog"><div class="prog-t seg">${[0, 1, 2, 3, 4].map((i) => `<i${i < done ? '' : ' class="off"'}></i>`).join('')}</div><div class="prog-f">${Math.min(done, 5)} из 5</div></div>${done < 5 ? `<ol class="ob-list">${list(done, done)}</ol><span class="ob-demo-wrap"><a class="ob-demo" href="#onboarding">${I('eye')}Посмотреть на примере</a><span class="reserve ob-res">${I('info', 'i-16')}Вид в запасе · не в первой версии</span></span>` : ''}</div>`;
      const empty = (ic, h, p, a, b) => `<div class="card ob-empty"><div class="state"><div class="state-ico">${I(ic, 'i-24')}</div><h5>${h}</h5><p>${p}</p>${a ? `<div class="row" style="justify-content:center;gap:8px;margin-top:10px">${`<button type="button" class="btn btn-primary btn-sm">${a}</button>`}${b ? `<button type="button" class="btn btn-sm btn-ghost">${b}</button>` : ''}</div>${b ? `<div style="margin-top:8px"><span class="reserve ob-res">${I('info', 'i-16')}Вид в запасе · не в первой версии</span></div>` : ''}` : ''}</div></div>`;
      return `
<div class="g2" style="align-items:start">
  <div class="stage"><span class="stage-label">Лента первых шагов · в процессе</span><div style="margin-top:12px">${card(1)}</div></div>
  <div class="col" style="gap:14px">
    <div class="stage stage-plain"><span class="stage-label">Не начато</span><div style="margin-top:10px">${card(0, 'ob-compact')}</div></div>
    <div class="stage stage-plain"><span class="stage-label">Всё сделано — показывается один раз</span><div style="margin-top:10px">${card(5, 'ob-compact')}</div></div>
    <div class="stage stage-plain"><span class="stage-label">Скрыто — строка в «Сегодня», пока не пройдено</span><div style="margin-top:10px"><button type="button" class="ob-line">${I('sparkle')}<span>Первые шаги</span><b>1 из 5</b>${I('chevron-right')}</button></div></div>
  </div>
</div>

<div class="sub"><h3>Вход в новый кабинет</h3></div>
<div class="ob-flow">
  <div class="ob-step"><span class="ob-n">1</span><b>Регистрация</b><span>Почта и пароль. Под кнопкой одна строка: «Клиенты, фото до и после, приёмы, препараты и деньги — в одном кабинете».</span></div>
  ${I('arrow-right', 'ob-arr')}
  <div class="ob-step"><span class="ob-n">2</span><b>Как вас зовут</b><span>Два поля: имя и название кабинета. Больше ничего не спрашиваем.</span></div>
  ${I('arrow-right', 'ob-arr')}
  <div class="ob-step"><span class="ob-n">3</span><b>«Сегодня» с лентой</b><span>Пустой день и пять шагов над ним. Никаких слайдов и всплывающих окон.</span></div>
</div>

<div class="sub"><h3>Пустые экраны первого запуска</h3></div>
<div class="g3 ob-empties">
  ${empty('today', 'Тут будет ваш день', 'Запишите первого клиента — запись встанет сюда по времени.', `${I('plus')}Записать клиента`, 'Показать на примере')}
  ${empty('stock', 'Препаратов пока нет', 'Начните с прихода: что купили, сколько и по какой цене. Без партии приём закроется без списания.', `${I('plus')}Добавить приход`)}
  ${empty('finance', 'Цифры появятся после первого приёма', 'Здесь будет выручка, касса, долги и остаток после затрат. Одна карточка вместо четырёх нулей.', '', '')}
</div>

<div class="sub"><h3>Подсказки по месту</h3></div>
<div class="g2" style="align-items:start">
  <div class="stage stage-plain"><span class="stage-label">Маячок у поля при первом закрытии приёма</span>
    <div class="beacon-demo"><div class="field"><span class="label">Партия<button type="button" class="beacon" aria-label="Что такое партия" data-tip="Выберите упаковку, из которой работали. Со склада спишется нужное количество."><i></i></button></span><button type="button" class="batch" aria-pressed="true"><span class="batch-letter">B</span><span><span class="appt-name">Партия B</span><span class="appt-sub" style="display:block">Ревиталь HA 2 мл · 4 из 5</span></span>${I('chevron-down')}</button></div>
    <div class="coach"><b>Партия — это упаковка</b><p>Выберите, из какой работали, — со склада спишется нужное количество.</p><div class="row" style="gap:8px"><button type="button" class="btn btn-sm">Понятно</button></div></div></div>
  </div>
  ${spec(['Правило', 'Как'], [
    ['Один раз', 'Подсказка показывается при первом касании места и пропадает после «Понятно». Знак «?» остаётся'],
    ['Не во время приёма', 'Во время закрытия приёма — только маячок у поля, без окна поверх формы'],
    ['Маячок', 'Точка 8 px цвета <code>accent</code> с мягкой волной раз в 2 с. При «уменьшить движение» волны нет'],
    ['Тексты', 'Одно предложение «зачем», без терминов. Пример — партия, окно следующей процедуры, долг'],
    ['Пример · вид в запасе', 'Не в первой версии: учебного режима в приложении нет. Задумка — «Посмотреть на примере» открывает демо-кабинет только для чтения с лентой «Это пример. Ничего не сохраняется»'],
  ])}
</div>`;
    },
  },

  /* ---------------- 4. Сообщения и подтверждения ---------------- */
  {
    id: 'feedback', group: G, title: 'Сообщения и подтверждения',
    lead: 'Сообщение — о том, что только что сделано. Баннер — о состоянии, которое длится. Окно — только перед необратимым. Отменить можно обратимое; деньги и склад исправляются обратной записью, а не кнопкой «Отменить».',
    html: ({ d, lib: { num } }) => {
      const dl = d.dilnoza;
      return `
<div class="g2" style="align-items:start">
  <div class="stage"><span class="stage-label">Сообщения · нажмите, чтобы показать</span>
    <div class="col" style="gap:8px;margin-top:12px">
      <div class="toast toast-static">${I('success')}<span>Приём закрыт. ${dl.name.split(' ')[0]}, 1 000 000 сум из аванса</span><button type="button">Открыть</button></div>
      <div class="toast toast-static">${I('today')}<span>Запись перенесена на 26 ноября</span><button type="button">Отменить</button></div>
      <div class="toast toast-static t-info">${I('info')}<span>Ссылка скопирована</span></div>
      <div class="toast toast-static t-bad">${I('offline')}<span>Нет связи. Приём не сохранён, введённое на месте</span><button type="button">Повторить</button><button type="button" class="t-x" aria-label="Закрыть">${I('close')}</button></div>
    </div>
    <div class="row" style="margin-top:14px;gap:8px;flex-wrap:wrap">
      <button class="btn btn-sm" type="button" data-toast="Приём закрыт. Дилноза, 1 000 000 сум из аванса" data-toast-action="Открыть">Успех</button>
      <button class="btn btn-sm" type="button" data-toast="Договорённость отмечена" data-toast-icon="check" data-toast-action="Отменить">С отменой</button>
      <button class="btn btn-sm" type="button" data-toast="Нет связи. Приём не сохранён, введённое на месте" data-toast-icon="offline" data-toast-sticky>Ошибка</button>
    </div>
  </div>
  ${spec(['Свойство', 'Правило'], [
    ['Анатомия', 'Знак 18 px, текст до двух строк, одно действие справа. Крестик — только у ошибки'],
    ['Место', 'Телефон — над нижней панелью или закреплённой кнопкой. Ноутбук — внизу по центру содержания, не над боковой панелью'],
    ['Время', '4 с; с действием «Отменить» — 6 с; ошибка висит до действия. Наведение и фокус останавливают таймер'],
    ['Очередь', 'Одно сообщение за раз, новое заменяет старое. Успех не вытесняет ошибку'],
    ['Движение', 'Въезд снизу 12 px и проявление за 240 мс, уход — 160 мс. При «уменьшить движение» — только проявление'],
    ['Чтение с экрана', 'Успех — <code>role="status"</code>, ошибка — <code>role="alert"</code>'],
    ['Текст успеха', 'Кто и сколько: «Готово. Дилноза, 1 000 000 сум», а не «Данные сохранены»'],
  ])}
</div>

<div class="sub"><h3>Что можно отменить</h3></div>
${spec(['Действие', 'Как исправить', 'Почему'], [
  ['Перенос записи, отметка договорённости, скрытие подсказки', 'Кнопка «Отменить» в сообщении, 6 с', 'Обратимо и не трогает деньги'],
  ['Удаление фото до сохранения приёма', '«Отменить» в сообщении', 'Фото ещё черновик'],
  ['Платёж, возврат, списание препарата, закрытие приёма', 'Только обратной записью', 'Движения денег и склада не правятся и не удаляются (правило 4)'],
])}

<div class="sub"><h3>Опасное действие</h3></div>
<div class="g2" style="align-items:start">
  <div class="stage stage-plain"><span class="stage-label">Возврат в пределах аванса</span><div class="dialog" role="alertdialog" aria-label="Подтверждение возврата" style="margin-top:12px"><h4>Вернуть ${num(400000)} сум?</h4><p>Возврат запишется отдельной строкой. Аванс клиента станет равен нулю.</p><div class="dialog-foot"><button class="btn btn-ghost" type="button">Отмена</button><button class="btn btn-danger" type="button">Вернуть ${num(400000)} сум</button></div></div></div>
  <div class="stage stage-plain" data-overrefund><span class="stage-label">Возврат больше аванса (D-025)</span><div class="dialog" role="alertdialog" aria-label="Подтверждение возврата больше аванса" style="margin-top:12px"><h4>Вернуть ${num(600000)} сум?</h4><div class="banner banner-warn" style="margin:4px 0 2px">${I('warn')}<div><b>Больше аванса на ${num(200000)} сум.</b> Остаток аванса — ${num(400000)}. Проверьте сумму.</div></div>${chk('Да, вернуть больше аванса', false, 'data-over-ok')}<div class="dialog-foot"><button class="btn btn-ghost" type="button">Отмена</button><button class="btn btn-danger" type="button" data-over-btn disabled>Вернуть ${num(600000)} сум</button></div></div></div>
</div>
${spec(['Правило', 'Как'], [
  ['Заголовок — вопрос с суммой', '«Вернуть 400 000 сум?», а не «Вы уверены?»'],
  ['Кнопка называет действие', '«Вернуть 400 000 сум», не «Да» и не «ОК». Цвет опасности только у неё'],
  ['Фокус на «Отмена»', 'Случайный Enter ничего не меняет'],
  ['Сумма больше аванса', 'Предупреждение и флажок; опасная кнопка оживает только с флажком. Запрета нет (D-025)'],
  ['Телефон', 'Окно до 400 px по центру, кнопки во всю ширину столбиком, опасная — нижней, у большого пальца'],
  ['Уход из формы', 'Несохранённое: «Уйти без сохранения? Введённое пропадёт» · «Остаться» / «Уйти»'],
])}

<div class="sub"><h3>Баннеры — состояние, которое длится</h3></div>
<div class="col" style="gap:8px">
  <div class="banner banner-warn">${I('warn')}<div><b>Две договорённости просрочены.</b> Клиентам пора написать.</div><button type="button" class="btn btn-sm">Показать</button></div>
  <div class="banner banner-info">${I('batch')}<div><b>Партия B закончится после 4 приёмов.</b> Срок годности — февраль 2028.</div></div>
  <div class="banner banner-bad">${I('offline')}<div><b>Нет связи.</b> Показано на 14:02. Новые записи сохранить нельзя, пока связь не вернётся.</div><button type="button" class="btn btn-sm" data-retry-banner>${I('refresh')}<span>Повторить</span></button></div>
</div>`;
    },
  },

  /* ---------------- 5. Загрузка и каркасы ---------------- */
  {
    id: 'loading', group: G, title: 'Загрузка и каркасы',
    lead: 'Ожидание держит форму будущего содержимого. Каркас появляется только если ответа нет дольше 300 мс и держится не меньше 500 мс — без мигания. Повторная загрузка приглушает старые данные, а не стирает их.',
    html: ({ d }) => `
<div class="stage-bar"><span class="stage-label">Сравнить</span>${seg('skel', [['sk', 'Каркас'], ['data', 'Данные']], 'Каркас или данные', 'seg-sm')}</div>
<div class="sk-cat" data-skel="sk">
  <div class="skc"><span class="skc-l">Запись дня</span><div class="skc-v"><div class="sk-appt"><span class="sk" style="width:44px;height:14px"></span><div style="flex:1"><span class="sk sk-line" style="width:62%"></span><span class="sk sk-line" style="width:40%;margin-top:6px;height:10px"></span></div><span class="sk" style="width:64px;height:22px;border-radius:99px"></span></div></div><div class="skc-d"><div class="appt" style="pointer-events:none"><span class="appt-time">11:30</span><span><span class="appt-name">Дилноза Юсупова</span><span class="appt-sub">Биоревитализация · 60 мин</span></span><span class="tag tag-accent">аванс</span></div></div></div>
  <div class="skc"><span class="skc-l">Плитка показателя</span><div class="skc-v"><span class="sk sk-line" style="width:40%;height:10px"></span><span class="sk sk-num" style="margin-top:10px"></span><span class="sk" style="height:28px;margin-top:12px;border-radius:6px"></span></div><div class="skc-d"><div class="kpi-l">Выручка</div><div class="kpi-v" style="font-size:1.5rem">${M(d.months.at(-1).revenue)} <i style="font-style:normal;font-size:.9rem;color:var(--ink-3)">млн</i></div><div data-spark="${d.months.map((m) => m.revenue / 1e6).join(',')}" style="height:28px;margin-top:8px"></div></div></div>
  <div class="skc"><span class="skc-l">Строка списка</span><div class="skc-v"><div class="sk-appt"><span class="sk" style="width:36px;height:36px;border-radius:50%"></span><div style="flex:1"><span class="sk sk-line" style="width:55%"></span><span class="sk sk-line" style="width:35%;margin-top:6px;height:10px"></span></div></div></div><div class="skc-d"><div class="sk-appt"><span class="avatar">ДЮ</span><div style="flex:1"><b style="font-size:var(--t-sm)">Дилноза Юсупова</b><div style="font-size:var(--t-xs);color:var(--ink-3)">3 визита · аванс 1 000 000</div></div></div></div></div>
  <div class="skc"><span class="skc-l">График: столбики</span><div class="skc-v"><div class="sk-bars" style="height:90px;padding-left:0">${[42, 58, 50, 66, 74, 88, 70, 62].map((h) => `<i class="sk" style="--h:${h}%"></i>`).join('')}</div></div><div class="skc-d"><div class="sk-bars real" style="height:90px;padding-left:0">${[42, 58, 50, 66, 74, 88, 70, 62].map((h, i) => `<i style="--h:${h}%;background:${i === 7 ? 'var(--s1)' : 'var(--seq-3)'}"></i>`).join('')}</div></div></div>
  <div class="skc"><span class="skc-l">График: кольцо</span><div class="skc-v"><div class="sk-ring"></div></div><div class="skc-d"><div class="sk-ring real"></div></div></div>
  <div class="skc"><span class="skc-l">Фото 4 : 5</span><div class="skc-v"><span class="sk" style="aspect-ratio:4/5;width:96px;border-radius:12px"></span></div><div class="skc-d"><span class="ph" style="background-image:var(--img-before);display:block;aspect-ratio:4/5;width:96px;border-radius:12px;background-size:cover"></span></div></div>
</div>

<div class="sub"><h3>Время и поведение</h3></div>
<div class="g2" style="align-items:start">
  ${spec(['Случай', 'Как'], [
    ['Ответ быстрее 300 мс', 'Ничего не показываем: содержимое просто появляется'],
    ['Дольше 300 мс', 'Каркас по форме блока; держится минимум 500 мс'],
    ['Переход между экранами', 'Полоса 2 px цвета <code>accent</code> вверху экрана'],
    ['Смена периода или фильтра', 'Старые данные приглушены до 55 %, поверх — тонкая полоса хода. Числа досчитываются к новым'],
    ['Кнопка', 'Кружок и глагол в процессе: «Закрываем…». Ширина не прыгает, второе нажатие не принимается'],
    ['Больше 8 с', 'Строка под каркасом: «Дольше обычного. Связь медленная» и «Повторить»'],
    ['Уменьшить движение', 'Блик каркаса выключен, остаётся ровная заливка'],
  ])}
  <div class="stage stage-plain"><span class="stage-label">Повторная загрузка: старое приглушено</span>
    <div class="refetch" data-refetch><div class="rf-bar"><i></i></div><div class="kpi-l">Касса · ноябрь</div><div class="kpi-v" style="font-size:1.75rem">${M(d.months.at(-1).cash)} <i style="font-style:normal;font-size:1rem;color:var(--ink-3)">млн</i></div><div data-spark="${d.months.map((m) => m.cash / 1e6).join(',')}" style="height:34px;margin-top:8px"></div></div>
    <div class="row" style="gap:8px;margin-top:12px"><button type="button" class="btn btn-sm" data-refetch-run>${I('refresh')}Сменить период</button><button type="button" class="btn btn-sm btn-primary" data-busy-demo><span class="btn-label">Завершить приём</span></button></div>
  </div>
</div>`,
  },

  /* ---------------- 6. Ошибки и «нет сети» ---------------- */
  {
    id: 'errors', group: G, title: 'Ошибки и «нет сети»',
    lead: 'Ошибка называет, что случилось и что делать, и обещает только то, что продукт умеет. Работы без сети в первой версии нет, поэтому мы не пишем «сохраним, когда появится» — мы говорим, что введённое на месте и его можно отправить ещё раз.',
    html: () => `
${spec(['Случай', 'Где', 'Текст', 'Действие'], [
  ['Нет сети при открытии', 'Баннер под шапкой', '«Нет связи. Показано на 14:02»', '«Повторить»'],
  ['Нет сети при сохранении', 'Кнопка и сообщение', '«Нет связи. Приём не сохранён, введённое на месте»', '«Повторить»'],
  ['Сервер не ответил', 'Вместо блока', '«Не удалось загрузить операции. Записи в безопасности»', '«Повторить»'],
  ['Двойное нажатие', 'Как успех', '«Приём уже закрыт»', '«Открыть итог»'],
  ['Чужая или удалённая запись', 'Экран целиком', '«Такой записи нет»', '«На „Сегодня“»'],
  ['Вход истёк', 'Лист поверх', '«Вход истёк. Войдите снова — введённое на экране останется»', '«Войти»'],
  ['Ошибка поля', 'Под полем', '«Сумма больше 1 000 000 000 сум — разбейте на две операции»', 'Фокус на поле'],
  ['Фото не загрузилось', 'На плитке фото', '«Не загрузилось»', '«Повторить»'],
])}

<div class="sub"><h3>Как это выглядит</h3></div>
<div class="g2 err-grid" style="align-items:start">
  <div class="stage stage-plain"><span class="stage-label">Поле с ошибкой · ошибка заменяет подсказку</span>
    <label class="field" style="margin-top:12px"><span class="label">Сумма оплаты</span><span class="input input-money is-error"><input value="1 500 000 000" inputmode="numeric" aria-invalid="true" aria-describedby="err-sum"><span class="unit">сум</span></span><span class="hint hint-error" id="err-sum">${I('error', 'i-16')}Больше 1 000 000 000 сум — разбейте на две операции</span></label>
    <div class="err-summary" role="alert"><b>Не хватает двух вещей</b><a href="#errors">Партия препарата</a><a href="#errors">Сумма оплаты</a></div>
  </div>
  <div class="stage stage-plain"><span class="stage-label">Двойное нажатие — это успех</span>
    <div class="card card-pad" style="margin-top:12px;text-align:center"><div class="state-ico" style="margin:0 auto 8px;background:var(--good-soft);border-color:var(--good-line);color:var(--good)">${I('success', 'i-24')}</div><h5 style="font-size:var(--t-body)">Приём уже закрыт</h5><p style="font-size:var(--t-sm);color:var(--ink-3);margin:4px 0 10px">Второе нажатие ничего не записало. Визит и платёж — по одному разу.</p><button type="button" class="btn btn-sm">Открыть итог</button></div>
  </div>
  <div class="stage stage-plain"><span class="stage-label">Такой записи нет · не выдаём, что она есть в другом кабинете</span>
    <div class="state" style="margin-top:6px"><div class="state-ico">${I('search', 'i-24')}</div><h5>Такой записи нет</h5><p>Возможно, ссылка устарела. Записи этого кабинета — на «Сегодня» и в «Клиентах».</p><button type="button" class="btn btn-sm">${I('today')}На «Сегодня»</button></div>
  </div>
  <div class="stage stage-plain"><span class="stage-label">Вход истёк · лист поверх, без ухода со страницы</span>
    <div class="relogin"><div class="sheet-grab"></div><h4>Вход истёк</h4><p>Войдите снова — введённое на этом экране останется.</p><label class="field"><span class="label">Пароль</span><span class="input">${I('lock')}<input type="password" value="" placeholder="Пароль" autocomplete="current-password"></span></label><button type="button" class="btn btn-primary btn-block" style="margin-top:12px">Войти</button></div>
  </div>
  <div class="stage stage-plain"><span class="stage-label">Фото: загрузка и сбой</span>
    <div class="row" style="gap:10px;margin-top:12px">
      <div class="ph-up"><span class="ph" style="background-image:var(--img-before)"></span><div class="ph-up-bar"><i style="--v:64"></i></div><small>Загружаем 64 %</small></div>
      <div class="ph-up bad"><span class="ph" style="background-image:var(--img-after)"></span><div class="ph-up-err">${I('error')}<small>Не загрузилось</small><button type="button" class="btn btn-sm">Повторить</button></div></div>
    </div>
  </div>
  <div class="stage stage-plain"><span class="stage-label">Нет сети · не закрывается, пока связи нет</span>
    <div class="banner banner-bad" style="margin-top:12px">${I('offline')}<div><b>Нет связи.</b> Показано на 14:02.</div><button type="button" class="btn btn-sm">${I('refresh')}<span>Повторить</span></button></div>
    <p class="cap">Телефон — во всю ширину под шапкой. Ноутбук — над содержанием, не над боковой панелью. Когда связь вернулась — сообщение «Связь есть, данные обновлены» и баннер уходит.</p>
  </div>
</div>
<div class="sub"><h3>Как писать ошибку</h3></div>
<div class="do-dont">
  <div class="dd dd-no"><div class="dd-body"><div class="banner banner-bad" style="width:100%">${I('error')}<div><b>Ошибка 500.</b> Что-то пошло не так.</div></div></div><div class="dd-note">${I('close')}Код и «что-то»: непонятно, что случилось и что делать</div></div>
  <div class="dd dd-yes"><div class="dd-body"><div class="banner banner-bad" style="width:100%">${I('error')}<div><b>Не удалось закрыть приём.</b> Введённое на месте — нажмите «Повторить».</div></div></div><div class="dd-note">${I('check')}Что случилось, что с данными, что делать</div></div>
  <div class="dd dd-no"><div class="dd-body"><div class="toast toast-static">${I('offline')}<span>Нет связи. Сохраним, когда появится</span></div></div><div class="dd-note">${I('close')}Обещание работы без сети, которой нет в первой версии</div></div>
  <div class="dd dd-yes"><div class="dd-body"><div class="toast toast-static">${I('offline')}<span>Нет связи. Приём не сохранён, введённое на месте</span></div></div><div class="dd-note">${I('check')}Честно: что не сохранено и что ничего не потеряно</div></div>
</div>`,
  },
];
