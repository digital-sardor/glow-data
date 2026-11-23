// Издание 7: три новые главы графиков. Все числа — из демо-кабинета (ctx.d, ctx.x).
import { I, seg, key, cc } from './kit.mjs';

const kb = (i, c, t, cls = '') => `<button type="button" class="key-btn ${cls}" data-series="${i}" aria-pressed="true" style="--c:${c}"><i></i>${t}</button>`;
const stateBar = (label) => `<div class="stage-bar"><span class="stage-label">${label}</span>${seg('state-all', [['data', 'Данные'], ['loading', 'Загрузка'], ['empty', 'Пусто'], ['error', 'Ошибка']], 'Состояние графиков', '')}<span class="grow"></span><button type="button" class="btn btn-sm" data-replay>${I('refresh')}Проиграть отрисовку</button></div>`;
const plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c);

export default [
  {
    id: 'charts-compare', group: 'Данные', title: 'Сравнение и состав',
    lead: 'Пять видов для вопросов «больше или меньше» и «из чего сложилось». Легенда — это кнопки: нажатие прячет ряд, двойное нажатие оставляет только его. Состояния переключаются для всей главы сразу.',
    html: ({ d, x, lib: { num, mln } }) => {
      const ms = d.months, m = ms.at(-1), p = ms.at(-2), six = ms.slice(-6);
      const gap = six.map((q) => q.cash - q.revenue);
      const big = six.reduce((a, q) => (Math.abs(q.cash - q.revenue) > Math.abs(a.cash - a.revenue) ? q : a));
      const tGrouped = `<table><thead><tr><th>Месяц</th><th>Выручка</th><th>Касса</th><th>Разница</th></tr></thead><tbody>${six.map((q) => `<tr><td>${q.full} ${q.year}</td><td>${num(q.revenue)}</td><td>${num(q.cash)}</td><td>${q.cash - q.revenue > 0 ? '+' : ''}${num(q.cash - q.revenue)}</td></tr>`).join('')}</tbody></table>`;
      const sc = x.svcCompare, up = sc.filter((r) => r.cur > r.prev).length;
      const tH = `<table><thead><tr><th>Услуга</th><th>${p.full}</th><th>${m.full}</th></tr></thead><tbody>${sc.map((r) => `<tr><td>${r.name}</td><td>${num(r.prev)}</td><td>${num(r.cur)}</td></tr>`).join('')}</tbody></table>`;
      const tComp = `<table><thead><tr><th>Месяц</th>${x.svcNames.map((n) => `<th>${n}</th>`).join('')}<th>Итого</th></tr></thead><tbody>${x.svcMonths.map((q, i) => `<tr><td>${ms[i].full} ${ms[i].year}</td>${q.parts.map((v) => `<td>${num(v)}</td>`).join('')}<td><b>${num(q.total)}</b></td></tr>`).join('')}</tbody></table>`;
      const share0 = Math.round((x.svcMonths.reduce((a, q) => a + q.parts[0], 0) / x.svcMonths.reduce((a, q) => a + q.total, 0)) * 100);
      const cs = x.counts, cm = cs.at(-1);
      const tCombo = `<table><thead><tr><th>Месяц</th><th>Визиты</th><th>Клиенты</th><th>Новые</th></tr></thead><tbody>${cs.map((c, i) => `<tr><td>${ms[i].full} ${ms[i].year}</td><td>${c.visits}</td><td>${c.clients}</td><td>${c.newClients}</td></tr>`).join('')}</tbody></table>`;
      const by = d.year.byMethod;
      const tYear = `<table><thead><tr><th>Шаг</th><th>Сум</th></tr></thead><tbody><tr><td>Наличные</td><td>${num(by['Наличные'] || 0)}</td></tr><tr><td>Карта</td><td>${num(by['Карта'] || 0)}</td></tr><tr><td>Перевод</td><td>${num(by['Перевод'] || 0)}</td></tr><tr><td>Возвраты</td><td>−${num(d.year.refunds)}</td></tr><tr><td>Касса за год</td><td><b>${num(d.year.cash)}</b></td></tr></tbody></table>`;
      return `${stateBar('Состояние всех графиков главы')}
<div class="g2 charts-grid">
${cc({ title: 'Выручка и касса по месяцам', sub: `${six[0].full} — ${m.full.toLowerCase()} ${m.year} · млн сум`, table: tGrouped, legend: kb(0, 'var(--s1)', 'Выручка') + kb(1, 'var(--s2)', 'Касса'), plot: '<div data-chart="grouped" role="img" aria-label="Сгруппированные столбики: выручка и касса за шесть месяцев. Стрелки переключают месяц."></div>', foot: `Сгруппированные столбики — когда два ряда в одной единице сравниваются внутри каждого месяца. Не больше трёх рядов в группе. Самый большой разрыв — ${big.full.toLowerCase()}: ${mln(Math.abs(big.cash - big.revenue), 2)} млн.`, phone: 'Шесть месяцев вместо двенадцати, подпись месяца под каждой группой. Касание ставит указатель на группу.' })}
${cc({ title: 'Услуги: этот месяц и прошлый', sub: `${m.full} против ${p.full.toLowerCase()} · млн сум`, table: tH, legend: key('var(--s1)', m.full) + key('var(--seq-3)', p.full), plot: '<div data-chart="hgrouped"></div>', foot: `Горизонтальные столбики — когда подписи длинные: название услуги читается целиком. Прошлый период тоньше и светлее. Выросли ${up} из ${sc.length}.`, phone: 'Полосы уходят под название, число и процент остаются справа.' })}
${cc({ title: 'Состав выручки по услугам', sub: `${ms[0].full} ${ms[0].year} — ${m.full.toLowerCase()} ${m.year} · четыре главные услуги и остальное`, table: tComp, tools: seg('mode', [['bars', 'Столбики'], ['area', 'Области'], ['pct', '100 %']], 'Вид состава'), legend: x.svcNames.map((n, i) => kb(i, `var(--s${i + 1})`, n)).join(''), plot: '<div data-chart="composition" role="img" aria-label="Состав выручки по услугам за 12 месяцев: столбики, области или доли."></div>', foot: `Три взгляда на одни числа. <b>Столбики с накоплением</b> — сумма и вклад месяца. <b>Области</b> — ход каждого слоя, границы сглажены монотонно. <b>100 %</b> — только доли, когда сумма не важна. ${x.svcNames[0]} за год — ${share0} % выручки. Больше пяти слоёв не бывает: остальное собирается в «Остальное».`, phone: 'Подписи месяцев через один, легенда переносится в две строки. Двойное касание по ключу легенды оставляет один ряд.', attrs: 'style="grid-column:1/-1"' })}
${cc({ title: 'Визиты и клиенты', sub: `${ms[0].full} ${ms[0].year} — ${m.full.toLowerCase()} ${m.year} · штук`, table: tCombo, legend: kb(0, 'var(--seq-2)', 'Визиты') + kb(1, 'var(--s1)', 'Клиенты', 'line') + kb(2, 'var(--s2)', 'Новые клиенты', 'diamond'), plot: '<div data-chart="combo" role="img" aria-label="Столбики визитов, линия клиентов и ромбы новых клиентов по месяцам."></div>', foot: `Линия со столбиками — только при одной единице измерения и одной оси. Две оси с разными единицами не используем: их соотношение обманывает глаз. В ${m.full.toLowerCase()} ${cm.visits} ${plural(cm.visits, 'визит', 'визита', 'визитов')} у ${cm.clients} ${plural(cm.clients, 'клиента', 'клиентов', 'клиентов')}.`, phone: 'Ромбы новых клиентов остаются: это главный сигнал роста.' })}
${cc({ title: 'Касса за год по шагам', sub: `${ms[0].full} ${ms[0].year} — ${m.full.toLowerCase()} ${m.year} · млн сум`, table: tYear, legend: key('var(--seq-3)', 'Поступления') + key('var(--bad)', 'Возвраты') + key('var(--s1)', 'Итог'), plot: '<div data-chart="yearfall" role="img" aria-label="Водопад: наличные, карта, перевод, возвраты, касса за год."></div>', foot: `Водопад движения денег: каждый шаг прибавляет или убавляет, итог стоит с нуля. ${mln(d.year.cashIn, 2)} − ${mln(d.year.refunds, 2)} = <b>${mln(d.year.cash, 2)} млн</b>.`, phone: 'Подписи шагов сокращаются до первого слова, суммы над столбиками остаются.' })}
</div>`;
    },
  },
  {
    id: 'charts-progress', group: 'Данные', title: 'Доли, цели и ход',
    lead: 'Круг, кольца, шкалы, «пуля» и воронка. Цели в первой версии не задаются, поэтому всё сравнивается с честными ориентирами: шагами плана курса, средним за прошлые месяцы и размахом за год.',
    html: ({ d, x, lib: { num, mln, money } }) => {
      const by = d.year.byMethod, tot = Object.values(by).reduce((a, b) => a + b, 0);
      const st = x.steps, done = st.filter((s) => s.status === 'сделано').length;
      const bB = d.batches.find((b) => b.prepId === 'p-ha' && b.label === 'B');
      const dl = d.dilnoza;
      const fs = x.funnel;
      const m = d.months.at(-1);
      return `${stateBar('Состояние графиков главы')}
<div class="g2 charts-grid">
${cc({ title: 'Способы оплаты за год', sub: `${num(tot)} сум поступлений · три варианта одной доли`, plot: `<div class="pie-row">
<div class="pie-cell"><div data-chart="pie" data-kind="pie"></div><h5>Круг</h5><p>Две-три доли, когда важна сама картина целого.</p></div>
<div class="pie-cell"><div data-chart="pie" data-kind="thin"></div><h5>Тонкое кольцо</h5><p>Главная доля числом в центре. Наведение меняет число.</p></div>
<div class="pie-cell"><div data-chart="pie" data-kind="half"></div><h5>Полукольцо</h5><p>Над числом в плитке, где мало высоты.</p></div></div>`, legend: Object.entries(by).sort((a, b) => ['Наличные', 'Карта', 'Перевод'].indexOf(a[0]) - ['Наличные', 'Карта', 'Перевод'].indexOf(b[0])).map(([k, v], i) => key(`var(--s${i + 1})`, `${k} <b>${Math.round((v / tot) * 100)} %</b>`)).join(''), foot: 'Круг и кольцо — только для частей одного целого, не больше пяти долей и «Остального». Промежуток между долями — 2 px цвета поверхности. Подписи на дугах не ставим: числа в легенде.', phone: 'Три варианта встают по два в ряд, кольцо — не меньше 120 px.', attrs: 'style="grid-column:1/-1"' })}
${cc({ title: 'Кольцо цели и шкалы', sub: `${dl.name} · курс и склад на ${d.today.date.slice(8)}.${d.today.date.slice(5, 7)}`, noState: true, plot: `<div class="row" style="gap:24px;align-items:center;flex-wrap:wrap"><div data-chart="goal"></div>
<div class="col" style="gap:18px;flex:1;min-width:200px">
<div class="prog rv"><div class="prog-h"><span>Курс биоревитализации</span><b>${done} из ${st.length}</b></div><div class="prog-t seg lg">${st.map((s) => `<i${s.status === 'сделано' ? '' : ' class="off"'}></i>`).join('')}</div><div class="prog-f">Шаг ${done + 1} — ${st[done] ? 'примерное окно, без точной даты' : 'курс закончен'}</div></div>
<div class="prog rv"><div class="prog-h"><span>Партия B · Ревиталь HA 2 мл</span><b>${bB.left} <small>из ${bB.qty} шт.</small></b></div><div class="prog-t ${bB.left <= 1 ? 'warn' : ''}"><i style="--v:${Math.round((bB.left / bB.qty) * 100)}"></i></div><div class="prog-f">Осталось на ${num(bB.leftAmount)} сум${bB.left <= 1 ? ' · пора заказывать' : ''}</div></div>
<div class="prog rv"><div class="prog-h"><span>Аванс клиента</span><b>${num(dl.balanceAfter)} <small>сум</small></b></div><div class="prog-t"><i style="--v:${Math.round((dl.balanceAfter / 4000000) * 100)}"></i></div><div class="prog-f">Остаток от внесённых 4 000 000</div></div>
</div></div>`, foot: 'Кольцо цели — для счётных шагов: процедур курса, шприцев партии. Сделанные шаги — сплошные дуги, будущие — пунктир. Шкала — одна длина, одна величина. Предупреждение цветом появляется только вместе со словами.', phone: 'Кольцо 112 px встаёт над шкалами.' })}
${cc({ title: 'Месяц против ориентира', sub: `${m.full} ${m.year} · ориентир — среднее за три прошлых месяца`, noState: false, plot: '<div data-chart="bullet"></div>', legend: key('var(--s1)', 'Факт') + `<span class="key"><i style="width:3px;height:12px;border-radius:2px;background:var(--ink)"></i>Ориентир</span>` + key('var(--surface-3)', 'Размах за год'), foot: '«Пуля» заменяет спидометр: факт — тонкая полоса, ориентир — вертикальная черта, фон — три полосы размаха за 12 месяцев (ниже медианы, выше медианы, до максимума). Цель в продукте не задаётся, поэтому ориентир подписан словами.', phone: 'Четыре строки одна под другой, подпись «выше / ниже ориентира» переносится под число.' })}
${cc({ title: 'Повторные визиты', reserve: true, sub: `Клиенты кабинета за 12 месяцев · всего ${fs[0].clients}`, plot: '<div data-chart="funnel"></div>', foot: `Воронка — для шагов, через которые проходят одни и те же люди. Каждый шаг подписан долей от предыдущего. До пяти и больше визитов дошли ${fs.at(-1).clients} из ${fs[0].clients} клиентов.`, phone: 'Полосы прижаты к левому краю под подписью, доля — третьей строкой.' })}
</div>`;
    },
  },
  {
    id: 'charts-time', group: 'Данные', title: 'Время и связи',
    lead: 'Календарь загрузки по дням, разброс клиентов, удержание по месяцам и набор мини-графиков. Таблица удержания — вид в запасе: аналитика удержания в первую версию не входит.',
    html: ({ d, x, lib: { num, mln } }) => {
      const max = Math.max(...x.days.map((q) => q.visits));
      const busy = x.days.reduce((a, q) => (q.visits > a.visits ? q : a));
      const debt = d.clients.filter((c) => c.balance < 0).length;
      const cells = (c) => c.cells.map((v) => (v == null ? '<td class="na"></td>' : `<td class="c" style="--c:var(--seq-${Math.max(1, Math.min(3, Math.ceil(v / 34)))})">${v} %</td>`)).join('');
      const offs = Math.max(...x.cohorts.map((c) => c.cells.length));
      return `${stateBar('Состояние графиков главы')}
<div class="g2 charts-grid">
${cc({ title: 'Календарь загрузки', sub: `Визиты по дням · ${d.months[0].full.toLowerCase()} ${d.months[0].year} — ${d.months.at(-1).full.toLowerCase()} ${d.months.at(-1).year}`, plot: `<div data-chart="calendar"></div><div class="cal-scale"><span>реже</span><span>${[0, 1, 2, 3, 4, 5].map((n) => `<i class="cal-c l${n}" style="aspect-ratio:auto"></i>`).join('')}</span><span>чаще</span><span>до ${max} визитов в день</span><span class="grow"></span><span style="display:inline-flex;gap:6px;align-items:center"><i class="cal-c now" style="width:11px;height:11px"></i>сегодня</span></div>`, foot: `Каждая клетка — день, столбец — неделя. Будущие дни заштрихованы и не считаются пустыми. Самый плотный день — ${Number(busy.date.slice(8))}.${busy.date.slice(5, 7)}: ${busy.visits} ${plural(busy.visits, 'визит', 'визита', 'визитов')}.`, phone: 'Последние 18 недель, клетка не меньше 12 px. Касание показывает день, второе касание в другом месте — следующий.', attrs: 'style="grid-column:1/-1"' })}
${cc({ title: 'Клиенты: визиты и выручка', reserve: true, sub: `${d.clients.length} клиентов за 12 месяцев · выручка в млн сум`, plot: '<div data-chart="scatter" role="img" aria-label="Разброс: каждый клиент — точка, по горизонтали визиты, по вертикали выручка."></div>', legend: key('var(--s1)', 'Расчёты сошлись') + key('var(--s3)', 'Есть аванс') + key('var(--bad)', `Долг · ${debt}`), foot: 'Разброс — когда ищем связь двух величин и тех, кто выбивается. Точки полупрозрачные: совпадения темнеют. Указатель выбирает ближайшую точку по обеим осям.', phone: 'Точки 9 px, зона касания — 44 px вокруг. Подсказка с именем.' })}
${cc({ title: 'Удержание по месяцу первого визита', sub: 'Доля клиентов с визитом через 0…5 месяцев', noState: true, plot: `<div style="margin-bottom:10px"><span class="reserve">${I('info', 'i-16')}Вид в запасе · не в первой версии</span></div><div class="spec-scroll" tabindex="0" role="region" aria-label="Таблица удержания"><table class="coh"><thead><tr><th>Пришли впервые</th>${Array.from({ length: offs }, (_, k) => `<th>${k ? '+' + k + ' мес.' : 'месяц'}</th>`).join('')}</tr></thead><tbody>${x.cohorts.map((c) => `<tr><td class="lbl">${c.label}<small>${c.size} кл.</small></td>${cells(c)}${'<td></td>'.repeat(offs - c.cells.length)}</tr>`).join('')}</tbody></table></div>`, foot: `Таблица удержания: строка — клиенты одного месяца первого визита, клетка — доля вернувшихся. Цвет усиливает число, но не заменяет его. В демо-кабинете почти все клиенты постоянные, поэтому большинство клеток — 100 %, а когорты маленькие (${Math.min(...x.cohorts.map((r) => r.size))}–${Math.max(...x.cohorts.map((r) => r.size))} человек). Одна клиентка может сдвинуть долю на десятки процентов — поэтому рядом всегда стоит размер когорты.`, phone: 'Таблица прокручивается вбок внутри карточки, первая колонка закреплена.' })}
${cc({ title: 'Мини-графики', sub: 'Четыре вида для плиток и строк таблицы', noState: true, plot: '<div data-chart="sparkset"></div>', foot: 'Мини-график показывает форму, а не числа: без осей и сетки, число стоит рядом. Линия — ход, столбики — счётные величины, «плюс и минус» — изменение к прошлому месяцу, точки — крайние значения.', phone: 'По два в ряд; в строке таблицы — только линия шириной 64 px.', attrs: 'style="grid-column:1/-1"' })}
</div>`;
    },
  },
];
