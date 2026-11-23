// Издание 8: главы разделов приложения — «Клиенты», «Аналитика», «Препараты».
// Описывают то, что построено в web/ (чаты K, F, G, D). Числа — из демо-кабинета (v8data.mjs), по 23.11.2026.
import { I, seg, cc, key } from './kit.mjs';

const G = 'Разделы';
const MG = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const spec = (head, rows) => `<div class="spec"><div class="spec-scroll"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
const dd = (yes, body, note) => `<div class="dd ${yes ? 'dd-yes' : 'dd-no'}"><div class="dd-body">${body}</div><div class="dd-note">${I(yes ? 'check' : 'close')}<span>${note}</span></div></div>`;
const dm = (iso) => `${Number(iso.slice(8))} ${MG[Number(iso.slice(5, 7)) - 1]}`;
const face = (id, cls = '') => `<span class="face ${cls}" style="background-image:var(--f-${id}-ava)" aria-hidden="true"></span>`;
const pill = (st, label) => `<span class="st-pill st-${st}"><i></i>${label}</span>`;
const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c; };
const tile = (l, v, note, cls = '') => `<div class="v8-tile ${cls}"><span class="kpi-l">${l}</span><span class="v8-tv">${v}</span><span class="v8-tn">${note}</span></div>`;
const phone = (inner, label) => `<div class="mini-phone v8-phone" role="img" aria-label="${label}"><div class="mp-notch"></div>${inner}</div>`;

/* ======================== Клиенты ======================== */
const clients = {
  id: 'clients-area', group: G, title: 'Клиенты',
  lead: 'Раздел, в котором косметолог проводит больше всего времени после «Сегодня». Четыре вида одного списка, статус, который считается сам, сегменты со счётчиками, быстрый просмотр и карточка «360». Образец живой: 35 клиентов демо-кабинета, у каждого своё вымышленное лицо.',
  html: ({ v8, lib: { money, num, short } }) => {
    const P = v8.pulse, S = v8.segCounts, ppl = v8.people;
    const dil = ppl.find((p) => p.id === 'c-01');
    const segs = [['all', 'Все'], ['due', 'Пора написать'], ['debt', 'Должники'], ['booked', 'Записаны'], ['new', 'Новые'], ['course', 'На курсе'], ['regular', 'Постоянные'], ['lost', 'Давно не были'], ['advance', 'С авансом'], ['birthday', 'День рождения скоро']];
    const debtSum = -ppl.filter((p) => p.balance < 0).reduce((n, p) => n + p.balance, 0);
    const statusRows = [
      ['course', 'На курсе', 'Идёт план процедур, и в нём остались шаги. Проверяется первым', 'Идёт план процедур, в нём остались шаги.', '<code>--s3</code>'],
      ['new', 'Новый', 'Ни одного визита или один визит не дальше 60 дней назад', 'Один визит за последние 60 дней или ещё ни одного.', '<code>--accent</code>'],
      ['regular', 'Постоянный', 'Есть запись впереди — или ни одно правило ниже не сработало', 'Ходит в своём ритме или уже записан.', '<code>--good</code>'],
      ['lost', 'Давно без визита', 'Не было больше max(120 дней; 3 × ритм)', 'Не было больше 120 дней и больше трёх обычных интервалов.', '<code>--ink-4</code>, текст <code>--ink-3</code>'],
      ['due', 'Пора написать', 'Прошло не меньше ритма и запаса: ритм + max(7; ритм ÷ 4) дней, записи нет', 'Прошло больше обычного интервала между визитами и ещё неделя, записи нет.', '<code>--warn</code>'],
    ];
    const H = v8.historyOf('c-01');
    const hKinds = [['all', 'Всё'], ['visit', 'Приёмы'], ['booking', 'Записи'], ['money', 'Деньги'], ['agreement', 'Договорённости'], ['note', 'Заметки'], ['photo', 'Фото']];
    const hIco = { visit: 'syringe', booking: 'today', money: 'cash', agreement: 'agreement', note: 'edit', photo: 'camera' };
    let lastDay = '';
    const hist = H.filter((e) => e.date <= v8.today || e.kind === 'booking').map((e) => { const show = e.date !== lastDay; lastDay = e.date; return `<li class="hf-e" data-k="${e.kind}"><span class="hf-d">${show ? `<b>${dm(e.date)}</b>` : ''}</span><span class="hf-i">${I(hIco[e.kind])}</span><span class="hf-t"><b>${e.title}</b><small>${e.sub}</small></span>${e.amount ? `<span class="hf-m">${money(e.amount, { sign: true, tone: true })}</span>` : ''}</li>`; }).join('');
    const tagsHtml = (p) => p.tags.slice(0, 3).map((t) => `<span class="tag tag-line tag-plain">${t}</span>`).join('') + (p.tags.length > 3 ? `<span class="tag tag-line tag-plain">+${p.tags.length - 3}</span>` : '');
    return `
<div class="stage stage-flush v8-cl" data-clients>
  <div class="v8-head"><div><h3 class="v8-h">Клиенты</h3><p class="v8-sub">В базе ${P.all} клиентов · ${S.due} пора написать · ${S.debt} с долгом</p></div><button type="button" class="btn btn-primary btn-sm">${I('plus')}<span>Новый клиент</span></button><span class="avatar avatar-sm v8-me" aria-hidden="true">ОР</span></div>
  <div class="v8-tiles fade-row" tabindex="0" role="region" aria-label="Сводка. Прокручивается вбок">
    ${tile('Всего клиентов', P.all, `+${P.new30} за 30 дней`)}
    ${tile('Новые за 30 дней', P.new30, `до этого ${P.newPrev}`)}
    ${tile('Вернулись за 30 дней', P.back30, `${I('arrow-up-right', 'i-16')}до этого ${P.backPrev}`)}
    ${tile('Средний чек, 30 дней', `${num(P.avg30)}<i>сум</i>`, `${I('arrow-up-right', 'i-16')}до этого ${short(P.avgPrev)}`, 'v8-money')}
    <button type="button" class="v8-tile v8-tile-btn" data-c-seg="due" aria-pressed="false"><span class="kpi-l">Пора написать</span><span class="v8-tv" style="color:var(--warn)">${P.due}</span><span class="v8-tn">по обычному интервалу</span></button>
  </div>
  <div class="v8-bar">
    <label class="input v8-search">${I('search')}<input type="search" data-c-find placeholder="Поиск клиента" aria-label="Поиск клиента: имя, 3 цифры телефона или метка" autocomplete="off"><kbd>/</kbd></label>
    ${seg('cview', [['list', `${I('menu')}Карточки`], ['table', `${I('table')}Таблица`], ['board', `${I('columns')}Доска`], ['gallery', `${I('compare')}До и после`]], 'Вид списка', 'seg-sm v8-views fade-row')}
  </div>
  <div class="v8-chips fade-row" role="group" aria-label="Сегменты">${segs.map(([k, t]) => `<button type="button" class="chip" data-c-seg="${k}" aria-pressed="${k === 'all'}" ${S[k] === 0 && k !== 'all' ? 'hidden' : ''}>${t}<span class="count${k === 'due' ? ' count-warn' : k === 'debt' ? ' count-bad' : ''}">${S[k]}</span></button>`).join('')}</div>
  <p class="v8-hint" data-c-hint hidden></p>
  <div class="v8-work"><div class="v8-list" data-c-list aria-live="polite"></div><aside class="v8-peek" data-c-peek aria-label="Быстрый просмотр" hidden></aside></div>
</div>
<p class="cap">Нажмите на строку: на ноутбуке клиент открывается справа, не уходя со списка; второе нажатие — карточка. Уже 1100 px быстрого просмотра нет, строка сразу ведёт в карточку. Сегмент «Давно не были» скрыт: в демо таких клиентов 0, а пустой чип не показывается.</p>

<div class="sub"><h3>Статус считается сам</h3><p>Косметолог статус не ставит. Ритм — обычный интервал между визитами, но не меньше 14 дней; при одном визите — 45 дней. Правила проверяются сверху вниз, первое совпадение — статус.</p></div>
${spec(['Статус', 'Правило', 'Подсказка в приложении', 'Цвет точки', 'В демо'], statusRows.map(([k, l, r, h, c]) => [pill(k, l), r, `«${h}»`, c, String(ppl.filter((p) => p.status === k).length)]))}

<div class="sub"><h3>Четыре вида одного списка</h3><p>Вид запоминается на устройстве, отбор — в адресе страницы: ссылку «должники, по долгу» можно отправить себе.</p></div>
${spec(['Вид', 'Что в строке', 'Когда брать'], [
  ['Карточки', 'Лицо с точкой статуса, имя и значки (противопоказания, договорённость, день рождения), вторая строка по сегменту, до трёх меток и «+N», справа статус и долг или аванс', 'Каждый день: кого позвать, кто должен'],
  ['Таблица', 'Колонка «Клиент» закреплена (от 220 px). Колонки выбираются: статус, телефон, последний визит, запись, визитов, выручка, средний чек, расчёты, ритм, метки, источник, день рождения', 'Сверка и сортировка на ноутбуке. Уже 620 px становится карточками'],
  ['Доска', 'Колонки по статусам: пять на широком экране, на узком — три или две, ниже переносом. У «На курсе» — «План: 3 из 4» и полоса. Пустая колонка — «Пока никого», тоном <code>--ink-3</code>', 'Посмотреть базу целиком: сколько на курсе, сколько пора позвать'],
  ['До и после', 'Пара фото, подписи «До» и «После», строка «дата · ракурс · услуга». Внизу — «Ещё у N клиентов нет пары фото «до и после»»', 'Показать результат клиенту или выбрать фото для отзыва'],
])}

<div class="sub"><h3>Карточка «360»</h3><p>Одна страница о клиенте: шапка, семь чисел, вкладки. Образец — Дилноза из контрольного примера.</p></div>
<div class="stage stage-flush v8-card" data-card360 data-tabs>
  <div class="v8-c-head">
    <div class="v8-c-who">${face('c-01', 'face-lg')}<div><h3 class="v8-h">${dil.name}</h3><p class="v8-sub">${dil.phone} · ${dil.source}</p></div></div>
    <div class="v8-c-act"><button type="button" class="btn btn-sm">${I('phone')}<span>Позвонить</span></button><button type="button" class="btn btn-sm btn-primary">${I('plus')}<span>Записать</span></button></div>
  </div>
  <div class="v8-c-meta">${pill(dil.status, dil.statusLabel)}<span>Обычно раз в ${dil.rhythm} дней · последний визит ${dil.since} дня назад</span>${dil.tags.map((t) => `<span class="tag tag-line tag-plain">${I('tag')}${t}</span>`).join('')}</div>
  <div class="banner banner-warn v8-c-contra">${I('shield')}<div><b>Противопоказания.</b> ${dil.contra}</div></div>
  <div class="v8-c-nums fade-row" tabindex="0" role="region" aria-label="Главные числа клиента. Прокручиваются вбок">
    ${[['Выручка всего', money(dil.revenue), ''], ['Визитов', dil.visits, ''], ['Следующий визит', `≈ ${dm(addD(dil.last, dil.rhythm))}`, 'по ритму, записи нет'], ['Средний чек', money(dil.avg), ''], ['Первый визит', dm(dil.firstVisit), ''], ['Последний визит', dm(dil.last), `${dil.since} дня назад`], ['Обычный интервал', `${dil.interval} дней`, 'между визитами']].map(([l, v, n]) => `<div><span class="kpi-l">${l}</span><b>${v}</b>${n ? `<small>${n}</small>` : ''}</div>`).join('')}
  </div>
  <div class="tabs v8-c-tabs" role="tablist" aria-label="Разделы карточки">${[['ov', 'Обзор'], ['hist', 'История', H.length], ['photo', 'Фото', dil.pairs.length * 2], ['pay', 'Расчёты']].map(([k, t, n], i) => `<button type="button" role="tab" aria-selected="${i === 0}" data-v="${k}">${t}${n ? `<span class="count">${n}</span>` : ''}</button>`).join('')}</div>
  <div class="v8-c-panel" data-panel="ov">
    <div class="v8-c-grid">
      <section class="card card-pad"><h4 class="v8-h4">${I('bell')}Сейчас важно</h4>
        <ul class="v8-now"><li>${I('course')}<span>${dil.plan.name}: сделано ${dil.plan.done} из ${dil.plan.total}. Следующий шаг — 10–17 декабря.<button type="button" class="btn btn-sm">${I('edit')}<span>План</span></button></span></li><li>${I('sparkle')}<span>День рождения ${dm(dil.birthday)}, через ${dil.bIn} дней.</span></li></ul></section>
      <section class="card card-pad"><div class="v8-money2"><div class="v8-adv"><span class="kpi-l">Аванс</span><b>${money(dil.balance)}</b><span class="bal-bar"><i style="width:75%"></i><i style="width:25%"></i></span><small>Осталось <b>${num(dil.balance)} сум</b> · на услуги ушло ${num(dil.revenue)} сум из внесённых ${num(dil.revenue + dil.balance)} сум</small></div><div class="v8-debt"><span class="kpi-l">Долг</span><b>${money(0)}</b><small>Клиент ничего не должен</small></div></div></section>
      <section class="card card-pad"><h4 class="v8-h4">${I('edit')}Заметки о клиенте <span class="count">2</span></h4><p class="v8-sub">Закреплённые — сверху и в быстром просмотре списка.</p>
        <div class="v8-note is-pin">${I('lock', 'i-16')}<div><b>После процедуры — без солнца 3 дня. Напомнить про SPF.</b><small>10 сентября</small></div></div>
        <div class="v8-note"><div><b>Перенесла 05.11 на 19.11: командировка. Спрашивала про вечерние окна.</b><small>5 ноября</small></div></div></section>
      <section class="card card-pad"><h4 class="v8-h4">${I('agreement')}Договорённости</h4><p class="v8-sub">Открыто: ${dil.agreementsOpen} · выполнено: ${dil.agreementsDone}</p>
        <div class="v8-ag"><b>Написать о четвёртой процедуре</b><span class="tag tag-line tag-plain">${I('today')}10–17 декабря</span></div></section>
    </div>
  </div>
  <div class="v8-c-panel" data-panel="hist" hidden>
    <div class="v8-chips" role="group" aria-label="Что показать">${hKinds.filter(([k]) => k === 'all' || H.some((e) => e.kind === k)).map(([k, t], i) => `<button type="button" class="chip" data-h-k="${k}" aria-pressed="${i === 0}">${t}<span class="count">${k === 'all' ? H.length : H.filter((e) => e.kind === k).length}</span></button>`).join('')}</div>
    <h5 class="hf-year">2026</h5><ul class="hf">${hist}</ul>
  </div>
  <div class="v8-c-panel" data-panel="photo" hidden>
    <div class="ba-top"><div><b data-ba-date>${dm(dil.pairs.at(-1).date)}</b><small>${dil.pairs.at(-1).service} · ${dil.pairs.at(-1).angle}</small></div>${seg('ba', [['curtain', `${I('compare')}Шторка`], ['side', `${I('columns')}Рядом`]], 'Как сравнить')}</div>
    <div class="cba" data-cba data-mode="curtain" style="--p:50%">
      <span class="ba-img ba-before" style="background-image:var(--f-c-01-before)" role="img" aria-label="Фото до"></span>
      <span class="ba-img ba-after" style="background-image:var(--f-c-01-after)" role="img" aria-label="Фото после"></span>
      <span class="ba-lab ba-l">До</span><span class="ba-lab ba-r">После</span><span class="ba-line"><i>${I('chevron-left')}${I('chevron-right')}</i></span>
      <input type="range" min="0" max="100" value="50" aria-label="Шторка: сколько показать фото «до»" aria-valuetext="До — 50%">
    </div>
    <div class="ba-thumbs" role="group" aria-label="Другие визиты">${dil.pairs.map((p, i) => `<button type="button" aria-pressed="${i === dil.pairs.length - 1}" data-ba-day="${dm(p.date)}"><span style="background-image:var(--f-c-01-after)"></span>${dm(p.date)}</button>`).join('')}</div>
    <p class="cap">Тяните шторку или выберите другой визит. Стрелки сдвигают на 1 %, Home и End — до края. Выбор другого визита возвращает шторку на середину. В образце у всех трёх визитов один кадр: демо-лицо одно на клиента.</p>
  </div>
  <div class="v8-c-panel" data-panel="pay" hidden>
    ${dayGroups([
      ['2026-11-19', [['Начисление', 'Биоревитализация, приём 19 ноября', -1000000]]],
      ['2026-10-08', [['Начисление', 'Биоревитализация', -1000000]]],
      ['2026-09-10', [['Начисление', 'Биоревитализация', -1000000]]],
      ['2026-09-01', [['Оплата', 'Перевод · аванс за курс из 4 процедур', 4000000]]],
    ], money)}
  </div>
</div>

<div class="sub"><h3>«Сейчас важно» — порядок</h3><p>Список собирается сам из того, что уже есть в кабинете. Показываются только сработавшие пункты, порядок постоянный.</p></div>
${spec(['№', 'Пункт', 'Текст', 'Тон'], [
  ['1', 'Долг', '«Долг 300 000 сум. Клиент заплатил меньше стоимости услуг.» + «Принять оплату»', '<span class="tag tag-bad">bad</span>'],
  ['2', 'Запись', '«Запись 24 ноября — через 1 день. Прошлый раз: …» + «Открыть запись»', '<span class="tag tag-accent">accent</span>'],
  ['3', 'Пора написать / давно без визита', '«Пора написать. Последний визит …, обычно приходит раз в … Записи нет.» + способы связи', '<span class="tag tag-warn">warn</span>'],
  ['4', 'План', '«Курс биоревитализации: сделано 3 из 4. Следующий шаг — …»', '<span class="tag tag-accent">accent</span>'],
  ['5', 'Договорённость', 'Если её окно начинается в ближайшие 7 дней или срок прошёл', 'обычный'],
  ['6', 'День рождения', 'В ближайшие 14 дней', 'обычный'],
  ['7', 'Нет телефона', '«Телефона нет — добавьте его в блоке «О клиенте»»', 'тихий'],
  ['—', 'Ничего не сработало', '«Всё спокойно: долгов нет, следующий визит по ритму клиента — около …»', '<span class="tag tag-good">good</span>'],
])}

<div class="sub"><h3>История — одна лента</h3></div>
${spec(['Правило', 'Как'], [
  ['Виды событий', 'Приёмы, записи, деньги, договорённости, заметки, фото. Фильтр — чипами со счётчиком'],
  ['День', 'Дата пишется один раз на день, у первого события. События дня — плотно, новый день — с отступом'],
  ['С фильтром', 'Дата у каждого события: соседние события могут быть из разных дней'],
  ['Годы', 'Текущий год открыт, прошлые свёрнуты: «2025 · N событий»'],
])}

<div class="sub"><h3>На телефоне</h3></div>
<div class="g2" style="align-items:start">
  ${phone(`<div class="mp-head"><b>Клиенты</b><span class="btn btn-primary btn-sm" style="pointer-events:none">${I('plus')}Новый</span></div>
  <div class="v8-mp-chips"><span class="chip" aria-pressed="true">Все <span class="count">35</span></span><span class="chip">Пора написать <span class="count count-warn">3</span></span><span class="chip">Должники</span></div>
  ${ppl.slice(0, 5).map((p) => `<div class="v8-mp-row">${face(p.id)}<div><b>${p.name}</b><small>${dm(p.last)} · ${p.visits} ${plural(p.visits, 'визит', 'визита', 'визитов')}</small></div>${pill(p.status, p.statusLabel)}</div>`).join('')}
  <nav class="v8-mp-tab">${['Сегодня', 'Клиенты', 'Препараты', 'Финансы', 'Аналитика'].map((t, i) => `<span class="${i === 1 ? 'on' : ''}">${I(['today', 'clients', 'stock', 'finance', 'bars'][i])}${t}</span>`).join('')}</nav>`, 'Телефон: список клиентов карточками')}
  <div class="col">${spec(['Часть', 'Телефон', 'Ноутбук'], [
    ['Шапка', 'Заголовок, «Новый» и лицо — одной строкой; подзаголовок под ними во всю ширину', 'Так же, «Новый клиент» справа'],
    ['Сводка', 'Плитки листаются вбок с затуханием края; сумма целиком, чуть мельче', 'Пять плиток в ряд от 900 px'],
    ['Сегменты', 'Лента чипов, затухание у края, за которым есть ещё', 'Переносятся строками'],
    ['Имя', 'До двух строк целиком, без многоточия', 'Одна строка'],
    ['Быстрый просмотр', 'Нет — строка ведёт в карточку', 'Справа от списка, от 1100 px'],
    ['Семь чисел карточки', 'Одна строка, листается вбок; вкладки и «Сейчас важно» видны в первом экране', 'Строка из семи клеток'],
    ['Выбор нескольких', 'Панель над нижней панелью (74 px от низа)', 'Внизу по центру, 24 px от края'],
  ])}</div>
</div>

<div class="sub"><h3>Так и не так</h3></div>
<div class="g2">
  ${dd(false, `<div class="v8-dd-row">${face('c-07')}<div><b>Камила Абдуллае…</b><small>Ручной статус «VIP»</small></div></div>`, 'Имя с многоточием и статус, который ведут руками: через месяц он врёт')}
  ${dd(true, `<div class="v8-dd-row">${face('c-07')}<div><b>${ppl[6].name}</b><small>${dm(ppl[6].last)} · ${ppl[6].visits} ${plural(ppl[6].visits, 'визит', 'визита', 'визитов')}</small></div>${pill(ppl[6].status, ppl[6].statusLabel)}</div>`, 'Имя целиком, статус считается из визитов, плана и записей. Метки — отдельно, их ставит человек')}
  ${dd(false, `<div class="v8-tile" style="min-width:180px"><span class="kpi-l">Средний чек, 30 дней</span><span class="v8-tv">0,95<i>млн</i></span></div>`, 'Две цифры после запятой и сокращение там, где сумма помещается целиком')}
  ${dd(true, `<div class="v8-tile" style="min-width:180px"><span class="kpi-l">Средний чек, 30 дней</span><span class="v8-tv">${num(P.avg30)}<i>сум</i></span><span class="v8-tn">до этого ${short(P.avgPrev)}</span></div>`, 'Плитка — сумма целиком. Короткая форма — в мелкой строке сравнения, где места нет')}
</div>

<div class="sub"><h3>Правила раздела</h3></div>
${spec(['Правило', 'Как'], [
  ['Поиск', '«/» ставит курсор в поиск. Ищет по имени (и латиницей: «Dilnoza»), по 3 и больше цифрам телефона и по меткам'],
  ['Сегменты', `Чип со счётчиком; пустой чип скрыт, кроме «Все» и выбранного. У сегмента — подсказка строкой ниже, у «Должников» ещё «Всего долгов: ${num(debtSum)} сум»`],
  ['Фильтры', 'Лист «Фильтры»: последний визит, расчёты, метки, услуги, источник, «Ещё» (противопоказания, договорённость, фото, закреплённая заметка). Внизу «Сбросить» и «Показать N клиентов»'],
  ['Порядок и группы', 'Лист «Вид списка»: 8 порядков и «Обратный», 6 группировок, плотность, колонки таблицы; «Как было» возвращает исходное'],
  ['Выбор нескольких', '«N выбрано», «Все N», «Метка» (поставить или снять), «Телефоны» (копирует). Деньги и визиты массово не меняются'],
  ['Пусто', '«Никого не нашли.» — «Проверьте написание или ослабьте фильтры.» и «Сбросить отбор». Пустая база — «Пока никого.» и путь через «Сегодня»'],
  ['Деньги', 'В строке — коротко со знаком: «Долг 950 тыс». В карточке и плитках — целиком. Правка денег из списка невозможна'],
  ['Лица', 'Каждое фото — вымышленное, выдаётся по короткой ссылке после проверки прав. Нет фото — инициалы на тоне'],
])}`;
  },
};

function addD(iso, n) { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
// операции по дням: крупная дата, день недели, число операций; дата в строке не повторяется
export function dayGroups(groups, money) {
  const WD = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
  return `<div class="days">${groups.map(([date, ops]) => `<section class="day"><h5 class="day-h"><b>${dm(date)}</b><span>${WD[new Date(date + 'T00:00:00Z').getUTCDay()]} · ${ops.length} ${plural(ops.length, 'операция', 'операции', 'операций')}</span></h5>${ops.map(([t, s, a]) => `<div class="day-op"><span><b>${t}</b><small>${s}</small></span>${money(a, { sign: true, tone: true })}</div>`).join('')}</section>`).join('')}</div>`;
}

/* ======================== Аналитика ======================== */
const analytics = {
  id: 'analytics-area', group: G, title: 'Аналитика',
  lead: 'Ответы на вопросы косметолога, а не панель приборов: сколько клиентов, сколько принесли, правда ли после зарплаты приходят чаще, какой месяц лучший. Шесть вкладок, у каждого графика — вывод одной фразой и вид «Таблица». Образец считает 12 месяцев демо-кабинета, 1 декабря 2025 — 23 ноября 2026.',
  html: ({ v8, lib: { num, money, short } }) => {
    const A = v8.analytics, h = A.half, ms = A.months;
    const verdict = { 'нет': 'Разницы нет', 'да': 'Да, чаще', 'наоборот': 'Нет, реже', 'мало': 'Данных мало' }[h.verdict];
    const fd = (t, base) => `<div class="finding">${I('sparkle')}<div><b>${t}</b><small>${base}</small></div></div>`;
    const heat = (rows, cols, cell, title, colLab = (c) => c, lw = 92) => `<div class="hm" role="table" aria-label="${title}" style="--n:${cols.length};--lw:${lw}px"><div class="hm-row hm-cols" role="row"><span></span>${cols.map((c, i) => `<span role="columnheader">${colLab(c, i)}</span>`).join('')}</div>${rows.map((r) => `<div class="hm-row" role="row"><span role="rowheader">${r.label}</span>${r.cells.map((v, i) => cell(v, r, i)).join('')}</div>`).join('')}</div>`;
    const cellOf = (max) => (v, r, i) => (v == null ? '<i class="hm-c hm-pad" role="cell"></i>' : `<i class="hm-c" role="cell" style="--h:${(v / max).toFixed(3)}" data-tip="<div class='tip-h'>${r.tip ? r.tip(i) : ''}</div><b>${v}</b>"></i>`);
    const domMax = Math.max(...A.domHeat.flatMap((r) => r.cells.filter((x) => x != null)));
    const domRows = A.domHeat.map((r) => ({ ...r, tip: (i) => `${i + 1} ${MG[Number(r.key.slice(5)) - 1]} ${r.key.slice(0, 4)} · визитов` }));
    const WDN = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
    const wdMax = Math.max(...A.wdHeat.flat());
    const wdRows = A.wdHeat.map((cells, w) => ({ label: WDN[w], cells, tip: (i) => `${WDN[w]}, ${A.hours[i]}:00 · визитов за год` }));
    const busiest = A.wdAvg.indexOf(Math.max(...A.wdAvg)), WDF = ['понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу', 'воскресенье'];
    const svMax = Math.max(...A.svcRows.flatMap((s) => s.season));
    const svRows = A.svcRows.map((s) => ({ label: s.name, cells: s.season, tip: (i) => `${s.name} · ${ms[i].full} ${ms[i].year}` }));
    const tblMonths = `<table><thead><tr><th>Месяц</th><th class="num">Клиенты</th><th class="num">Новые</th><th class="num">Визиты</th><th class="num">Выручка</th><th class="num">Касса</th><th class="num">Средний чек</th></tr></thead><tbody>${ms.map((m) => `<tr><td>${m.full} ${m.year}${m.partial ? ' · неполный' : ''}</td><td class="num">${m.clients}</td><td class="num">${m.fresh}</td><td class="num">${m.visits}</td><td class="num">${num(m.revenue)}</td><td class="num">${num(m.cash)}</td><td class="num">${num(m.avg)}</td></tr>`).join('')}</tbody></table>`;
    const tblTiers = `<table><thead><tr><th>Месяц</th><th class="num">Дешёвые</th><th class="num">Средние</th><th class="num">Дорогие</th><th class="num">Средний чек</th></tr></thead><tbody>${A.tiers.map((t, i) => `<tr><td>${ms[i].full} ${ms[i].year}</td><td class="num">${t.cheap} %</td><td class="num">${t.mid} %</td><td class="num">${t.high} %</td><td class="num">${num(t.avg)}</td></tr>`).join('')}</tbody></table>`;
    const tblDom = `<table><thead><tr><th>Часть месяца</th><th class="num">Визитов</th><th class="num">В день</th></tr></thead><tbody>${A.dec.map((x) => `<tr><td>${x.a}–${x.b} числа</td><td class="num">${x.n}</td><td class="num">${x.perDay.toFixed(1).replace('.', ',')}</td></tr>`).join('')}<tr><td>1–15 числа</td><td class="num">${h.h1Visits}</td><td class="num">${h.perDay1.toFixed(1).replace('.', ',')}</td></tr><tr><td>16–31 числа</td><td class="num">${h.n - h.h1Visits}</td><td class="num">${h.perDay2.toFixed(1).replace('.', ',')}</td></tr></tbody></table>`;
    const tblNB = `<table><thead><tr><th>Месяц</th><th class="num">Новые</th><th class="num">Вернувшиеся</th></tr></thead><tbody>${ms.map((m) => `<tr><td>${m.full} ${m.year}</td><td class="num">${m.fresh}</td><td class="num">${m.back}</td></tr>`).join('')}</tbody></table>`;
    const decBest = [...A.dec].sort((a, b) => b.perDay - a.perDay)[0], decWorst = [...A.dec].sort((a, b) => a.perDay - b.perDay)[0];
    const priceMax = [...A.tiers].map((t, i) => ({ ...t, i })).filter((t) => ms[t.i].visits >= 8).sort((a, b) => b.avg - a.avg)[0];
    const srcMax = A.sources[0].revenue, svTop = A.svcRows[0];
    const tabs = [['m', 'Месяцы'], ['p', 'Цены'], ['h', 'Часть месяца'], ['w', 'Дни и часы'], ['c', 'Клиенты'], ['s', 'Услуги']];
    return `
<div class="v8-tiles v8-answers">
  ${tile('Клиентов за период', A.total.clients, `${A.total.visits} визитов`)}
  ${tile('Принесли', `${num(A.total.revenue)}<i>сум</i>`, `Средний чек ${num(A.total.avg)} сум`, 'v8-money')}
  ${tile('В первой половине месяца чаще?', verdict, `${h.visitsShare} % визитов при ${h.daysShare} % дней`, 'v8-word')}
  ${tile('Лучший месяц', `${A.best.full} ${A.best.year}`, `${num(A.best.revenue)} сум · ${A.best.clients} клиентов`, 'v8-word')}
</div>
<p class="cap">Ответы словами: значение никогда не переносится, на телефоне плитка-ответ — во всю ширину, подпись слева, ответ справа. «Сравнить не с чем» в каждой плитке не пишется.</p>

<div class="stage stage-flush v8-an" data-an data-tabs>
  <div class="tabs v8-an-tabs fade-row" role="tablist" aria-label="Вкладки аналитики">${tabs.map(([k, t], i) => `<button type="button" role="tab" aria-selected="${i === 0}" data-v="${k}">${t}</button>`).join('')}</div>
  <div class="v8-an-p" data-panel="m">
    <div class="g2">
      ${cc({ title: 'Клиенты по месяцам', sub: 'Сколько разных людей пришло · последний месяц неполный', table: tblNB.replace('Новые', 'Новые'), plot: '<div data-chart="an-clients"></div>', noState: true })}
      ${cc({ title: 'Выручка по месяцам', sub: 'Услуги оказаны, оплачены или нет · млн сум', table: tblMonths, plot: '<div data-chart="an-revenue"></div>', noState: true })}
    </div>
    ${fd(`Лучший месяц — ${A.best.full.toLowerCase()} ${A.best.year}: ${num(A.best.revenue)} сум от ${A.best.clients} клиентов. Слабее всего ${A.worst.full.toLowerCase()} ${A.worst.year}: ${num(A.worst.revenue)} сум.`, `${A.total.visits} визитов за 12 месяцев; ноябрь считается до 23-го и подписан «неполный»`)}
    <p class="cap">Два графика рядом вместо одного с двумя шкалами: у клиентов и выручки разные единицы, вторая ось заставляет сравнивать высоты, которые не сравниваются.</p>
  </div>
  <div class="v8-an-p" data-panel="p" hidden>
    <div class="g2">
      ${cc({ title: 'Доли визитов по цене', sub: `Ступени — трети цен визитов: до ${num(A.t1)}, до ${num(A.t2)}, дороже · %`, table: tblTiers, legend: key('var(--s3)', 'Дешёвые') + key('var(--s2)', 'Средние') + key('var(--s1)', 'Дорогие'), plot: '<div data-chart="an-tiers"></div>', noState: true })}
      ${cc({ title: 'Средний чек по месяцам', sub: 'Сумма визитов ÷ число визитов · тыс сум', plot: '<div data-chart="an-avg"></div>', noState: true })}
    </div>
    ${fd(`Самый дорогой средний чек — в ${ms[priceMax.i].full.toLowerCase().replace(/ь$/, 'е').replace(/й$/, 'е').replace(/т$/, 'те')} ${ms[priceMax.i].year}: ${num(priceMax.avg)} сум.`, `Ступени считаются из данных периода; месяц для «самого дорогого» — от 8 визитов`)}
  </div>
  <div class="v8-an-p" data-panel="h" hidden>
    <div class="hyp"><div class="hyp-h"><b>Гипотеза: после зарплаты, в первой половине месяца (1–15), приходят чаще</b><span class="tag tag-line">Не подтверждается</span></div>
      ${[['Визиты', h.visitsShare, 'var(--s1)'], ['Выручка', h.revenueShare, 'var(--s1)'], ['Дни', h.daysShare, 'var(--ink-4)']].map(([l, v, c]) => `<div class="hyp-r"><span>${l}</span><span class="hyp-bar"><i style="width:${v}%;background:${c}"></i><em></em></span><b>${v} %</b></div>`).join('')}
      <p>${h.perDay1.toFixed(1).replace('.', ',')} визита в день в первой половине и ${h.perDay2.toFixed(1).replace('.', ',')} во второй. Такая разница бывает и случайно — считать её закономерностью рано.</p>
      <small>В первой половине — ${h.visitsShare} % визитов (${h.h1Visits} из ${h.n}) и ${h.revenueShare} % выручки при ${h.daysShare} % дней периода. Случайные колебания учтены.</small></div>
    ${cc({ title: 'По числам месяца', sub: 'Визитов в среднем на каждое число · с поправкой: 31-е бывает не каждый месяц', table: tblDom, plot: '<div data-chart="an-dom"></div>', noState: true })}
    ${fd(`Чаще всего приходят ${decBest.a}–${decBest.b} числа — ${decBest.perDay.toFixed(1).replace('.', ',')} визита в день, реже — ${decWorst.a}–${decWorst.b}: ${decWorst.perDay.toFixed(1).replace('.', ',')}.`, `${A.total.visits} визитов; среднее учитывает, сколько раз число встретилось в периоде`)}
    <div class="v8-hm-card card card-pad"><h4 class="v8-h4">Календарь: месяц × число</h4><div class="hm-scroll fade-row" tabindex="0" role="region" aria-label="Теплокарта. Прокручивается вбок">${heat(domRows, Array.from({ length: 31 }, (_, i) => i + 1), cellOf(domMax), 'Визиты по месяцам и числам', (c) => (c % 5 === 1 ? c : ''))}</div><div class="hm-leg"><span>Наведите или нажмите на клетку</span><span>меньше <i></i> больше</span></div></div>
  </div>
  <div class="v8-an-p" data-panel="w" hidden>
    <div class="v8-hm-card card card-pad"><h4 class="v8-h4">Визиты по дням недели и часам</h4><div class="hm-scroll fade-row" tabindex="0" role="region" aria-label="Теплокарта. Прокручивается вбок">${heat(wdRows, A.hours, cellOf(wdMax), 'Визиты по дням недели и часам', (c) => c, 44)}</div><div class="hm-leg"><span>Часы начала приёма. ${Array.from({ length: A.hours.at(-1) - A.hours[0] + 1 }, (_, i) => A.hours[0] + i).filter((x) => !A.hours.includes(x)).map((x) => `${x}:00`).join(', ') || ''}${A.hours.length < A.hours.at(-1) - A.hours[0] + 1 ? ' — обед, приёмов не было, столбца нет.' : ''} Наведите или нажмите на клетку</span><span>меньше <i></i> больше</span></div></div>
    ${fd(`Чаще всего приходят в ${WDF[busiest]} — ${A.wdAvg[busiest].toFixed(1).replace('.', ',')} визита в среднем. В воскресенье приёмов нет.`, `${A.total.visits} визитов; среднее — на каждый такой день недели в периоде`)}
  </div>
  <div class="v8-an-p" data-panel="c" hidden>
    ${cc({ title: 'Новые и вернувшиеся', sub: '«Новый» — по первому визиту, не по дню заведения карточки (D-043)', table: tblNB, legend: key('var(--s1)', 'Вернувшиеся') + key('var(--s2)', 'Новые'), plot: '<div data-chart="an-newback"></div>', noState: true })}
    <div class="g3 v8-stats">
      ${tile('Вернулись за 60 дней', `${A.repeatPct} %`, `${A.repeatN} из ${A.eligibleN} визитов с повтором`, 'v8-word')}
      ${tile('Обычный перерыв между визитами', `${A.gapMedian} дней`, `посчитано по ${A.gapsN} перерывам`, 'v8-word')}
      ${tile('20 % самых щедрых клиентов', `${A.topShare} %`, 'выручки', 'v8-word')}
    </div>
    <div class="g2" style="align-items:start">
      <div class="card card-pad"><h4 class="v8-h4">Откуда приходят</h4><div class="vbars">${A.sources.map((s) => `<div class="vb"><span>${s.name}<small>${s.clients} ${plural(s.clients, 'клиент', 'клиента', 'клиентов')}</small></span><span class="vb-bar"><i style="width:${(s.revenue / srcMax) * 100}%"></i></span><b>${num(s.revenue)} сум</b></div>`).join('')}</div></div>
      <div class="card card-pad"><h4 class="v8-h4">Кого пора вернуть</h4>${A.winback.length ? '' : `<div class="state"><div class="state-ico">${I('check', 'i-24')}</div><h5>Сейчас таких нет</h5><p>Здесь появятся клиенты, которых не было 90 дней и больше и которые не записаны. Первые пять и «И ещё N».</p></div>`}</div>
    </div>
  </div>
  <div class="v8-an-p" data-panel="s" hidden>
    <div class="card card-pad"><h4 class="v8-h4">Услуги за 12 месяцев</h4><div class="vbars vbars-svc">${A.svcRows.map((s) => `<div class="vb"><span>${s.name}<small>${s.visits} ${plural(s.visits, 'визит', 'визита', 'визитов')} · в среднем ${num(s.avg)} сум</small></span><span class="vb-bar"><i style="width:${(s.revenue / svTop.revenue) * 100}%"></i><i class="vb-m" style="width:${(s.margin / svTop.revenue) * 100}%"></i></span><b>${num(s.revenue)} сум<small>остаётся ${num(s.margin)}</small></b></div>`).join('')}</div><div class="cc-legend" style="margin-top:12px">${key('var(--seq-2)', 'Выручка')}${key('var(--s1)', 'Остаётся после препаратов')}</div></div>
    ${fd(`«${svTop.name}» даёт ${Math.round((svTop.revenue / A.total.revenue) * 100)} % выручки. После препаратов у неё остаётся ${num(svTop.margin)} сум — ${Math.round((svTop.margin / svTop.revenue) * 100)} % цены.`, 'Остаток = выручка услуги минус себестоимость препаратов, списанных на её визиты')}
    <div class="v8-hm-card card card-pad"><h4 class="v8-h4">Сезонность услуг</h4><div class="hm-scroll fade-row" tabindex="0" role="region" aria-label="Теплокарта. Прокручивается вбок">${heat(svRows, ms.map((m) => m.label), cellOf(svMax), 'Визиты по услугам и месяцам', (c) => c, 172)}</div><div class="hm-leg"><span>Визиты услуги в месяц</span><span>меньше <i></i> больше</span></div></div>
  </div>
</div>

<div class="sub"><h3>Вывод под графиком</h3><p>Одна фраза обычным текстом на тихой синей подложке и сноска мелко — на чём основан вывод. Не жирным синим целиком.</p></div>
<div class="g2">
  ${dd(false, `<p style="color:var(--accent-ink);font-weight:700;margin:0">Нулевая гипотеза не отвергнута на уровне 0,05 (z = ${(((h.h1Visits / h.n) - h.daysShare / 100) / Math.sqrt((h.daysShare / 100) * (1 - h.daysShare / 100) / h.n)).toFixed(2).replace('.', ',').replace('-', '−')}; |z| < 1,96). Медиана межвизитного интервала — ${A.gapMedian} дней по ${A.gapsN} наблюдениям</p>`, 'Язык статистики и жирный синий абзац: косметолог не узнаёт ответ на свой вопрос')}
  ${dd(true, fd('Разницы нет: 1,1 визита в день в первой половине и 1,2 во второй.', 'Посчитано по 412 визитам, случайные колебания учтены'), 'Ответ словами вопроса. Как считали — тихой сноской')}
</div>

<div class="sub"><h3>Состояния</h3></div>
<div class="g3">
  <div class="card card-pad v8-few"><b>Данных мало — вывод не делаем.</b><p>Сейчас 18 визитов, для вывода нужно хотя бы 30. Выберите период длиннее.</p></div>
  <div class="card"><div class="state"><div class="state-ico">${I('bars', 'i-24')}</div><h5>Аналитика появится после первых приёмов</h5><p>Пустой кабинет видит одну карточку вместо шести вкладок.</p></div></div>
  <div class="card"><div class="state"><div class="state-ico">${I('empty', 'i-24')}</div><h5>За этот период приёмов нет</h5><p>Выберите другой период — стрелками у кнопки периода.</p></div></div>
</div>

<div class="sub"><h3>Пороги и правила</h3></div>
${spec(['Правило', 'Значение', 'Зачем'], [
  ['Вывод блока', 'от 30 визитов', 'Меньше — карточка «Данных мало» с базой и порогом'],
  ['Проверка гипотезы', 'от 60 визитов, уверенность 95 %', 'Доля визитов в 1–15 числа против доли дней. Ответ: «Да, чаще», «Разницы нет», «Нет, реже», «Данных мало»'],
  ['Месяц для «самого дорогого»', 'от 8 визитов', 'Один дорогой визит не делает месяц дорогим'],
  ['«Вернулся»', 'повтор за 60 дней', 'Визиты последних 60 дней без повтора ещё не считаются'],
  ['«Пора вернуть»', 'не был 90 дней и больше, не записан', 'Первые пять и «И ещё N»'],
  ['«Лучший месяц»', 'от 3 полных месяцев', 'Иначе — «Нужно хотя бы 3 полных месяца»'],
  ['Неполный месяц', 'столбик на 45 % прозрачности, в таблице «· неполный»', 'Не читается как падение'],
  ['Неполная неделя или месяц на линии', 'последний отрезок пунктиром <code>3 4</code>, подпись «· идёт»', 'В «Финансах»: неделя короче 7 дней или идущий месяц'],
  ['Сравнение', 'тот же способ, что в «Финансах»: 12 месяцев — с теми же месяцами год назад, остальное — с предыдущим таким же периодом (D-043)', 'Один способ на всё приложение'],
  ['Теплокарта', '<code>color-mix(--s1 · 4–96 %, --surface-3)</code>, легенда «меньше — больше»', 'Одна шкала одного цвета; клетка нажимается и наводится'],
  ['Вид «Таблица»', 'у каждого графика, таблица остаётся в разметке', 'Для чтения с экрана и точных чисел'],
  ['Только чтение', 'все запросы через <code>cabinet()</code>', 'Аналитика не меняет деньги и склад'],
])}`;
  },
};

/* ======================== Препараты ======================== */
const stock = {
  id: 'stock-area', group: G, title: 'Препараты',
  lead: 'Склад как в CRM для клиник: сводка, четыре вида, сегменты и прослеживаемость — кому введена каждая серия. Учёт не меняется из этого экрана: приход — отдельной формой, ошибка — обратной записью. Образец — склад демо-кабинета на 23 ноября 2026.',
  html: ({ v8, lib: { num, money, short } }) => {
    const S = v8.stock, botox = S.preps.find((p) => p.name.startsWith('Ботулотоксин'));
    const views = [['preps', `${I('syringe')}Препараты`], ['batches', `${I('table')}Партии`], ['terms', `${I('clock')}Сроки`], ['moves', `${I('refresh')}Движения`]];
    const segs = [['all', 'Все', S.preps.length], ['in', 'В наличии', S.preps.filter((p) => p.leftQty > 0).length], ['low', 'Заканчивается', S.ending], ['soon', 'Срок скоро', S.soon], ['exp', 'Просрочено', S.expired], ['used', 'Израсходованные', 0]];
    const b = botox.series[0];
    return `
<div class="stage stage-flush v8-st" data-stock>
  <div class="v8-head"><div><h3 class="v8-h">Препараты</h3><p class="v8-sub">Партии, сроки годности и кому введена каждая серия</p></div><button type="button" class="btn btn-primary btn-sm" data-st-receive>${I('plus')}<span>Приход</span></button><span class="avatar avatar-sm v8-me" aria-hidden="true">ОР</span></div>
  <div class="v8-tiles fade-row" tabindex="0" role="region" aria-label="Сводка склада. Прокручивается вбок">
    ${tile('Остаток на складе', `${num(S.total)}<i>сум</i>`, `${S.preps.length} препаратов · ${S.liveN} партий`, 'v8-money')}
    ${tile('Заканчивается', `<span style="color:var(--warn)">${S.ending}</span>`, 'хватит меньше чем на 30 дней')}
    ${tile('Срок скоро', S.soon, 'до 90 дней — нет')}
    ${tile('Израсходовано за 30 дней', `${num(S.usedAmount30)}<i>сум</i>`, `до этого ${num(S.usedAmountPrev30)} сум`, 'v8-money')}
  </div>
  <div class="v8-bar">
    <label class="input v8-search">${I('search')}<input type="search" data-st-find placeholder="Препарат, серия или клиент" aria-label="Поиск: препарат, серия или клиент" autocomplete="off"><kbd>/</kbd></label>
    ${seg('stview', views, 'Вид склада', 'seg-sm v8-views fade-row')}
  </div>
  <div class="v8-chips fade-row" role="group" aria-label="Сегменты склада">${segs.map(([k, t, n]) => `<button type="button" class="chip" data-st-seg="${k}" aria-pressed="${k === 'all'}" ${n === 0 && k !== 'all' ? 'hidden' : ''}>${t}<span class="count${k === 'low' ? ' count-warn' : ''}">${n}</span></button>`).join('')}</div>
  <div class="v8-work"><div class="v8-list" data-st-list aria-live="polite"></div><aside class="v8-peek" data-st-peek aria-label="Просмотр препарата" hidden></aside></div>
</div>
<p class="cap">Нажмите на препарат — справа откроется просмотр с расходом по месяцам и списком «кому введена» каждая серия. Поиск находит и по клиенту: «Дилноза» покажет препараты, которые ей вводили. Сегменты «Срок скоро», «Просрочено» и «Израсходованные» скрыты: в демо они пустые.</p>

<div class="sub"><h3>Прослеживаемость серии</h3><p>Если производитель отзовёт серию, косметолог за минуту видит, кому её вводил. Главный вопрос склада после «сколько осталось».</p></div>
<div class="g2" style="align-items:start">
  <div class="card card-pad"><h4 class="v8-h4">${I('batch')}${botox.name} · партия ${b.label} · ${b.series}</h4><p class="v8-sub">Годен до ${dm(b.expires)} ${b.expires.slice(0, 4)} · ${num(b.unitCost)} сум за единицу · осталось ${b.left} из ${b.qty}</p>
    <details class="v8-trace" open><summary>Кому введена · ${b.who.length} ${plural(b.who.length, 'приём', 'приёма', 'приёмов')}</summary><ul>${b.who.map((w) => `<li>${face(w.cid)}<span><b>${w.client}</b><small>${dm(w.date)}</small></span><span>${w.qty} ${plural(w.qty, 'флакон', 'флакона', 'флаконов')}</span></li>`).join('')}</ul></details></div>
  <div class="col">${spec(['Часть', 'Правило'], [
    ['Где', 'В просмотре препарата, блок «Партии и кому введены»; у каждой серии раскрывашка «Кому введена · N приёмов»'],
    ['Строка', 'Дата, клиент ссылкой на карточку, количество в единицах препарата'],
    ['Пусто', '«Ещё никому не вводилась.»'],
    ['Поиск', 'По серии («BTX-2611») и по имени клиента'],
  ])}</div>
</div>

<div class="sub"><h3>Четыре вида</h3></div>
${spec(['Вид', 'Что показывает', 'На телефоне'], [
  ['Препараты', 'Карточка на препарат: метка статуса под названием, количество крупно, стоимость, «Хватит примерно на N дней», ближайший срок, расход по 12 месяцам', 'Одна колонка, название целиком'],
  ['Партии', 'Таблица с сортировкой: препарат и партия, годен до, остаток полосой, стоимость, сколько введено', 'Уже 620 px — строки'],
  ['Сроки', 'Полосы: истёк, до 30 дней, 31–90 дней, 3–6 месяцев, позже — с числом партий и суммой', 'Так же'],
  ['Движения', 'По дням: крупная дата, день недели и «N операций»; первые 30, затем «Раньше: ещё N». Метки «Приход», «Списание», «Обратная запись»', 'Вид и сумма — первой строкой, клиент — второй'],
])}

<div class="sub"><h3>Статусы и пороги</h3></div>
${spec(['Метка', 'Когда', 'Тон'], [
  ['<span class="tag tag-good">В наличии</span>', 'Есть остаток, запаса хватает', 'зелёный'],
  ['<span class="tag tag-warn">Заканчивается</span>', 'Хватит меньше чем на 30 дней по расходу последних 90 дней. Считается, если за 90 дней было 3+ списания и первое — не позже 14 дней назад', 'жёлтый'],
  ['<span class="tag tag-warn">Срок скоро</span>', 'Срок партии — 90 дней и меньше', 'жёлтый'],
  ['<span class="tag tag-bad">Есть просрочка</span>', 'Срок прошёл, остаток не списан. В «Остаток на складе» не входит', 'красный'],
  ['<span class="tag tag-line">Нет в наличии</span>', 'Всё израсходовано', 'без цвета, только рамка'],
])}

<div class="sub"><h3>Приход</h3></div>
<div class="g2" style="align-items:start">
  ${phone(`<div class="mp-head"><b>Препараты</b><span class="btn btn-primary btn-sm" style="pointer-events:none">${I('plus')}Приход</span></div><div class="mp-scrim"></div>
  <div class="mp-sheet"><div class="sheet-grab"></div><div class="mp-sh-h"><b>Поступление препарата</b><span class="icon-btn icon-btn-sm">${I('close')}</span></div>
  <p class="v8-sub" style="margin:0">Приход не правится — ошибку исправляет обратная запись.</p>
  ${[['Препарат', botox.name], ['Серия партии', ''], ['Годен до', 'дд.мм.гггг'], ['Количество', ''], ['Себестоимость единицы, сум', '']].map(([l, v]) => `<label class="field"><span class="label">${l}</span><span class="input"><input value="${v && l !== 'Годен до' ? v : ''}" placeholder="${l === 'Годен до' ? v : ''}" tabindex="-1" readonly></span></label>`).join('')}
  <div class="mp-foot"><span class="btn btn-primary btn-block">${I('check')}Записать приход</span></div></div>`, 'Телефон: лист «Поступление препарата»')}
  <div class="col">${spec(['Правило', 'Как'], [
    ['Где', 'Кнопка «Приход» в шапке на всех ширинах. Ноутбук — окно по центру, телефон — лист снизу'],
    ['Пустой склад', 'Форма стоит на странице: это первое действие'],
    ['«Приход этого препарата»', 'Из просмотра препарата: подставляет название и единицу'],
    ['Дата', 'Свой ввод «дд.мм.гггг» с календарём, не системное поле'],
    ['После записи', 'Окно закрывается, сводка и вид обновляются, сообщение над нижней панелью'],
    ['Правка', 'Нет. Движения не правятся и не удаляются — только обратная запись (жёсткое правило 4)'],
  ])}</div>
</div>

<div class="sub"><h3>Так и не так</h3></div>
<div class="g2">
  ${dd(false, `<div class="v8-dd-row"><div><b>Ботулотоксин 1…</b><small>PEEL-<br>2611-147 · 70 000<br>сум за единицу</small></div><span class="tag tag-warn">Заканчивается</span></div>`, 'Название режется рядом с меткой, код партии рвётся посреди, «сум» отрывается от числа')}
  ${dd(true, `<div class="v8-dd-row"><div><b>${botox.name}</b><span class="tag tag-warn" style="margin:4px 0">Заканчивается</span><small><span class="nowrap">${b.series}</span> · <span class="nowrap">${num(b.unitCost)} сум</span> за единицу</small></div></div>`, 'Метка под названием, код партии и «число сум» — неразрывно')}
</div>`;
  },
};

export default [clients, analytics, stock];
