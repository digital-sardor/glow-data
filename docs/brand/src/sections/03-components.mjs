// Компоненты и их состояния.
import { reference } from '../parts/reference.mjs';
import layers from '../parts/layers.mjs';
const I = (n, c = '') => `<svg class="i ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const chk = (label, attrs = '') => `<label class="check"><input type="checkbox" ${attrs}><span class="box">${I('check')}</span>${label}</label>`;
const rad = (label, name, attrs = '') => `<label class="radio"><input type="radio" name="${name}" ${attrs}><span class="box"></span>${label}</label>`;
const sw = (label, attrs = '') => `<label class="switch"><input type="checkbox" role="switch" ${attrs}><span class="track"></span>${label}</label>`;
const field = (label, inner, hint = '', cls = '', hintCls = '') => `<div class="field"><span class="label">${label}</span><div class="input ${cls}">${inner}</div>${hint ? `<span class="hint ${hintCls}">${hint}</span>` : ''}</div>`;

export default [
  {
    id: 'buttons', group: 'Компоненты', title: 'Кнопки',
    lead: 'Четыре веса: главная, вторая, тихая и опасная. Главная на экране одна. Кнопка отвечает на палец сжатием, показывает ход операции в себе и не принимает повторное нажатие.',
    html: () => `
<div class="stage"><div class="g2" style="gap:32px">
  <div class="col" style="gap:20px">
    <div><span class="stage-label">Вес</span><div class="row" style="margin-top:10px"><button class="btn btn-primary" type="button">Завершить приём</button><button class="btn" type="button">Перенести</button><button class="btn btn-ghost" type="button">Отмена</button><button class="btn btn-danger" type="button">${I('reverse')}Обратная запись</button></div></div>
    <div><span class="stage-label">Размер: 32 · 40 · 48 px</span><div class="row" style="margin-top:10px"><button class="btn btn-sm" type="button">${I('plus')}Запись</button><button class="btn" type="button">${I('plus')}Запись</button><button class="btn btn-lg btn-primary" type="button">${I('plus')}Записать клиента</button></div></div>
    <div><span class="stage-label">Только знак и группа</span><div class="row" style="margin-top:10px"><button class="icon-btn icon-btn-line" type="button" aria-label="Позвонить" data-tip="Позвонить">${I('phone')}</button><button class="icon-btn icon-btn-line" type="button" aria-label="Написать" data-tip="Написать в Telegram">${I('send')}</button><button class="icon-btn" type="button" aria-label="Ещё" data-tip="Ещё">${I('more')}</button><span class="btn-group"><button class="btn" type="button">${I('chevron-left')}</button><button class="btn" type="button">Сегодня</button><button class="btn" type="button">${I('chevron-right')}</button></span></div></div>
  </div>
  <div class="col" style="gap:20px">
    <div><span class="stage-label">Живой пример: нажмите</span><div class="row" style="margin-top:10px"><button class="btn btn-primary btn-lg" type="button" data-async data-busy="Закрываем" data-done="Приём закрыт" data-toast="Приём закрыт. Аванс уменьшен на 1 000 000 сум.">${I('check')}<span class="btn-label">Завершить приём</span></button><button class="btn" type="button" data-async data-busy="Сохраняем" data-done="Сохранено">${I('edit')}<span class="btn-label">Сохранить заметку</span></button></div></div>
    <div><span class="stage-label">Во всю ширину на телефоне</span><div style="max-width:340px;margin-top:10px"><button class="btn btn-primary btn-lg btn-block" type="button">Завершить приём${I('arrow-right')}</button></div></div>
    <p class="prose" style="font-size:var(--t-sm)">Пока идёт сохранение, кнопка занята (<code class="code">aria-busy</code>) и не реагирует на второе нажатие: повтор не создаст второй визит и второй платёж.</p>
  </div>
</div></div>
<div class="sub"><h3>Размеры и поведение</h3></div>
<div class="spec"><div class="spec-scroll"><table><thead><tr><th>Свойство</th><th>Малая</th><th>Обычная</th><th>Большая</th></tr></thead><tbody>
<tr><td>Высота</td><td>32 px</td><td>40 px</td><td>48 px — главная на телефоне</td></tr>
<tr><td>Поля по бокам</td><td>12 px</td><td>16 px</td><td>20 px</td></tr>
<tr><td>Радиус</td><td>10 px</td><td>12 px</td><td>14 px</td></tr>
<tr><td>Текст</td><td>12 px · 650</td><td>13 px · 650</td><td>15 px · 650</td></tr>
<tr><td>Знак</td><td>16 px, слева или справа, зазор 6–8 px</td><td>18 px</td><td>18 px</td></tr>
<tr><td>Зона касания</td><td colspan="3">Не меньше 44 × 44 px: малые кнопки на телефоне получают невидимое поле</td></tr>
</tbody></table></div></div>`,
  },
  {
    id: 'fields', group: 'Компоненты', title: 'Поля и выбор',
    lead: 'Поле — белый колодец с границей заметнее, чем у карточки. Подпись всегда над полем. Ошибка называет причину и не стирает введённое.',
    html: ({ d, lib: { num } }) => `
<div class="stage"><div class="g3" style="gap:20px 24px">
  ${field('Имя клиента', '<input type="text" value="Дилноза Юсупова" aria-label="Имя клиента">')}
  ${field('Телефон <em>необязательно</em>', `${I('phone')}<input type="tel" placeholder="+998 __ ___-__-__" aria-label="Телефон">`)}
  ${field('Получено сегодня', '<input type="text" inputmode="numeric" value="500 000" aria-label="Получено сегодня"><span class="unit">сум</span>', `${I('info')}Остаток 300 000 сум запишется как долг`, 'input-money')}
  ${field('Услуга', `<select aria-label="Услуга">${d.services.year.rows.map((r) => `<option>${r.name}</option>`).join('')}</select>${I('chevron-down')}`)}
  ${field('Поиск клиента', `${I('search')}<input type="search" placeholder="Имя или телефон" aria-label="Поиск клиента"><kbd>/</kbd>`)}
  ${field('Сумма возврата', '<input type="text" value="4 000 000" aria-label="Сумма возврата"><span class="unit">сум</span>', `${I('warn')}Больше остатка аванса. Можно вернуть до ${num(d.dilnoza.balanceAfter)} сум`, 'input-money is-error', 'hint-error')}
</div>
<hr class="dash" style="margin:28px 0">
<div class="g3" style="gap:20px 24px">
  <div class="col"><span class="stage-label">Флажок</span>${chk('Снять фото «после»', 'checked')}${chk('Напомнить за день')}${chk('Выбрано частично', 'data-ind')}${chk('Недоступно', 'disabled')}</div>
  <div class="col"><span class="stage-label">Один из нескольких</span>${rad('Наличные', 'pm', 'checked')}${rad('Карта', 'pm')}${rad('Перевод', 'pm')}</div>
  <div class="col"><span class="stage-label">Выключатель и количество</span>${sw('Списать из аванса', 'checked')}${sw('Скидка на визит')}<div class="stepper" data-min="1" data-max="4"><button type="button" data-d="-" aria-label="Меньше" disabled>${I('minus')}</button><output>1</output><small>шприц</small><button type="button" data-d="+" aria-label="Больше">${I('plus')}</button></div></div>
</div>
<script>document.querySelectorAll('[data-ind]').forEach(function(x){x.indeterminate=true})</script>
</div>
<div class="sub"><h3>Заметка и сегменты</h3></div>
<div class="g2">
  <div class="stage stage-plain"><div class="field"><span class="label">Заметка к визиту <em>видна только вам</em></span><textarea class="area" aria-label="Заметка">Чувствительная кожа. После процедуры — без солнца 3 дня.</textarea><span class="hint">Сохраняется сама, когда вы уходите с поля</span></div></div>
  <div class="stage stage-plain col" style="gap:18px"><div><span class="stage-label">Сегменты: 2–4 равных варианта</span><div style="margin-top:10px"><div class="seg" role="group" aria-label="Тип фото"><button type="button" aria-pressed="true">До</button><button type="button" aria-pressed="false">После</button><button type="button" aria-pressed="false">Контроль</button></div></div></div>
  <div><span class="stage-label">Метки-фильтры: можно несколько</span><div class="row" style="margin-top:10px;gap:8px"><button type="button" class="chip" data-toggle aria-pressed="true">${I('advance')}С авансом<span class="count count-accent">${d.advances.length}</span></button><button type="button" class="chip" data-toggle aria-pressed="false">${I('debt')}С долгом<span class="count">${d.debtors.length}</span></button><button type="button" class="chip" data-toggle aria-pressed="false">Давно не были</button></div></div></div>
</div>`,
  },
  {
    id: 'details', group: 'Компоненты', title: 'Метки и мелкие детали',
    lead: 'Слой мелочей, по которому отличают собранный продукт от шаблона: счётчики у заголовков, строки с пиктограммами, подсказки клавиш, пунктирные разделители, цветные точки статуса.',
    html: ({ d, lib: { num, dm, initials } }) => {
      const c = d.clients[1];
      return `<div class="g2">
<div class="stage stage-plain col" style="gap:20px">
  <div><span class="stage-label">Статус: точка, слово, иногда знак</span><div class="row" style="margin-top:10px;gap:8px"><span class="tag tag-accent tag-live">Сейчас</span><span class="tag">Записан</span><span class="tag tag-good">Оплачено</span><span class="tag tag-warn">Ждёт ответа</span><span class="tag tag-bad">Долг 300 000</span><span class="tag tag-line tag-plain">${I('window')}10–17 декабря</span></div></div>
  <div><span class="stage-label">Шаг плана: шесть статусов</span><div class="row" style="margin-top:10px;gap:8px"><span class="tag tag-line">Предложено</span><span class="tag tag-accent">Согласовано</span><span class="tag tag-accent tag-plain">${I('today')}Записано</span><span class="tag tag-good tag-plain">${I('check')}Сделано</span><span class="tag tag-warn">Отложено</span><span class="tag tag-bad tag-plain">${I('close')}Отказ</span></div></div>
  <div><span class="stage-label">Счётчики у заголовков</span><div class="row" style="margin-top:10px;gap:20px"><h4 style="font-size:var(--t-h3);display:flex;gap:8px;align-items:center">Записи <span class="count">${d.scene.visits.length}</span></h4><h4 style="font-size:var(--t-h3);display:flex;gap:8px;align-items:center">Обещали написать <span class="count count-accent">${d.scene.agreements.length}</span></h4></div></div>
  <div><span class="stage-label">Подсказки клавиш — только на ноутбуке</span><div class="row" style="margin-top:10px;gap:14px;font-size:var(--t-sm);color:var(--ink-2)"><span><kbd>/</kbd> поиск</span><span><kbd>N</kbd> новая запись</span><span><kbd>↑</kbd> <kbd>↓</kbd> по строкам</span><span><kbd>Esc</kbd> закрыть</span></div></div>
</div>
<div class="stage stage-plain col" style="gap:18px">
  <div><span class="stage-label">Строка метаданных</span><div class="meta" style="margin-top:10px"><span>${I('today')}${dm(c.lastVisit)}</span><span>${I('syringe')}${c.lastService}</span><span>${I('batch')}Партия B</span><span>${I('camera')}2 фото</span></div></div>
  <hr class="dash">
  <div><span class="stage-label">Аватар: инициалы, четыре спокойных тона</span><div class="row" style="margin-top:10px">${d.clients.slice(0, 6).map((x, i) => `<span class="avatar ${['', 't2', 't3', 't4'][i % 4]}" data-tip="${x.name}">${initials(x.name)}</span>`).join('')}<span class="avatar avatar-lg">${initials(d.dilnoza.name)}</span><span class="avatar avatar-sm t4">+${d.clients.length - 6}</span></div></div>
  <hr class="dash">
  <div><span class="stage-label">Сообщение в потоке</span><div class="col" style="margin-top:10px;gap:8px">
    <div class="banner banner-info">${I('info')}<div><b>Курс идёт.</b> Сделано 2 из 4, аванса хватает ещё на две процедуры.</div></div>
    <div class="banner banner-warn">${I('clock')}<div><b>Партия B заканчивается ${dm(d.batches.find((b) => b.label === 'B' && b.prepId === 'p-ha').expires)} 2028.</b> Осталось ${d.batches.find((b) => b.label === 'B' && b.prepId === 'p-ha').left} шприца.</div></div>
    <div class="banner banner-bad">${I('offline')}<div><b>Нет связи.</b> Приём не сохранён, введённое на месте.</div><button class="btn btn-sm" type="button">Повторить</button></div>
  </div></div>
</div></div>
<div class="sub"><h3>Полоса доли и ход</h3></div>
<div class="g3">
  <div class="card card-pad rv"><div class="label" style="margin-bottom:10px">Курс: сделано 2 из 4</div><div class="meter rv-meter"><i style="--v:50"></i></div></div>
  <div class="card card-pad rv" style="--i:1"><div class="label" style="margin-bottom:10px">Партия B: осталось 4 из 5</div><div class="cells">${[0, 1, 2, 3, 4].map((i) => `<i class="${i === 0 ? 'u' : ''}"></i>`).join('')}</div></div>
  <div class="card card-pad rv" style="--i:2"><div class="label" style="margin-bottom:10px">Загрузка фото <em>62 %</em></div><div class="meter rv-meter"><i style="--v:62"></i></div></div>
</div>`;
    },
  },
  {
    id: 'navigation', group: 'Компоненты', title: 'Навигация',
    lead: 'Пять разделов: Сегодня, Клиенты, Препараты, Финансы, Аналитика. На телефоне — нижняя панель, на ноутбуке (от 1000 px) — боковая панель слева. Активный пункт: синяя подложка и залитый знак. Профиль — внизу боковой панели и в шапке на телефоне.',
    html: ({ d }) => `
<div class="g2" style="align-items:start">
  <div class="stage"><span class="stage-label">Телефон: нижняя панель</span>
    <div style="max-width:400px;margin:14px auto 0;border:1px solid var(--line);border-radius:22px;overflow:hidden;background:var(--surface)">
      <div style="height:90px;display:grid;place-items:center;color:var(--ink-4);font-size:var(--t-xs)">содержание экрана</div>
      <nav class="tabbar" aria-label="Разделы"><button type="button" aria-current="page">${I('today')}Сегодня</button><button type="button">${I('clients')}Клиенты</button><button type="button">${I('stock')}Препараты</button><button type="button">${I('finance')}Финансы</button><button type="button">${I('bars')}Аналитика</button></nav>
    </div>
    <p class="cap">Высота 56 px плюс нижняя безопасная зона. Подпись 11 px · 650. Панель плотная: поверхность на 97 %, размытие 24 px и мягкая тень сверху — текст под ней не просвечивает. Пока на телефоне открыта клавиатура, панель прячется.</p>
  </div>
  <div class="stage"><span class="stage-label">Ноутбук: боковая панель</span>
    <div style="display:grid;grid-template-columns:220px 1fr;margin-top:14px;border:1px solid var(--line);border-radius:16px;overflow:hidden;background:var(--surface);min-height:300px">
      <nav class="side" aria-label="Разделы"><div class="side-brand">Glow Data</div>
        <a href="#navigation" aria-current="page">${I('today')}Сегодня<span class="count">${d.scene.visits.length}</span></a><a href="#navigation">${I('clients')}Клиенты<span class="count">${d.clients.length}</span></a><a href="#navigation">${I('stock')}Препараты</a><a href="#navigation">${I('finance')}Финансы</a><a href="#navigation">${I('bars')}Аналитика</a>
        <div class="side-foot"><a href="#navigation" class="side-prof"><span class="av-ini">ОР</span><span>Ойдин Рашидова<small>Кабинет на Чиланзаре</small></span></a></div></nav>
      <div style="display:grid;place-items:center;color:var(--ink-4);font-size:var(--t-xs)">содержание</div>
    </div>
    <p class="cap">Ширина 220 px, на 1024 px сворачивается до 64 px с одними знаками. Счётчики — тихий текст справа, без плашек. Внизу — профиль: тема, «Имя и кабинет», «Первые шаги», «Выйти». Отдельного экрана «Настройки» нет.</p>
  </div>
</div>
<div class="sub"><h3>Вкладки внутри экрана</h3></div>
<div class="stage stage-plain" data-tabs>
  <div class="tabs" role="tablist"><button type="button" role="tab" data-v="h" aria-selected="true">История<span class="count">3</span></button><button type="button" role="tab" data-v="p" aria-selected="false">План</button><button type="button" role="tab" data-v="f" aria-selected="false">Фото<span class="count">6</span></button><button type="button" role="tab" data-v="m" aria-selected="false">Расчёты</button></div>
  <div class="tab-panel" data-panel="h" style="padding-top:16px"><p class="prose">Подчёркивание переезжает под выбранную вкладку за 240 мс. Содержимое проявляется со сдвигом 6 px. Стрелки влево и вправо переключают вкладки с клавиатуры.</p></div>
  <div class="tab-panel" data-panel="p" hidden style="padding-top:16px"><p class="prose">План: шаги курса с примерными окнами.</p></div>
  <div class="tab-panel" data-panel="f" hidden style="padding-top:16px"><p class="prose">Фото: пары «до и после» по визитам.</p></div>
  <div class="tab-panel" data-panel="m" hidden style="padding-top:16px"><p class="prose">Расчёты: платежи, начисления и остаток аванса.</p></div>
</div>`,
  },
  {
    id: 'overlays', group: 'Компоненты', title: 'Листы, меню, сообщения',
    lead: 'Всё, что появляется поверх экрана, приходит из понятного места и уходит туда же. Лист снизу тянется пальцем. Меню растёт от кнопки, которая его открыла.',
    html: ({ d, lib: { num } }) => `
<div class="g2" style="align-items:start">
  <div class="stage"><span class="stage-label">Лист снизу · живой: откройте и потяните вниз</span>
    <div class="sheet-host" style="max-width:380px;height:440px;margin:14px auto 0;border:1px solid var(--line);border-radius:28px;background:var(--surface)">
      <div style="padding:22px 18px"><div class="label">Клиент</div><h4 style="font-size:var(--t-h2);margin:4px 0 16px">${d.dilnoza.name}</h4><button class="btn btn-block" type="button" data-sheet-open>${I('batch')}Выбрать партию</button><p class="cap">Лист занимает до 86 % высоты. Фон затемняется, но остаётся виден.</p></div>
      <div class="sheet-scrim"></div>
      <div class="sheet" role="dialog" aria-modal="true" aria-label="Выбор партии" aria-hidden="true">
        <div class="sheet-grab"></div><h4>Партия препарата</h4><p style="font-size:var(--t-sm);color:var(--ink-3)">Ревиталь HA 2 мл</p>
        <div class="sheet-body col" style="gap:8px;padding-top:6px">
          <button type="button" class="batch" aria-pressed="true" data-sheet-close><span class="batch-letter">B</span><span><span class="appt-name">Партия B</span><span class="appt-sub" style="display:block">до февраля 2028 · 500 000 за шприц</span></span><span class="tag tag-accent">4 из 5</span></button>
          <button type="button" class="batch" disabled><span class="batch-letter">A</span><span><span class="appt-name">Партия A</span><span class="appt-sub" style="display:block">закончилась 24 октября</span></span><span class="tag">0 из 5</span></button>
          <button type="button" class="btn btn-ghost btn-block" data-sheet-close>Закрыть</button>
        </div>
      </div>
    </div>
  </div>
  <div class="col" style="gap:16px">
    <div class="stage stage-plain"><span class="stage-label">Меню: растёт от кнопки</span><div class="row" style="margin-top:12px;align-items:flex-start;gap:16px"><button class="icon-btn icon-btn-line is-hover" type="button" aria-label="Ещё">${I('more')}</button>
      <div class="menu pop" role="menu"><button type="button" role="menuitem">${I('edit')}Изменить запись<kbd>E</kbd></button><button type="button" role="menuitem">${I('today')}Перенести</button><button type="button" role="menuitem" class="is-hover">${I('send')}Написать клиенту</button><hr><button type="button" role="menuitem" class="danger">${I('reverse')}Обратная запись</button></div></div></div>
    <div class="stage stage-plain"><span class="stage-label">Подтверждение: только для необратимого</span><div class="dialog" role="alertdialog" aria-label="Подтверждение возврата" style="margin-top:12px"><h4>Вернуть ${num(400000)} сум?</h4><p>Возврат запишется отдельной строкой. Аванс клиента станет равен нулю, курс будет прерван.</p><div class="dialog-foot"><button class="btn btn-ghost" type="button">Отмена</button><button class="btn btn-danger" type="button" data-toast="Возврат 400 000 сум записан" data-toast-icon="refund" data-toast-action="Отменить">Вернуть</button></div></div></div>
    <div class="stage stage-plain"><span class="stage-label">Сообщение: одно действие, внизу по центру</span><div class="col" style="margin-top:12px;gap:8px"><div class="toast toast-static">${I('success')}<span>Приём закрыт. Аванс уменьшен на 1 000 000 сум.</span><button type="button">Открыть</button></div><div class="toast toast-static">${I('offline')}<span>Нет связи. Приём не сохранён, введённое на месте.</span><button type="button">Повторить</button></div></div>
      <div class="row" style="margin-top:12px"><button class="btn btn-sm" type="button" data-toast="Запись перенесена на 19 ноября" data-toast-icon="today" data-toast-action="Отменить">Показать сообщение</button><button class="btn btn-sm" type="button" data-toast="Нет связи. Приём не сохранён, введённое на месте." data-toast-icon="offline" data-toast-sticky>Показать ошибку</button><span class="btn btn-sm btn-ghost" tabindex="0" data-tip="Подсказка — единственная перевёрнутая поверхность. Появляется через 320 мс, у соседних — сразу.">Наведите: подсказка</span></div></div>
  </div>
</div>`,
  },
  layers,
  {
    id: 'photos', group: 'Компоненты', title: 'Фото до и после',
    lead: 'Снимок показывается целиком, в исходных пропорциях, на нейтральном фоне. Сравнение — ползунком. Увеличение — двойным касанием, щипком или колесом с Ctrl.',
    html: ({ assets }) => `
<div class="g2" style="align-items:start">
  <div class="stage"><span class="stage-label">Сравнение ползунком · ведите пальцем или стрелками</span>
    <div class="ba" style="max-width:420px;margin:14px auto 0" tabindex="0" role="slider" aria-label="Граница между снимками до и после" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50">
      <img src="${assets.after}" alt="После: 19 ноября, анфас"><img class="ba-top" src="${assets.before}" alt="До: 10 сентября, анфас">
      <span class="photo-tag">До · 10 сентября</span><span class="photo-tag r">После · 19 ноября</span>
      <span class="ba-line"></span><span class="ba-knob">${I('compare')}</span>
    </div>
    <p class="cap">Оба снимка лежат друг на друге, верхний обрезается по линии. Двойное нажатие возвращает границу в середину. Учебные снимки: лицо создано программой, такого человека нет.</p>
  </div>
  <div class="stage zoom-wrap"><span class="stage-label">Увеличение · двойное касание, щипок, Ctrl + колесо</span>
    <div class="zoomer" style="max-width:340px;margin:14px auto 0" tabindex="0" role="img" aria-label="Снимок после процедуры. Плюс и минус меняют масштаб, стрелки двигают.">
      <img src="${assets.after}" alt="" draggable="false">
      <div class="zoom-hud"><span class="photo-tag" data-zoom>×1,0</span></div>
    </div>
    <div class="row" style="justify-content:center;margin-top:12px"><span class="btn-group"><button class="btn btn-sm" type="button" data-z="out" aria-label="Уменьшить">${I('minus')}</button><button class="btn btn-sm" type="button" data-z="reset">Сбросить</button><button class="btn btn-sm" type="button" data-z="in" aria-label="Увеличить">${I('plus')}</button></span></div>
    <p class="cap">Масштаб от 1 до 4. Снимок не выходит за края рамки. Обычная прокрутка страницы не перехватывается.</p>
  </div>
</div>
<div class="sub"><h3>Лента снимков визита</h3><p>Отношение сторон 4 : 5. Подпись типа — на снимке. Пустое место — приглашение снять.</p></div>
<div class="stage stage-plain"><div class="g4" style="max-width:720px">
  <button type="button" class="photo" aria-label="Открыть снимок «до»"><img src="${assets.before}" alt="До, анфас" loading="lazy"><span class="photo-tag">До</span></button>
  <button type="button" class="photo" aria-label="Открыть снимок «после»"><img src="${assets.after}" alt="После, анфас" loading="lazy"><span class="photo-tag">После</span></button>
  <div class="photo"><span class="sk" style="position:absolute;inset:0;border-radius:0"></span><span class="photo-tag">Загрузка 62 %</span></div>
  <button type="button" class="photo photo-add">${I('camera', 'i-24')}<span>Снять<br>«контроль»</span></button>
</div></div>`,
  },
  {
    id: 'domain', group: 'Компоненты', title: 'Карточки приёма',
    lead: 'Главные предметы продукта: запись, договорённость, партия, шаг плана. Каждая карточка отвечает на один вопрос и читается за секунду.',
    html: ({ d, lib: { money, num, dm, range, initials } }) => {
      const vs = d.scene.visits;
      const bs = d.batches.filter((b) => b.left > 0).slice(0, 3);
      const p = d.dilnoza.plan;
      return `<div class="g2" style="align-items:start">
<div class="stage col"><span class="stage-label">Запись дня: прошла · идёт · впереди · с долгом</span>
  ${vs.slice(0, 4).map((v, i) => `<button type="button" class="appt ${i === 0 ? 'is-done' : ''} ${v.firstName === 'Дилноза' ? 'is-now' : ''}"><div class="appt-time">${v.time}<small>${v.minutes} мин</small></div><div style="min-width:0"><div class="appt-name">${v.client}</div><div class="appt-sub">${v.service}${v.firstName === 'Дилноза' ? ' · 3 из 4' : ''}</div></div><div class="appt-end">${i === 0 ? `<span class="tag tag-good tag-plain">${I('check')}Закрыт</span>` : v.firstName === 'Дилноза' ? '<span class="tag tag-accent tag-live">Сейчас</span>' : v.balanceBefore < 0 ? `<span class="tag tag-bad">Долг ${num(-v.balanceBefore)}</span>` : v.balanceBefore > 0 ? `<span class="tag tag-accent">Аванс ${num(v.balanceBefore)}</span>` : `<span class="tag">Записан</span>`}</div></button>`).join('')}
</div>
<div class="col" style="gap:16px">
  <div class="stage stage-plain"><span class="stage-label">Договорённости: кому обещали написать</span>
    <div style="margin-top:6px">${d.scene.agreements.slice(-3).reverse().map((a, i) => `<div class="agree ${i === 2 ? 'is-done' : ''}"><label class="check"><input type="checkbox" ${i === 2 ? 'checked' : ''} aria-label="Отметить сделанным"><span class="box">${I('check')}</span></label><div style="flex:1;min-width:0"><div class="agree-t">${a.client}</div><div class="agree-s">${a.text} · ${range(a.from, a.to)}</div></div>${a.overdue && i !== 2 ? '<span class="tag tag-warn">Срок прошёл</span>' : i === 2 ? '' : '<span class="tag tag-accent">Сегодня</span>'}</div>`).join('')}</div></div>
  <div class="stage stage-plain"><span class="stage-label">Партия: буква, срок, остаток</span>
    <div class="col" style="gap:8px;margin-top:12px">${bs.map((b, i) => `<button type="button" class="batch" aria-pressed="${i === 0}"><span class="batch-letter">${b.label}</span><span style="min-width:0"><span class="appt-name">${b.prep}</span><span class="appt-sub" style="display:block">серия ${b.series} · до ${dm(b.expires)} ${b.expires.slice(0, 4)}</span></span>${b.qty > 6 ? `<span class="tag tag-accent">${b.left} из ${b.qty}</span>` : `<span class="cells" data-tip="Осталось ${b.left} из ${b.qty}">${Array.from({ length: b.qty }, (_, k) => `<i class="${k < b.qty - b.left ? 'u' : ''}"></i>`).join('')}</span>`}</button>`).join('')}</div></div>
</div></div>
<div class="sub"><h3>Клиент в списке и шаг плана</h3></div>
<div class="g2" style="align-items:start">
  <div class="card" style="padding:6px">${[d.clients[0], d.debtors[0], d.advances[0], d.clients[12]].map((c) => `<button type="button" class="lrow"><span class="avatar">${initials(c.name)}</span><span class="lrow-main"><span class="lrow-t">${c.name}</span><span class="lrow-s">${c.lastService ?? 'Ещё не была'} · ${c.lastVisit ? dm(c.lastVisit) : ''}</span></span><span class="lrow-end">${c.balance > 0 ? `<span class="tag tag-accent">Аванс ${num(c.balance)}</span>` : c.balance < 0 ? `<span class="tag tag-bad">Долг ${num(-c.balance)}</span>` : `<span style="font-size:var(--t-xs);color:var(--ink-3)">${c.visits} визитов</span>`}</span>${I('chevron-right', 'chev')}</button>`).join('')}</div>
  <div class="card card-pad"><div class="label" style="margin-bottom:6px">${p.name} · ${d.dilnoza.name}</div>
    ${p.steps.map((s) => { const st = s.statusOnToday || s.status; const done = st === 'сделано'; return `<div class="agree agree-plan"><span class="avatar avatar-sm ${done ? 't2' : 't4'}">${s.n}</span><div style="flex:1;min-width:0"><div class="agree-t">Процедура ${s.n}</div><div class="agree-s">${done ? dm(s.visitId ? d.dilnoza.ledger.filter((l) => l.o === 1)[s.n - 1].date : s.from) : range(s.from, s.to) + ' · примерно'}${s.moved ? ' · ' + s.moved.toLowerCase() : ''}</div></div>${done ? `<span class="tag tag-good tag-plain">${I('check')}Сделано</span>` : '<span class="tag tag-accent">Согласовано</span>'}<span class="agree-price">${money(s.price)}</span></div>`; }).join('')}
  </div>
</div>`;
    },
  },
  {
    id: 'states', group: 'Компоненты', title: 'Атлас состояний',
    lead: 'Каждый элемент во всех состояниях в обеих темах. Колонки одинаковые: если клетка пуста, значит, такого состояния у элемента нет по смыслу.',
    html: () => {
      const cols = ['Обычное', 'Наведение', 'Нажатие', 'Фокус', 'Заполнено', 'Ошибка', 'Недоступно', 'Загрузка', 'Успех'];
      const b = (cls, t, extra = '') => `<button type="button" class="btn ${cls}" ${extra} tabindex="-1">${t}</button>`;
      const inp = (cls, v = '', ph = 'Имя') => `<div class="input ${cls}" style="width:128px"><input tabindex="-1" type="text" value="${v}" placeholder="${ph}" aria-label="Образец поля" ${cls.includes('is-disabled') ? 'disabled' : ''}>${cls.includes('is-ok') ? I('check') : ''}</div>`;
      const mon = (cls, v = '') => `<div class="input input-money ${cls}" style="width:128px"><input tabindex="-1" type="text" value="${v}" placeholder="0" aria-label="Образец суммы" ${cls.includes('is-disabled') ? 'disabled' : ''}><span class="unit">сум</span></div>`;
      const ck = (a = '', boxStyle = '') => `<label class="check"><input type="checkbox" tabindex="-1" ${a} aria-label="Образец флажка"><span class="box" style="${boxStyle}">${I('check')}</span></label>`;
      const swt = (a = '', st = '') => `<label class="switch"><input type="checkbox" tabindex="-1" ${a} aria-label="Образец выключателя"><span class="track" style="${st}"></span></label>`;
      const chip = (cls, a = '') => `<button type="button" class="chip ${cls}" tabindex="-1" ${a}>С авансом</button>`;
      const bt = (cls, a = '', st = '') => `<button type="button" class="batch ${cls}" tabindex="-1" ${a} style="${st};width:150px;padding:8px 10px;gap:8px"><span class="batch-letter" style="width:30px;height:30px;border-radius:9px;font-size:.875rem">B</span><span class="appt-name" style="font-size:var(--t-sm)">Партия B</span><span></span></button>`;
      const ring = 'outline:2px solid var(--focus);outline-offset:2px';
      const rows = [
        ['Главная кнопка', [b('btn-primary', 'Завершить'), b('btn-primary is-hover', 'Завершить'), b('btn-primary is-press', 'Завершить'), b('btn-primary is-focus', 'Завершить'), '', '', b('btn-primary', 'Завершить', 'disabled'), b('btn-primary', 'Закрываем', 'aria-busy="true"'), `<button type="button" class="btn is-done" tabindex="-1">${I('check')}Закрыт</button>`]],
        ['Вторая кнопка', [b('', 'Перенести'), b('is-hover', 'Перенести'), b('is-press', 'Перенести'), b('is-focus', 'Перенести'), '', '', b('', 'Перенести', 'disabled'), b('', 'Переносим', 'aria-busy="true"'), `<button type="button" class="btn is-done" tabindex="-1">${I('check')}Перенесено</button>`]],
        ['Тихая и опасная', [b('btn-ghost', 'Отмена'), b('btn-ghost is-hover', 'Отмена'), b('btn-ghost is-press', 'Отмена'), b('btn-ghost is-focus', 'Отмена'), '', b('btn-danger is-hover', 'Вернуть'), b('btn-ghost', 'Отмена', 'disabled'), '', '']],
        ['Поле', [inp(''), inp('is-hover'), '', inp('is-focus'), inp('', 'Дилноза'), inp('is-error', '', 'Имя'), inp('is-disabled', 'Дилноза'), inp('is-loading', 'Дил'), inp('is-ok', 'Дилноза')]],
        ['Денежное поле', [mon(''), mon('is-hover'), '', mon('is-focus'), mon('', '500 000'), mon('is-error', '4 000 000'), mon('is-disabled', '0'), '', mon('is-ok', '500 000')]],
        ['Флажок', [ck(), ck('', 'border-color:var(--ink-3)'), ck('', 'transform:scale(.92)'), ck('', ring), ck('checked'), ck('', 'border-color:var(--bad)'), ck('disabled'), '', ck('checked')]],
        ['Выключатель', [swt(), swt('', 'background:var(--ink-4)'), '', swt('', ring), swt('checked'), '', swt('disabled'), '', swt('checked')]],
        ['Метка-фильтр', [chip(''), chip('is-hover'), chip('is-press'), chip('is-focus'), chip('is-on'), '', chip('', 'disabled'), '', '']],
        ['Выбор партии', [bt(''), bt('', '', 'border-color:var(--line-strong)'), '', bt('', '', ring), bt('is-on'), '', bt('', 'disabled'), '', '']],
      ];
      const matrix = (t) => `<div data-theme="${t}" class="atlas-pane"><span class="duo-tag">${t === 'light' ? 'Светлая' : 'Тёмная'}</span><div class="atlas-scroll"><table class="atlas"><thead><tr><th></th>${cols.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map(([n, cells]) => `<tr><th scope="row">${n}</th>${cells.map((c) => `<td>${c || '<span class="atlas-na">—</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
      return `<div class="atlas-wrap">${matrix('light')}${matrix('dark')}</div>
<p class="cap">Образцы в атласе не нажимаются: состояния зафиксированы классами. Живые версии — в главах выше. Всего ${rows.reduce((n, r) => n + r[1].filter(Boolean).length, 0)} состояний на тему.</p>
<div class="sub"><h3>Правила состояний</h3></div>
<div class="spec"><div class="spec-scroll"><table><thead><tr><th>Состояние</th><th>Что меняется</th><th>Чего не делаем</th></tr></thead><tbody>
<tr><td>Наведение</td><td>Фон и граница на один шаг темнее. Только при точном указателе</td><td>Не поднимаем и не увеличиваем элемент</td></tr>
<tr><td>Нажатие</td><td>Сжатие 0,97 и ещё более тёмный фон, сразу</td><td>Не ждём отпускания пальца</td></tr>
<tr><td>Фокус</td><td>Кольцо 2 px цветом <code>focus</code> с отступом 2 px. У поля — кольцо 3 px вокруг границы</td><td>Не убираем кольцо «для красоты»</td></tr>
<tr><td>Выбрано</td><td>Синяя подложка и синяя граница или залитый знак</td><td>Не обозначаем выбор одним цветом текста</td></tr>
<tr><td>Ошибка</td><td>Красная граница, розовая подложка, подпись с причиной под полем</td><td>Не очищаем поле и не показываем код</td></tr>
<tr><td>Недоступно</td><td>Приглушённые фон и текст, форма остаётся</td><td>Не прячем элемент: видно, что действие существует</td></tr>
<tr><td>Загрузка</td><td>Кружок на месте знака, подпись называет действие, ширина не прыгает</td><td>Не блокируем весь экран</td></tr>
<tr><td>Успех</td><td>Зелёная подложка и галочка на 1,8 с, затем обычный вид</td><td>Не показываем отдельное окно «Успешно»</td></tr>
</tbody></table></div></div>`;
    },
  },
  reference,
];
