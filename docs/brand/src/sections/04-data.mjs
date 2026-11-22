// Данные: показатели, графики, состояния графиков, таблицы.
const I = (n, c = '') => `<svg class="i ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const seg = (role, opts, label, cls = 'seg-sm') => `<div class="seg ${cls}" data-role="${role}" role="group" aria-label="${label}">${opts.map(([v, t], i) => `<button type="button" data-v="${v}" aria-pressed="${i === 0}">${t}</button>`).join('')}</div>`;
const key = (c, t, cls = '') => `<span class="key ${cls}" style="--c:${c}"><i></i>${t}</span>`;
const states = (kind = 'bars') => `
<div class="cc-state cc-state-loading" aria-label="Загрузка"><div class="sk-bars">${[42, 58, 50, 66, 74, 88, 70, 62, 80, 96, 100, 84].map((h) => `<i class="sk" style="--h:${kind === 'line' ? Math.round(h * 0.6 + 20) : h}%"></i>`).join('')}</div></div>
<div class="cc-state cc-state-empty"><div class="state"><div class="state-ico">${I('empty', 'i-24')}</div><h5>За этот период записей нет</h5><p>Закройте первый приём — и здесь появятся поступления.</p><button type="button" class="btn btn-sm">${I('plus')}Записать клиента</button></div></div>
<div class="cc-state cc-state-error"><div class="state state-bad"><div class="state-ico">${I('offline', 'i-24')}</div><h5>Не удалось обновить</h5><p>Нет связи. Показаны данные на 14:02.</p><button type="button" class="btn btn-sm" data-retry>${I('refresh')}<span>Повторить</span></button></div></div>`;
// карточка графика: шапка, легенда, сцена с состояниями, таблица, подпись
const cc = (o) => `<figure class="cc rv" data-state="data" data-view="chart" ${o.attrs || ''}>
<div class="cc-head"><div><h4>${o.title}</h4><p>${o.sub}</p></div><div class="cc-tools">${o.tools || ''}${o.table ? seg('view', [['chart', 'График'], ['table', 'Таблица']], 'Вид') : ''}</div></div>
${o.legend ? `<div class="cc-legend">${o.legend}</div>` : ''}
<div class="cc-body"><div class="cc-data"><div class="cc-plot">${o.plot}</div>${o.table ? `<div class="cc-table"><div class="spec"><div class="spec-scroll">${o.table}</div></div></div>` : ''}</div>${o.noState ? '' : states(o.kind)}</div>
${o.foot ? `<div class="cc-foot">${I('info')}<span>${o.foot}</span></div>` : ''}
</figure>`;

export default [
  {
    id: 'kpi', group: 'Данные', title: 'Показатели',
    lead: 'Число не стоит одно. У каждого показателя есть подпись, сравнение с прошлым месяцем, ход за год и состав. Нажатие раскрывает плитку в подробный вид и складывает обратно.',
    html: ({ d, lib: { money } }) => {
      const m = d.months.at(-1);
      return `<div class="stage"><div class="stage-bar"><span class="stage-label">${m.full} ${m.year} · нажмите на плитку</span><span class="grow"></span><span class="meta"><span>${I('today')}закрытый месяц</span><span>${I('clients')}${m.clients} клиентов</span></span></div>
<div class="kpi-host" data-chart="kpi" id="kpi-main"></div></div>
<div class="sub"><h3>Из чего состоит плитка</h3></div>
<div class="g2" style="align-items:start">
<div class="spec"><div class="spec-scroll"><table style="min-width:0"><thead><tr><th>Часть</th><th>Правило</th></tr></thead><tbody>
<tr><td>Подпись</td><td>Одно-два слова из словаря продукта: касса, выручка, после затрат</td></tr>
<tr><td>Число</td><td>28 px · 700, табличные цифры, «сум» тише и меньше</td></tr>
<tr><td>Сравнение</td><td>Стрелка, знак и процент к прошлому месяцу. Для долгов рост — плохо, цвет учитывает это</td></tr>
<tr><td>Мини-график</td><td>12 месяцев, плавная линия без осей, точка на текущем месяце</td></tr>
<tr><td>Раскрытие</td><td>Подробный график, пояснение одной фразой и состав: по услугам, способам оплаты или клиентам</td></tr>
<tr><td>Ширины</td><td>Три колонки от 760 px, две — до 400 px, затем одна</td></tr>
</tbody></table></div></div>
<div class="do-dont" style="grid-template-columns:1fr">
  <div class="dd dd-no"><div class="dd-body"><div style="text-align:left"><div class="kpi-l">Касса</div><div class="kpi-v" style="font-size:2rem">${money(-400000)}</div></div></div><div class="dd-note">${I('close')}Число без сравнения и состава: непонятно, хорошо это или плохо и откуда взялось</div></div>
  <div class="dd dd-yes"><div class="dd-body"><div style="text-align:left"><div class="kpi-l">Касса по клиентке · ноябрь</div><div class="kpi-v" style="font-size:2rem">${money(-400000, { tone: true })}</div><div class="meta" style="margin-top:6px"><span>${I('refund')}Возврат остатка аванса 26 ноября</span></div></div></div><div class="dd-note">${I('check')}Знак, цвет и причина. Отрицательная касса — это возврат, а не убыток</div></div>
</div></div>`;
    },
  },
  {
    id: 'charts', group: 'Данные', title: 'Графики',
    lead: 'Девять видов — по одному на каждый вопрос первой версии. Общие правила: одна ось, сетка тише данных, линии плавные, у каждого знака есть подпись, подсказка при наведении и касании, таблица с теми же числами.',
    html: ({ d, lib: { num, mln, dm, range, money, dshort } }) => {
      const ms = d.months, m = ms.at(-1), p = ms.at(-2);
      const tStack = `<table><thead><tr><th>Месяц</th><th>Наличные</th><th>Карта</th><th>Перевод</th><th>Возвраты</th><th>Касса</th></tr></thead><tbody>${ms.map((x) => `<tr><td>${x.full} ${x.year}</td><td>${num(x.byMethod['Наличные'] || 0)}</td><td>${num(x.byMethod['Карта'] || 0)}</td><td>${num(x.byMethod['Перевод'] || 0)}</td><td>${x.refunds ? '−' + num(x.refunds) : '—'}</td><td><b>${num(x.cash)}</b></td></tr>`).join('')}</tbody></table>`;
      const tWf = `<table><thead><tr><th>Шаг</th><th>Сум</th></tr></thead><tbody><tr><td>Касса</td><td>${num(m.cash)}</td></tr><tr><td>Услуги в счёт авансов</td><td>${num(-m.dAdvances)}</td></tr><tr><td>Услуги в долг</td><td>${num(m.dDebts)}</td></tr><tr><td>Выручка</td><td><b>${num(m.revenue)}</b></td></tr><tr><td>Препараты</td><td>−${num(m.cogs)}</td></tr><tr><td>После затрат</td><td><b>${num(m.margin)}</b></td></tr></tbody></table>`;
      const sv = d.services.cur;
      const tDonut = `<table><thead><tr><th>Услуга</th><th>Визитов</th><th>Доля</th><th>Выручка</th></tr></thead><tbody>${sv.rows.map((r) => `<tr><td>${r.name}</td><td>${r.visits}</td><td>${r.share} %</td><td>${num(r.revenue)}</td></tr>`).join('')}</tbody></table>`;
      // тепловая карта
      const max = Math.max(...d.heat.cells.flat());
      const step = (v) => (v === 0 ? 0 : Math.min(6, Math.ceil((v / max) * 6)));
      const heat = `<div class="heat" style="--n:${d.heat.slots.length}" data-in><span></span>${d.heat.slots.map((s) => `<span class="heat-h">${s}</span>`).join('')}${d.heat.cells.map((row, r) => `<span class="heat-d">${d.heat.days[r]}</span>${row.map((v, c) => { const st = step(v); return `<button type="button" class="heat-c" style="--c:${st ? `var(--seq-${st})` : 'var(--surface-2)'};--hc:${st >= 4 ? '#fff' : 'var(--ink)'};--i:${r * 10 + c}" data-tip="<div class='tip-h'>${d.heat.days[r]}, ${d.heat.slots[c]}</div><b>${v}</b> ${v % 10 === 1 && v !== 11 ? 'визит' : v % 10 >= 2 && v % 10 <= 4 && (v < 10 || v > 20) ? 'визита' : 'визитов'} за год" aria-label="${d.heat.days[r]}, ${d.heat.slots[c]}: ${v}">${v}</button>`; }).join('')}`).join('')}</div>
<div class="heat-scale"><span>реже</span><span>${[1, 2, 3, 4, 5, 6].map((n) => `<i style="background:var(--seq-${n})"></i>`).join('')}</span><span>чаще</span><span class="heat-r">${[1, 2, 3, 4, 5, 6].map((n) => `${Math.floor(((n - 1) * max) / 6) + 1}–${Math.floor((n * max) / 6)}`).join(' · ')} визитов</span></div>`;
      // лента плана
      const t0 = Date.parse('2026-09-01'), t1 = Date.parse('2026-12-31');
      const X = (iso) => (((Date.parse(iso) - t0) / (t1 - t0)) * 100).toFixed(2);
      const pl = d.dilnoza.plan, led = d.dilnoza.ledger.filter((l) => l.o === 1);
      const plan = `<div class="plan" data-in>
<div class="plan-axis"><span></span><div class="plan-track">${[['2026-09-01', 'Сентябрь'], ['2026-10-01', 'Октябрь'], ['2026-11-01', 'Ноябрь'], ['2026-12-01', 'Декабрь']].map(([dt, l]) => `<span style="--x:${X(dt)}">${l}</span>`).join('')}</div></div>
${pl.steps.map((s, i) => { const st = s.statusOnToday || s.status, done = st === 'сделано'; const vd = done ? led[i].date : null; return `<div class="plan-row"><div class="plan-lab"><b>Шаг ${s.n}</b><small>${done ? `<span>${I('check', 'i-16')}</span>${dm(vd)}` : `<span>${I('window', 'i-16')}</span>примерно`}</small></div><div class="plan-track">${i === 0 ? `<i class="plan-today" style="--x:${X(d.today.date)}" data-l="сегодня, ${dshort(d.today.date)}"></i>` : ''}<button type="button" class="plan-win ${done ? '' : 'approx'}" style="--a:${X(s.from)};--b:${X(s.to)};--i:${i}" data-tip="<div class='tip-h'>Процедура ${s.n} · ${st}</div>Окно: <b>${range(s.from, s.to)}</b>${s.moved ? '<br>' + s.moved : ''}<br>Цена в курсе: <b>${num(s.price)} сум</b>" aria-label="Процедура ${s.n}, ${st}, окно ${range(s.from, s.to)}"></button>${done ? `<i class="plan-dot" style="--x:${X(vd)};--i:${i}"></i>` : ''}</div></div>`; }).join('')}
</div>`;
      // расход партии
      const bA = d.batches.find((b) => b.prepId === 'p-ha' && b.label === 'A'), bB = d.batches.find((b) => b.prepId === 'p-ha' && b.label === 'B');
      const units = (b) => `<div class="label" style="margin:0 0 8px"><span>Партия ${b.label} · ${dm(b.received)} · ${b.qty} шт. на ${num(b.total)} сум</span><em>${b.left ? `осталось ${b.left} на ${num(b.leftAmount)}` : 'израсходована'}</em></div><div class="units" style="--n:${b.qty}" data-in>${Array.from({ length: b.qty }, (_, k) => { const u = b.timeline[k + 1]; const now = u && u.date === d.today.date; return u ? `<div class="unit-c ${now ? 'now' : 'used'}" style="--i:${k}" data-tip="<div class='tip-h'>Шприц ${k + 1} из ${b.qty}</div>${u.client}, ${dm(u.date)}<br>Себестоимость <b>${num(b.unitCost)} сум</b>" tabindex="0">${I('syringe')}<b>${u.client}</b><small>${dm(u.date)}</small></div>` : `<div class="unit-c left" style="--i:${k}" data-tip="В наличии. ${num(b.unitCost)} сум за шприц" tabindex="0">${I('syringe')}<b>В наличии</b><small>до ${dshort(b.expires)}.${b.expires.slice(2, 4)}</small></div>`; }).join('')}</div>`;
      // полоса аванса и долга
      const dl = d.dilnoza;
      const top = [...d.clients].sort((a, b) => b.revenue - a.revenue).slice(0, 7);
      return `<div class="stage-bar"><span class="stage-label">Состояние первых четырёх графиков</span>${seg('state-all', [['data', 'Данные'], ['loading', 'Загрузка'], ['empty', 'Пусто'], ['error', 'Ошибка']], 'Состояние графиков', '')}<span class="grow"></span><button type="button" class="btn btn-sm" data-replay>${I('refresh')}Проиграть отрисовку</button></div>
<div class="g2 charts-grid">
${cc({ title: 'Поступления по способам оплаты', sub: `${ms[0].full} ${ms[0].year} — ${m.full.toLowerCase()} ${m.year} · млн сум · возвраты вниз от нуля`, table: tStack, legend: key('var(--s1)', 'Наличные') + key('var(--s2)', 'Карта') + key('var(--s3)', 'Перевод') + `<span class="key"><i style="background:repeating-linear-gradient(45deg,var(--bad) 0 2px,var(--bad-soft) 2px 4px)"></i>Возвраты</span>`, plot: '<div data-chart="stack" role="img" aria-label="Столбцы с накоплением: поступления за 12 месяцев по способам оплаты. Стрелки влево и вправо переключают месяц."></div>', foot: `Столбцы с накоплением — когда важны и сумма, и состав. Над столбцом — касса месяца за вычетом возвратов. За год пришло <b>${mln(d.year.cashIn, 2)} млн</b>, возвращено <b>${mln(d.year.refunds, 2)} млн</b>, чистыми <b>${mln(d.year.cash, 2)} млн</b>.`, attrs: 'style="grid-column:1/-1"' })}
${cc({ title: 'От кассы к остатку после затрат', sub: `${m.full} ${m.year} · млн сум`, table: tWf, legend: key('var(--s1)', 'Итог') + key('var(--s6)', 'Прибавляет') + key('var(--s4)', 'Убавляет'), plot: '<div data-chart="waterfall" role="img" aria-label="Водопад: касса, изменение авансов и долгов, выручка, препараты, остаток после затрат."></div>', foot: `Почему касса и выручка не равны: ${mln(m.cash, 2)} ${m.dAdvances < 0 ? '+' : '−'} ${mln(Math.abs(m.dAdvances), 2)} (${m.dAdvances < 0 ? 'услуги в счёт прошлых авансов' : 'новые авансы'}) ${m.dDebts > 0 ? '+' : '−'} ${mln(Math.abs(m.dDebts), 2)} (${m.dDebts > 0 ? 'услуги в долг' : 'погашенные долги'}) = <b>${mln(m.revenue, 2)}</b>.` })}
${cc({ title: 'Выручка накопленным итогом', sub: `${m.full} и ${p.full.toLowerCase()} · млн сум`, kind: 'line', tools: seg('metric', [['revenue', 'Выручка'], ['cash', 'Касса']], 'Показатель') + `<button type="button" class="chip hide-off" data-toggle data-compare aria-pressed="true" style="height:28px;font-size:var(--t-xs)">Сравнить</button>`, legend: key('var(--s1)', m.full) + key('var(--ink-4)', p.full, 'dash'), plot: '<div data-chart="line" role="img" aria-label="Плавная линия: выручка накопленным итогом по дням месяца в сравнении с прошлым месяцем."></div>', foot: 'Линия сглажена монотонно: она не поднимается выше настоящих значений и не опускается ниже. Прошлый период — тихим пунктиром.' })}
${cc({ title: 'Выручка по услугам', sub: `${m.full} ${m.year}`, table: tDonut, plot: '<div data-chart="donut"></div>', foot: 'Кольцо — только для долей одного целого и не больше шести частей. Легенда с числами заменяет подписи на дугах.', attrs: 'style="grid-column:1/-1"' })}
${cc({ title: 'Загрузка по дням и часам', sub: 'Визиты за 12 месяцев по времени начала · наведите или коснитесь клетки', noState: true, plot: heat, foot: 'Когда кабинет занят. Один оттенок от светлого к тёмному, пустая клетка — контур. Воскресенье — выходной, поэтому строки нет.' })}
${cc({ title: `План курса · ${dl.name}`, sub: 'Состояние на утро 19 ноября · точные визиты и примерные окна', noState: true, legend: `<span class="key"><i style="background:var(--accent-soft-2)"></i>Окно шага</span><span class="key"><i style="border-radius:50%;background:var(--accent)"></i>Визит</span><span class="key"><i style="background:repeating-linear-gradient(135deg,var(--accent-soft) 0 3px,transparent 3px 6px);box-shadow:inset 0 0 0 1.5px var(--accent)"></i>Примерное окно</span>`, plot: plan, foot: 'Четвёртый шаг согласован «через 3–4 недели»: это штриховая рамка, а не точка. Третий перенесён с 5 на 19 ноября — окно растянуто.' })}
${cc({ title: 'Расход партии по единицам', sub: 'Ревиталь HA 2 мл · каждый шприц — отдельная клетка', noState: true, plot: `${units(bA)}<div style="height:16px"></div>${units(bB)}`, foot: `Проверка склада: закупки ${num(bA.total + bB.total)} = списано ${num(bA.written + bB.written)} + остаток ${num(bA.leftAmount + bB.leftAmount)} сум.`, attrs: 'style="grid-column:1/-1"' })}
${cc({ title: 'Аванс клиента', sub: `${dl.name} · после приёма 19 ноября`, noState: true, plot: `<div class="kpi-v" style="margin-bottom:12px">${money(dl.balanceAfter)}<span class="tag tag-accent" style="margin-left:8px">остаток аванса</span></div><div class="bal rv"><i class="b-used" style="--v:2" data-tip="Процедуры 1 и 2: 2 000 000 сум"></i><i class="b-now" style="--v:1" data-tip="Сегодня, процедура 3: 1 000 000 сум"></i><i class="b-left" style="--v:1" data-tip="Остаток: 1 000 000 сум"></i></div><div class="bal-legend">${key('var(--accent)', 'Списано раньше <b>2 000 000</b>')}${key('var(--today)', 'Сегодня <b>1 000 000</b>')}${key('var(--accent-soft-2)', 'Остаток <b>1 000 000</b>')}</div><div class="ledger" style="margin-top:12px"><div class="ledger-r"><span>Аванс 1 сентября</span>${money(4000000)}</div><div class="ledger-r"><span>Списано за 3 процедуры</span>${money(-3000000)}</div><div class="ledger-r total"><span>Остаток</span>${money(dl.balanceAfter)}</div></div>`, foot: 'Полоса отвечает на вопрос «сколько оплаченного осталось». Вся длина — внесённый аванс.' })}
${cc({ title: 'Долг клиента', sub: 'Оплата частями · визит 10 ноября', noState: true, plot: `<div class="kpi-v" style="margin-bottom:12px">${money(300000)}<span class="tag tag-bad" style="margin-left:8px">долг до 17 ноября</span></div><div class="bal rv"><i class="b-paid" style="--v:5" data-tip="Оплачено наличными в день визита: 500 000 сум"></i><i class="b-debt" style="--v:3" data-tip="Долг: 300 000 сум. Погашен переводом 17 ноября"></i></div><div class="bal-legend">${key('var(--good)', 'Оплачено <b>500 000</b>')}<span class="key"><i style="background:repeating-linear-gradient(135deg,var(--bad) 0 3px,transparent 3px 6px)"></i>Долг <b>300 000</b></span></div><div class="ledger" style="margin-top:12px"><div class="ledger-r"><span>Мезотерапия</span>${money(800000)}</div><div class="ledger-r"><span>Наличные 10 ноября</span>${money(-500000)}</div><div class="ledger-r total"><span>Осталось получить</span>${money(300000)}</div></div>`, foot: 'Долг — штриховка, а не сплошной цвет: его видно и без различения красного.' })}
${cc({ title: 'Клиенты по выручке', sub: 'За 12 месяцев · сум', noState: true, plot: `<div class="rank" data-in>${top.map((c, i) => `<span>${c.name}</span><div class="rank-bar"><i style="--v:${Math.round((c.revenue / top[0].revenue) * 100)};--i:${i}"></i></div><b>${num(c.revenue)}</b>`).join('')}</div>`, foot: 'Горизонтальные столбцы — для сравнения названий. Подпись и число стоят рядом со столбцом, а не на оси.', attrs: 'style="grid-column:1/-1"' })}
</div>`;
    },
  },
  {
    id: 'chart-rules', group: 'Данные', title: 'Правила графиков',
    lead: 'Что общего у всех графиков, каким видом на какой вопрос отвечать и как график ведёт себя на телефоне.',
    html: () => `
<div class="spec"><div class="spec-scroll"><table><thead><tr><th>Вопрос</th><th>Вид</th><th>Почему</th></tr></thead><tbody>
<tr><td>Сколько и из чего по месяцам</td><td>Столбцы с накоплением</td><td>Видна и сумма, и вклад каждого способа оплаты</td></tr>
<tr><td>Почему касса не равна выручке</td><td>Водопад</td><td>Каждый шаг — отдельное изменение с подписью</td></tr>
<tr><td>Как идёт месяц</td><td>Плавная линия с областью</td><td>Накопленный итог и тот же день прошлого месяца</td></tr>
<tr><td>Что приносит выручку</td><td>Кольцо, до шести долей</td><td>Части одного целого, в сумме 100 %</td></tr>
<tr><td>Как менялся показатель</td><td>Мини-график в плитке</td><td>Форма хода без осей и чисел</td></tr>
<tr><td>Когда кабинет занят</td><td>Тепловая карта</td><td>Две оси категорий и величина цветом</td></tr>
<tr><td>Что запланировано</td><td>Лента с окнами</td><td>Точные визиты и примерные сроки на одной шкале</td></tr>
<tr><td>Куда ушла партия</td><td>Клетки по единицам</td><td>Пять шприцев — пять клеток, а не линия</td></tr>
<tr><td>Сколько аванса осталось, сколько должен</td><td>Полоса доли</td><td>Одна длина, разделённая на части</td></tr>
</tbody></table></div></div>
<div class="sub"><h3>Анатомия и размеры</h3></div>
<div class="spec"><div class="spec-scroll"><table><thead><tr><th>Часть</th><th>Значение</th></tr></thead><tbody>
<tr><td>Высота сцены</td><td>280–300 px на ноутбуке, 220–250 px на телефоне</td></tr>
<tr><td>Сетка</td><td>Только горизонтальные линии цвета <code>line-soft</code>, ноль — <code>line-strong</code>. Вертикальных нет</td></tr>
<tr><td>Подписи осей</td><td>11 px · 550, цвет <code>ink-3</code>. Ось значений в млн, ось времени — месяц или число</td></tr>
<tr><td>Столбец</td><td>До 34 px шириной, верх скруглён на 4 px, между частями — зазор 2 px цвета поверхности</td></tr>
<tr><td>Линия</td><td>2,25 px, скруглённые концы, монотонное сглаживание. Прошлый период — 1,5 px, пунктир 4–5</td></tr>
<tr><td>Область</td><td>Градиент от 20 % до 0 под линией текущего периода</td></tr>
<tr><td>Точка</td><td>Радиус 4–5 px с кольцом цвета поверхности 2 px</td></tr>
<tr><td>Прямые подписи</td><td>Только важное: максимум, последний месяц, итоги водопада. Остальное — в подсказке</td></tr>
<tr><td>Легенда</td><td>Над графиком, слева. Квадрат 10 px и слово. Текст легенды — чернилами, не цветом ряда</td></tr>
<tr><td>Подсказка</td><td>Заголовок, строки «ряд — значение», итог. Следует за указателем без задержки</td></tr>
<tr><td>Отрицательные</td><td>Вниз от нуля, штриховка для возвратов, знак «−» в подписи</td></tr>
<tr><td>Клавиатура</td><td>График получает фокус, стрелки двигают указатель, Esc убирает подсказку</td></tr>
<tr><td>Таблица</td><td>У основных графиков есть переключатель «График / Таблица» с теми же числами</td></tr>
</tbody></table></div></div>
<div class="sub"><h3>На телефоне</h3></div>
<div class="g3">
  <div class="card card-pad">${I('device', 'i-24')}<h4 class="c-h">Тот же график, другой шаг</h4><p class="c-p">Подписи месяцев — через один. Ось значений — три деления. Прямая подпись в конце линии убирается: её заменяет точка.</p></div>
  <div class="card card-pad">${I('zoom', 'i-24')}<h4 class="c-h">Касание вместо наведения</h4><p class="c-p">Палец ставит указатель на ближайший столбец или день, можно вести. Подсказка держится 6 с или до касания в другом месте.</p></div>
  <div class="card card-pad">${I('table', 'i-24')}<h4 class="c-h">Легенда и кольцо — столбиком</h4><p class="c-p">Кольцо встаёт над списком долей. Таблица под графиком превращается в карточки.</p></div>
</div>`,
  },
  {
    id: 'tables', group: 'Данные', title: 'Таблицы',
    lead: 'Таблица операций за ноябрь — настоящие строки демонстрационного кабинета. Сортируйте, фильтруйте, раскрывайте строку, выбирайте несколько. Сузьте окно — строки станут карточками.',
    html: ({ d }) => `
<div class="stage-bar">
  <span class="stage-label">Плотность</span>${seg('density', [['normal', 'Обычно 48'], ['roomy', 'Просторно 56'], ['dense', 'Плотно 38']], 'Плотность строк')}
  <span class="grow"></span>
  <span class="stage-label">Состояние</span>${seg('tstate', [['data', 'Данные'], ['loading', 'Загрузка'], ['empty', 'Пусто'], ['error', 'Ошибка']], 'Состояние таблицы')}
</div>
<div class="tbl rv" data-table="ops" data-density="normal" data-state="data">
  <div class="tbl-tools"><div class="input">${I('search')}<input type="search" data-q placeholder="Клиент или операция" aria-label="Поиск по таблице"></div><span class="grow" style="flex:1"></span><span class="meta hide-narrow"><span>${I('today')}Ноябрь 2026</span><span>${I('lock')}Записи не редактируются</span></span></div>
  <div class="tbl-filters" role="group" aria-label="Вид операции"></div>
  <div class="tbl-bulk" aria-live="polite"></div>
  <div class="tbl-scroll" tabindex="0" role="region" aria-label="Операции за ноябрь"><table><thead></thead><tbody></tbody><tfoot></tfoot></table></div>
  <div class="tbl-state tbl-state-empty"><div class="state"><div class="state-ico">${I('search', 'i-24')}</div><h5>Ничего не найдено</h5><p>По этому фильтру операций нет. Измените запрос или сбросьте фильтр.</p><button type="button" class="btn btn-sm" data-reset>Сбросить фильтр</button></div></div>
  <div class="tbl-state tbl-state-error"><div class="state state-bad"><div class="state-ico">${I('offline', 'i-24')}</div><h5>Не удалось загрузить операции</h5><p>Нет связи с сервером. Записи в безопасности.</p><button type="button" class="btn btn-sm" data-tretry>${I('refresh')}<span>Повторить</span></button></div></div>
  <div class="tbl-foot"><span data-range></span><span class="hide-narrow">· по 10 на странице</span><div class="pager" role="navigation" aria-label="Страницы"></div></div>
</div>
<div class="sub"><h3>Правила таблицы</h3></div>
<div class="spec"><div class="spec-scroll"><table><thead><tr><th>Часть</th><th>Правило</th></tr></thead><tbody>
<tr><td>Плотность</td><td>48 px — по умолчанию; 56 px — для сенсорных экранов; 38 px — для сверки на большом мониторе</td></tr>
<tr><td>Шапка</td><td>Закреплена при прокрутке. Микро-метка 11 px прописными, фон <code>surface-2</code></td></tr>
<tr><td>Числа</td><td>По правому краю, табличные цифры. Ноль — тире. Отрицательные — «−» и цвет</td></tr>
<tr><td>Сортировка</td><td>Нажатие на заголовок. Сначала новые записи; деньги — по убыванию, имена — по алфавиту. Стрелка у активного столбца</td></tr>
<tr><td>Фильтры</td><td>Метки со счётчиками над таблицей, один активный. Поиск по клиенту и операции</td></tr>
<tr><td>Раскрытие</td><td>Нажатие на строку. Внутри — препарат, партия, себестоимость и действие «Обратная запись»</td></tr>
<tr><td>Выбор</td><td>Флажки слева. Над таблицей появляется полоса с числом выбранных и их суммой</td></tr>
<tr><td>Итоги</td><td>Нижняя строка закреплена и считает то, что видно по фильтру</td></tr>
<tr><td>Страницы</td><td>По 10 строк. «1–10 из ${d.ops.length}», номера и стрелки</td></tr>
<tr><td>Телефон</td><td>До 620 px ширины контейнера строка становится карточкой: клиент и касса сверху, операция и выручка снизу</td></tr>
<tr><td>Клавиатура</td><td>Tab — по строкам, Enter раскрывает, стрелки вверх и вниз переходят между строками</td></tr>
</tbody></table></div></div>`,
  },
];
