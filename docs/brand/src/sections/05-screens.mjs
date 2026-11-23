// Экраны: одна разметка на экран, рамка задаёт ширину. Телефон и ноутбук рисуются из одной функции.
const I = (n, c = '') => `<svg class="i ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const seg = (role, opts, label) => `<div class="seg seg-sm" data-role="${role}" role="group" aria-label="${label}">${opts.map(([v, t], i) => `<button type="button" data-v="${v}" aria-pressed="${i === 0}">${t}</button>`).join('')}</div>`;

const shell = (ctx, active, inner, task = false) => {
  const { d } = ctx;
  const nav = [['today', 'Сегодня', d.scene.visits.length], ['clients', 'Клиенты', d.clients.length], ['stock', 'Препараты', ''], ['finance', 'Финансы', ''], ['bars', 'Аналитика', '']];
  return `<div class="app">
<div class="app-chrome"><i></i><i></i><i></i><span>${I('lock')}glowdata.app</span></div>
<div class="app-status"><span>9:41</span><span><i></i></span></div>
<nav class="side app-side" aria-label="Разделы"><div class="side-brand">Glow Data</div>${nav.map(([k, l, c]) => `<a href="#screens-list" ${k === active ? 'aria-current="page"' : ''} aria-label="${l}">${I(k)}${l}${c !== '' ? `<span class="count">${c}</span>` : ''}</a>`).join('')}<div class="side-foot"><a href="#screens-list" class="side-prof" aria-label="Профиль: Ойдин Рашидова"><span class="av-ini">ОР</span><span>Ойдин Рашидова<small>Кабинет на Чиланзаре</small></span></a></div></nav>
<div class="app-main">${inner}</div>
${task ? '<div class="app-nohome"></div>' : `<nav class="tabbar app-tabbar" aria-label="Разделы">${nav.map(([k, l]) => `<button type="button" ${k === active ? 'aria-current="page"' : ''}>${I(k)}${l}</button>`).join('')}</nav>`}
</div>`;
};
const variants = (fn) => ['data', 'empty', 'error'].map((s, i) => `<div data-sstate="${s}" ${i ? 'hidden' : ''} style="height:100%">${fn(s)}</div>`).join('');
const demo = (ctx, id, fn, labels = ['Данные', 'Пусто', 'Ошибка'], note = '') => `
<div class="screen-demo">
  <div class="stage-bar"><span class="stage-label">Состояние экрана</span>${seg('sstate', [['data', labels[0]], ['empty', labels[1]], ['error', labels[2]]], 'Состояние экрана')}<span class="grow"></span><span class="stage-label">Устройство</span><div class="seg seg-sm" data-role="dev" role="group" aria-label="Устройство"><button type="button" data-v="phone" aria-pressed="true">${I('device')}iPhone · 440</button><button type="button" data-v="laptop" aria-pressed="false">${I('laptop')}Ноутбук · 1280</button></div></div>
  <div class="stage"><div class="frames" data-dev="phone">
    <div class="frame-slot slot-phone"><div class="frame" data-kind="phone" data-w="440" data-h="956" data-max="0.86"><div class="frame-in" style="width:440px;height:956px">${variants((s) => fn(ctx, s))}</div></div></div>
    <div class="frame-slot slot-laptop"><div class="frame" data-kind="laptop" data-w="1280" data-h="800"><div class="frame-in" style="width:1280px;height:800px">${variants((s) => fn(ctx, s))}</div></div></div>
  </div></div>
  ${note ? `<p class="cap">${note}</p>` : ''}
</div>`;
const errBanner = (text) => `<div class="banner banner-bad span-all" role="alert">${I('offline')}<div><b>Нет связи.</b> ${text}</div><button class="btn btn-sm" type="button">Повторить</button></div>`;
const tagFor = (v, lib) => (v.balanceBefore < 0 ? `<span class="tag tag-bad">Долг ${lib.num(-v.balanceBefore)}</span>` : v.balanceBefore > 0 ? `<span class="tag tag-accent">Аванс ${lib.num(v.balanceBefore)}</span>` : '');

/* ---------- 1. Сегодня ---------- */
const today = (ctx, state) => {
  const { d, lib } = ctx, { num, dm, range, wd } = lib;
  const vs = d.scene.visits, ags = d.scene.agreements;
  const now = vs.findIndex((v) => v.firstName === 'Дилноза');
  const expected = vs.reduce((n, v) => n + v.amount, 0);
  const week = `<div class="wk">${d.scene.week.map((w) => `<button type="button" ${w.date === d.scene.date ? 'aria-current="date"' : ''} aria-label="${dm(w.date)}, записей: ${w.visits}">${wd(w.date)}<b>${Number(w.date.slice(8))}</b><em>${Array.from({ length: Math.min(4, Math.ceil(w.visits / 2)) }, () => '<i></i>').join('')}</em></button>`).join('')}</div>`;
  const appts = vs.map((v, i) => `<button type="button" class="appt ${i < now ? 'is-done' : ''} ${i === now ? 'is-now' : ''}"><div class="appt-time">${v.time}<small>${v.minutes} мин</small></div><div style="min-width:0"><div class="appt-name">${v.client}</div><div class="appt-sub">${v.service}${i === now ? ' · 3 из 4' : ''}</div></div><div class="appt-end">${i < now ? `<span class="tag tag-good tag-plain">${I('check')}Закрыт</span>` : i === now ? '<span class="tag tag-accent tag-live">Сейчас</span>' : tagFor(v, lib) || `<span class="tag">${v.visitsBefore ? 'Записан' : 'Первый визит'}</span>`}</div></button>`).join('');
  const agree = ags.slice(-4).reverse().map((a) => `<div class="agree"><label class="check"><input type="checkbox" aria-label="Отметить сделанным: ${a.client}"><span class="box">${I('check')}</span></label><div style="flex:1;min-width:0"><div class="agree-t">${a.client}</div><div class="agree-s">${a.text} · ${range(a.from, a.to)}</div></div>${a.overdue ? '<span class="tag tag-warn">Срок прошёл</span>' : '<span class="tag tag-accent">Сегодня</span>'}</div>`).join('');
  const top = `<header class="app-top"><div><h3>Сегодня</h3><p class="app-sub">Четверг, ${dm(d.scene.date)}</p></div><button class="icon-btn icon-btn-line" type="button" aria-label="Поиск">${I('search')}</button><button class="btn btn-primary only-wide" type="button">${I('plus')}Записать<kbd style="background:transparent;border-color:rgba(255,255,255,.35);color:inherit">N</kbd></button></header>`;
  let body;
  if (state === 'empty') body = `<div class="app-col span-all">${week}<div class="card"><div class="state"><div class="state-ico">${I('today', 'i-24')}</div><h5>На сегодня записей нет</h5><p>Запишите клиента — это 10 секунд. Договорённости появятся здесь, когда придёт их срок.</p><button class="btn btn-primary" type="button">${I('plus')}Записать клиента</button></div></div></div>`;
  else body = `${state === 'error' ? errBanner('Показано расписание на 08:40. Новые записи появятся после обновления.') : ''}
<div class="app-col">${week}<div><div class="sect"><h4>Записи</h4><span class="count">${vs.length}</span><a href="#screens-list" class="only-wide">Вся неделя ${I('arrow-right')}</a></div><div class="stack">${appts}</div></div></div>
<div class="app-col"><div class="sum"><div><small>Сделано</small><b>${now} из ${vs.length}</b></div><div><small>Ожидается</small><b>${lib.mln(expected, 2)}<i>млн</i></b></div><div><small>Свободно</small><b>3 окна</b></div></div>
<div class="card card-pad"><div class="sect"><h4>Обещали написать</h4><span class="count count-accent">${ags.length}</span><a href="#screens-list">Все ${I('arrow-right')}</a></div>${agree}</div></div>`;
  return shell(ctx, 'today', `${top}<div class="app-body">${body}</div>${state === 'empty' ? '' : `<div class="app-cta only-phone"><button class="btn btn-primary btn-lg" type="button">${I('plus')}Записать клиента</button></div>`}`);
};

/* ---------- 2. Карта к приёму ---------- */
const visitCard = (ctx, state) => {
  const { d, lib, assets } = ctx, { money, num, dm } = lib;
  const dl = d.dilnoza, last = dl.ledger.filter((l) => l.o === 1)[1];
  const top = `<header class="app-top"><button class="icon-btn app-back" type="button" aria-label="Назад к списку дня">${I('chevron-left')}</button><div><h3>${state === 'empty' ? 'Анора Мирзаева' : dl.name}</h3><p class="app-sub">${state === 'empty' ? '10:30 · Пилинг · первый визит' : '11:30 · Биоревитализация · 3 из 4'}</p></div><button class="icon-btn icon-btn-line" type="button" aria-label="Позвонить">${I('phone')}</button></header>`;
  let body;
  if (state === 'empty') body = `<div class="app-col span-all app-narrow"><div class="card"><div class="state"><div class="state-ico">${I('clients', 'i-24')}</div><h5>Первый визит</h5><p>Истории, фото и расчётов пока нет. После закрытия приёма здесь появится прошлый визит.</p><button class="btn" type="button">${I('camera')}Снять фото «до»</button></div></div><div class="card card-pad"><div class="kv">${I('send')}<div><b>Источник: Instagram</b><small>Записана 12 ноября</small></div>${I('shield')}<div><b>Противопоказания не указаны</b><small>Спросите перед процедурой</small></div></div></div></div>`;
  else body = `${state === 'error' ? errBanner('Фото не загрузились. Данные визита показаны из памяти телефона.') : ''}
<div class="app-col">
  <div class="banner banner-warn">${I('shield')}<div><b>${dl.contraindications}.</b> ${dl.notes}</div></div>
  <div><div class="sect"><h4>Прошлый визит</h4><span class="tag tag-plain">${dm(last.date)}</span></div>
    <div class="card card-pad"><div class="kv">${I('syringe')}<div><b>Биоревитализация · процедура 2</b><small>${num(1000000)} сум из аванса</small></div>${I('batch')}<div><b>Ревиталь HA 2 мл · партия A</b><small>1 шприц · себестоимость ${num(last.cogs)} сум</small></div></div>
    <hr class="dash" style="margin:14px 0"><div class="pair">${state === 'error' ? `<div class="photo photo-add" style="aspect-ratio:1">${I('refresh', 'i-24')}<span>Не загрузилось.<br>Повторить</span></div><div class="photo photo-add" style="aspect-ratio:1">${I('refresh', 'i-24')}<span>Не загрузилось.<br>Повторить</span></div>` : `<button type="button" class="photo" style="aspect-ratio:1" aria-label="Открыть фото «до»"><img src="${assets.before}" alt="До" loading="lazy"><span class="photo-tag">До</span></button><button type="button" class="photo" style="aspect-ratio:1" aria-label="Открыть фото «после»"><img src="${assets.after}" alt="После" loading="lazy"><span class="photo-tag">После</span></button>`}</div></div></div>
</div>
<div class="app-col">
  <div class="card card-pad"><div class="hero-cap">${I('advance')}Аванс до приёма</div><div class="hero-num">${num(dl.balanceMorning)}<i>сум</i></div>
    <div class="bal" style="margin-top:14px"><i class="b-used" style="--v:2"></i><i class="b-left" style="--v:2"></i></div><div class="bal-ticks"><span>Списано <b>${num(2000000)}</b></span><span>Осталось <b>${num(dl.balanceMorning)}</b> из ${num(4000000)}</span></div></div>
  <div><div class="sect"><h4>Сегодня по плану</h4></div><div class="card card-pad"><div class="tl">
    <div class="tl-i done"><span class="tl-d">${I('check')}</span><div><div class="tl-t">Процедуры 1 и 2</div><div class="tl-s">10 сентября и 8 октября</div></div><span class="tl-e">${num(2000000)}</span></div>
    <div class="tl-i now"><span class="tl-d"></span><div><div class="tl-t">Процедура 3 · сегодня</div><div class="tl-s">Перенос с 5 ноября</div></div><span class="tl-e">${num(1000000)}</span></div>
    <div class="tl-i approx"><span class="tl-d"></span><div><div class="tl-t">Процедура 4</div><div class="tl-s">Ещё не согласована</div></div><span class="tl-e" style="color:var(--ink-3)">${num(1000000)}</span></div></div></div></div>
  <div class="app-cta only-wide" style="display:flex;gap:10px"><button class="btn btn-lg" type="button">${I('camera')}Снять фото «до»</button><button class="btn btn-primary btn-lg" type="button">К закрытию приёма${I('arrow-right')}</button></div>
</div>`;
  return shell(ctx, 'today', `${top}<div class="app-body">${body}</div><div class="app-cta only-phone"><button class="btn btn-lg" type="button" style="flex:0 0 auto" aria-label="Снять фото «до»">${I('camera')}Фото «до»</button><button class="btn btn-primary btn-lg" type="button">К закрытию${I('arrow-right')}</button></div>`, true);
};

/* ---------- 3. Закрытие приёма ---------- */
const closeVisit = (ctx, state) => {
  const { d, lib } = ctx, { money, num, range } = lib;
  const dl = d.dilnoza, p4 = dl.plan.steps[3];
  const top = `<header class="app-top"><button class="icon-btn app-back" type="button" aria-label="Назад к карте приёма">${I('chevron-left')}</button><div><h3>Закрытие приёма</h3><p class="app-sub">${dl.name} · 19 ноября, 11:30</p></div></header>`;
  if (state === 'empty') {
    // «пусто» для этого экрана — результат: приём закрыт
    return shell(ctx, 'today', `${top}<div class="app-body one"><div class="app-col app-narrow span-all" style="max-width:560px;margin:0 auto;width:100%"><div class="card done-card"><div class="done-ico">${I('check')}</div><h4 style="font-size:1.375rem;letter-spacing:-.03em">Приём закрыт</h4><p style="color:var(--ink-3);font-size:var(--t-sm);margin-top:4px">Записано в 12:34. Изменить нельзя — только обратной записью.</p></div>
<div class="card card-pad"><div class="kv">${I('advance')}<div><b>Аванс: ${num(dl.balanceMorning)} → ${num(dl.balanceAfter)} сум</b><small>Списано ${num(1000000)} за процедуру 3</small></div>${I('batch')}<div><b>Партия B: 5 → 4 шприца</b><small>Себестоимость ${num(500000)} сум</small></div>${I('course')}<div><b>Шаг 3 плана отмечен «сделано»</b><small>Осталась 1 процедура</small></div>${I('agreement')}<div><b>Договорённость на ${range(p4.from, p4.to)}</b><small>Появится на экране «Сегодня» 10 декабря</small></div></div></div>
<div style="display:flex;gap:10px"><button class="btn btn-lg" type="button" style="flex:1">Карта клиента</button><button class="btn btn-primary btn-lg" type="button" style="flex:1">К списку дня</button></div></div></div>`, true);
  }
  const err = state === 'error';
  const body = `${err ? errBanner('Приём не сохранён. Всё введённое на месте — нажмите «Завершить приём» ещё раз.') : ''}
<div class="app-col">
  <div><div class="sect"><h4>Что сделали</h4></div><div class="card card-pad"><div class="kv">${I('syringe')}<div><b>Биоревитализация · процедура 3 из 4</b><small>Цена в курсе ${num(1000000)} сум · разовая ${num(1200000)}</small></div></div></div></div>
  <div><div class="sect"><h4>Препарат и партия</h4>${err ? '<span class="tag tag-bad">Выберите партию</span>' : ''}</div><div class="stack">
    <button type="button" class="batch" aria-pressed="${!err}"><span class="batch-letter">B</span><span style="min-width:0"><span class="appt-name">Ревиталь HA 2 мл · партия B</span><span class="appt-sub" style="display:block">до февраля 2028 · ${num(500000)} сум за шприц</span></span><span class="cells"><i class="${err ? '' : 'now'}"></i><i></i><i></i><i></i><i></i></span></button>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><span style="font-size:var(--t-sm);color:var(--ink-2);font-weight:600">Израсходовано</span><div class="stepper" data-min="1" data-max="5"><button type="button" data-d="-" aria-label="Меньше" disabled>${I('minus')}</button><output>1</output><small>шприц</small><button type="button" data-d="+" aria-label="Больше">${I('plus')}</button></div></div></div></div>
  <div><div class="sect"><h4>Оплата</h4></div><div class="stack"><label class="switch" style="justify-content:space-between;flex-direction:row-reverse;width:100%;min-height:44px"><input type="checkbox" role="switch" checked><span class="track"></span>Списать ${num(1000000)} сум из аванса</label>
    <div class="field"><span class="label">Получено сегодня <em>наличные, карта или перевод</em></span><div class="input input-money"><input type="text" inputmode="numeric" placeholder="0" aria-label="Получено сегодня, сум"><span class="unit">сум</span></div></div></div></div>
  <div><div class="sect"><h4>Следующий этап</h4></div><div class="row" style="gap:8px"><button type="button" class="chip" data-window aria-pressed="false">через 2 недели</button><button type="button" class="chip" data-window aria-pressed="true">через 3–4 недели</button><button type="button" class="chip" data-window aria-pressed="false">${I('today')}точная дата</button><button type="button" class="chip" data-window aria-pressed="false">не планируем</button></div>
    <div class="banner" style="margin-top:10px">${I('window')}<div><b>${range(p4.from, p4.to)}, примерно.</b> Напомним на экране «Сегодня», когда окно откроется.</div></div></div>
  <div><div class="sect"><h4>Фото</h4></div><div class="row" style="gap:8px"><span class="tag tag-good tag-plain">${I('check')}«До» снято в 11:32</span><button type="button" class="chip">${I('camera')}Снять «после»</button></div></div>
</div>
<div class="app-col sticky-col">
  <div class="card card-pad"><div class="hero-cap">${I('advance')}Остаток аванса после визита</div><div class="hero-num"><span data-left data-now="${dl.balanceAfter}">${num(dl.balanceAfter)}</span><i>сум</i></div>
    <div class="bal" style="margin-top:14px"><i class="b-used" style="--v:2"></i><i class="b-now" data-bar-now style="--v:1"></i><i class="b-left" data-bar-left style="--v:1"></i></div>
    <div class="bal-legend"><span class="key" style="--c:var(--accent)"><i></i>Раньше</span><span class="key" style="--c:var(--today)"><i></i>Сегодня</span><span class="key" style="--c:var(--accent-soft-2)"><i></i>Останется</span></div>
    <div class="ledger" style="margin-top:12px"><div class="ledger-r"><span>Аванс до приёма</span>${money(dl.balanceMorning)}</div><div class="ledger-r"><span>Списать за процедуру</span>${money(-1000000)}</div><div class="ledger-r"><span>Получено сегодня</span>${money(0)}</div><div class="ledger-r total"><span>Останется</span>${money(dl.balanceAfter)}</div></div></div>
  <div class="app-cta only-wide"><button class="btn btn-primary btn-lg btn-block" type="button" data-async data-busy="Закрываем" data-done="Приём закрыт" data-toast="Приём закрыт. Аванс уменьшен на 1 000 000 сум.">${I('check')}<span class="btn-label">Завершить приём</span></button></div>
</div>`;
  return shell(ctx, 'today', `${top}<div class="app-body" data-close data-before="${dl.balanceMorning}" data-price="1000000">${body}</div><div class="app-cta app-cta-sum only-phone"><div class="cta-sum"><span>Останется аванса</span><b>${num(dl.balanceAfter)} <i>сум</i></b></div><button class="btn btn-primary btn-lg" type="button" data-async data-busy="Закрываем" data-done="Приём закрыт" data-toast="Приём закрыт. Аванс уменьшен на 1 000 000 сум.">${I('check')}<span class="btn-label">Завершить приём</span></button></div>`, true);
};

/* ---------- 4. Карта клиента ---------- */
const client = (ctx, state) => {
  const { d, lib, assets } = ctx, { money, num, dm, range, initials } = lib;
  const dl = d.dilnoza, led = dl.ledger.filter((l) => l.o === 1), p4 = dl.plan.steps[3];
  const isNew = state === 'empty';
  const top = `<header class="app-top"><button class="icon-btn app-back" type="button" aria-label="Назад к клиентам">${I('chevron-left')}</button><span class="avatar avatar-lg">${isNew ? 'АМ' : initials(dl.name)}</span><div><h3 style="font-size:1.5rem">${isNew ? 'Анора Мирзаева' : dl.name}</h3><p class="app-sub">${isNew ? '+998 90 555-01-31 · Instagram' : dl.phone + ' · рекомендация'}</p></div><button class="icon-btn icon-btn-line" type="button" aria-label="Позвонить">${I('phone')}</button><button class="icon-btn icon-btn-line" type="button" aria-label="Написать">${I('send')}</button></header>`;
  let body;
  if (isNew) body = `<div class="app-col span-all app-narrow"><div class="card"><div class="state"><div class="state-ico">${I('course', 'i-24')}</div><h5>Истории пока нет</h5><p>Визиты, фото, план и расчёты появятся после первого закрытого приёма.</p><button class="btn btn-primary" type="button">${I('plus')}Записать на приём</button></div></div></div>`;
  else body = `${state === 'error' ? errBanner('История показана на 08:40. Фото и расчёты обновятся, когда появится связь.') : ''}
<div class="app-col">
  <div class="tabs" role="tablist"><button type="button" role="tab" aria-selected="true">История<span class="count">3</span></button><button type="button" role="tab" aria-selected="false">План</button><button type="button" role="tab" aria-selected="false">Фото<span class="count">6</span></button><button type="button" role="tab" aria-selected="false">Расчёты</button></div>
  <div class="tl">${[...led].reverse().map((l, i) => `<div class="tl-i done"><span class="tl-d">${I('check')}</span><div><div class="tl-t">${l.title.replace(' курса', '').replace(', партия', ' · партия')}</div><div class="tl-s">${dm(l.date)} · Ревиталь HA 2 мл · 1 шприц</div>${i === 0 ? `<div class="pair" style="max-width:220px;margin-top:10px"><span class="photo" style="aspect-ratio:1"><img src="${assets.before}" alt="До" loading="lazy"><span class="photo-tag">До</span></span><span class="photo" style="aspect-ratio:1"><img src="${assets.after}" alt="После" loading="lazy"><span class="photo-tag">После</span></span></div>` : `<div class="meta" style="margin-top:6px"><span>${I('camera')}2 фото</span></div>`}</div><span class="tl-e">${num(l.revenue)}</span></div>`).join('')}
  <div class="tl-i"><span class="tl-d" style="border-color:var(--accent)"></span><div><div class="tl-t">Аванс за курс из 4 процедур</div><div class="tl-s">1 сентября · перевод</div></div><span class="tl-e" style="color:var(--good)">+${num(4000000)}</span></div></div>
</div>
<div class="app-col">
  <div class="card card-pad"><div class="hero-cap">${I('advance')}Остаток аванса</div><div class="hero-num">${num(dl.balanceAfter)}<i>сум</i></div><div class="bal" style="margin-top:14px"><i class="b-used" style="--v:3"></i><i class="b-left" style="--v:1"></i></div><div class="bal-ticks"><span>Списано <b>${num(3000000)}</b></span><span>из ${num(4000000)}</span></div></div>
  <div class="card card-pad"><div class="sect"><h4>Следующий шаг</h4><span class="tag tag-accent">Согласовано</span></div><div class="kv">${I('window')}<div><b>Процедура 4 · ${range(p4.from, p4.to)}</b><small>Примерное окно, через 3–4 недели</small></div>${I('agreement')}<div><b>Написать о четвёртой процедуре</b><small>Напомним 10 декабря</small></div></div></div>
  <div class="banner banner-warn">${I('shield')}<div><b>${dl.contraindications}.</b> ${dl.notes}</div></div>
</div>`;
  return shell(ctx, 'clients', `${top}<div class="app-body">${body}</div>${isNew ? '' : `<div class="app-cta only-phone"><button class="btn btn-primary btn-lg" type="button">${I('plus')}Записать на приём</button></div>`}`);
};

/* ---------- 5. Финансы ---------- */
const finance = (ctx, state) => {
  const { d, lib } = ctx, { num, delta, dshort, mln } = lib;
  const ms = d.months, m = ms.at(-1), p = ms.at(-2);
  const top = `<header class="app-top"><div><h3>Финансы</h3><p class="app-sub">${m.full} ${m.year} · закрытый месяц</p></div><span class="btn-group"><button class="btn btn-sm" type="button" aria-label="Прошлый месяц">${I('chevron-left')}</button><button class="btn btn-sm" type="button">${m.full}</button><button class="btn btn-sm" type="button" aria-label="Следующий месяц" disabled>${I('chevron-right')}</button></span></header>`;
  const tile = (l, k, lower) => `<div class="mt"><span class="kpi-l">${l}</span><span class="kpi-v"><b>${k === 'visits' ? m[k] : mln(m[k], 2)}</b><i>${k === 'visits' ? '' : 'млн'}</i></span><span class="kpi-d">${delta(m[k], p[k], { lowerIsBetter: lower })}</span><span class="mt-s" data-spark="${ms.map((x) => x[k]).join(',')}"></span></div>`;
  let body;
  if (state === 'empty') body = `<div class="app-col span-all app-narrow"><div class="mini-tiles">${['Касса', 'Выручка', 'После затрат', 'Авансы', 'Долги'].map((l) => `<div class="mt"><span class="kpi-l">${l}</span><span class="kpi-v"><b>0</b><i>сум</i></span><span class="kpi-d"><span class="delta delta-flat">нет базы для сравнения</span></span></div>`).join('')}</div><div class="card"><div class="state"><div class="state-ico">${I('finance', 'i-24')}</div><h5>В декабре операций пока нет</h5><p>Поступления и начисления появятся после первого закрытого приёма или платежа.</p><button class="btn" type="button">${I('chevron-left')}Открыть ноябрь</button></div></div></div>`;
  else body = `${state === 'error' ? errBanner('Показаны итоги на 14:02. Сегодняшние операции появятся после обновления.') : ''}
<div class="mini-tiles">${tile('Касса', 'cash')}${tile('Выручка', 'revenue')}${tile('После затрат', 'margin')}${tile('Авансы клиентов', 'advancesEnd')}${tile('Долги клиентов', 'debtsEnd', true)}</div>
<div class="app-col"><figure class="cc" data-state="data"><div class="cc-head"><div><h4>Выручка накопленным итогом</h4><p>${m.full} и ${p.full.toLowerCase()} · млн сум</p></div></div><div class="cc-legend"><span class="key" style="--c:var(--s1)"><i></i>${m.full}</span><span class="key dash" style="--c:var(--ink-4)"><i></i>${p.full}</span></div><div data-chart="line"></div></figure>
  <div class="only-wide"><div class="sect"><h4>Последние операции</h4><a href="#tables">Все ${d.ops.length} ${I('arrow-right')}</a></div><div class="card" style="padding:6px">${d.ops.slice(-5).reverse().map((o) => `<div class="lrow"><span class="lrow-main"><span class="lrow-t">${o.client}<span class="tag ${o.kind === 'Возврат' ? 'tag-bad' : o.kind === 'Оплата' ? 'tag-good' : o.kind === 'Пересчёт' ? 'tag-warn' : ''}">${o.kind === 'Начисление' ? 'Услуга' : o.kind}</span></span><span class="lrow-s">${dshort(o.date)} · ${o.title}</span></span><span class="lrow-end"><b style="font-weight:650">${o.cash ? num(o.cash) : num(o.revenue)}</b><small>${o.cash ? 'касса' : 'выручка'}</small></span></div>`).join('')}</div></div></div>
<div class="app-col"><div class="card card-pad"><div class="sect"><h4>Должны клиенты</h4><span class="count">${d.debtors.length}</span></div>${d.debtors.slice(0, 4).map((c) => `<div class="ledger-r"><span>${c.name}</span><b style="color:var(--bad)">${num(-c.balance)}</b></div>`).join('')}${d.debtors.length > 4 ? `<div class="ledger-r"><span>Ещё ${d.debtors.length - 4} ${d.debtors.length - 4 < 5 ? 'клиента' : 'клиентов'}</span><b style="color:var(--bad)">${num(-d.debtors.slice(4).reduce((n, c) => n + c.balance, 0))}</b></div>` : ''}<div class="ledger-r total"><span>Всего долгов</span><span>${num(m.debtsEnd)} <span style="font-size:var(--t-xs);color:var(--ink-3);font-weight:550">сум</span></span></div></div>
  <div class="card card-pad"><div class="sect"><h4>Из чего выручка</h4></div><div class="rank" style="grid-template-columns:minmax(0,1.2fr) minmax(0,1fr) auto">${d.services.cur.rows.slice(0, 5).map((r, i) => `<span>${r.name}</span><div class="rank-bar"><i style="--v:${Math.round((r.revenue / d.services.cur.rows[0].revenue) * 100)};--c:var(--s${i + 1})"></i></div><b>${r.share} %</b>`).join('')}</div></div></div>`;
  return shell(ctx, 'finance', `${top}<div class="app-body">${body}</div>`);
};

export default [
  {
    id: 'screens-list', group: 'Экраны', title: 'Перечень экранов',
    lead: 'Первая версия — пять рабочих экранов и вход. Каждый спроектирован дважды: для руки с телефоном во время приёма и для ноутбука вечером. Разметка одна, компоновку меняет ширина.',
    html: () => `<div class="inv">
${[['today', 'Сегодня', ['Неделя и записи дня', 'Быстрая запись', 'Кому обещали написать', 'Пусто · нет связи']], ['syringe', 'Карта к приёму', ['Прошлый визит: препарат, партия', 'Фото «до» и «после» в два касания', 'Аванс и шаг плана', 'Первый визит · фото не загрузились']], ['check', 'Закрытие приёма', ['Услуга, партия, количество', 'Списание из аванса, оплата', 'Следующий этап окном', 'Ошибка сохранения · приём закрыт']], ['clients', 'Карта клиента', ['История визитов с фото', 'План на несколько месяцев', 'Расчёты: аванс и долг', 'Новый клиент · нет связи']], ['finance', 'Финансы', ['Показатели месяца с раскрытием', 'Графики и должники', 'Таблица операций', 'Пустой период · нет связи']], ['lock', 'Вход', ['Почта и пароль', 'Ошибка входа', 'Свой кабинет у каждого специалиста']]].map(([i, t, l]) => `<div class="card rv"><h4>${I(i)}${t}</h4><ul>${l.map((x) => `<li>${x}</li>`).join('')}</ul></div>`).join('')}
</div>`,
  },
  { id: 'screen-today', group: 'Экраны', title: 'Сегодня', lead: 'Первый экран дня. Сверху — неделя, под ней записи по времени. Текущий приём обведён синим. Договорённости, срок которых пришёл, стоят рядом — на телефоне ниже списка, на ноутбуке справа.', html: (ctx) => demo(ctx, 'today', today, undefined, 'На телефоне кнопка «Записать клиента» закреплена над нижней панелью. На ноутбуке она переезжает в шапку и получает подсказку клавиши N.') },
  { id: 'screen-visit', group: 'Экраны', title: 'Карта к приёму', lead: 'Открывается нажатием на запись. Отвечает на вопросы до процедуры: что делали в прошлый раз, каким препаратом, что с деньгами и о чём предупредить.', html: (ctx) => demo(ctx, 'visit', visitCard, ['Данные', 'Первый визит', 'Ошибка'], 'Противопоказания стоят первыми и не сворачиваются. Прошлые фото открываются в два касания от списка дня.') },
  { id: 'screen-close', group: 'Экраны', title: 'Закрытие приёма', lead: 'Один экран вместо мастера из шагов. Главное число подписано и разложено: сколько было, сколько спишется, сколько останется. Кнопка «Завершить приём» принимает нажатие один раз.', html: (ctx) => demo(ctx, 'close', closeVisit, ['Заполнено', 'Приём закрыт', 'Ошибка'], 'Нажмите «Завершить приём»: кнопка покажет ход, затем результат, второе нажатие в это время не сработает. На ноутбуке итог с кнопкой остаётся справа, пока прокручивается форма.') },
  { id: 'screen-client', group: 'Экраны', title: 'Карта клиента', lead: 'Память о клиенте: что делали, что запланировано и как сходятся деньги. История идёт от нового к старому, аванс стоит отдельной строкой в конце.', html: (ctx) => demo(ctx, 'client', client, ['Данные', 'Новый клиент', 'Ошибка']) },
  { id: 'screen-finance', group: 'Экраны', title: 'Финансы', lead: 'Месяц одной страницей: пять показателей со сравнением, ход выручки, должники и состав по услугам. Деньги в плитках — в миллионах, точные суммы — в таблице операций.', html: (ctx) => demo(ctx, 'finance', finance, ['Данные', 'Пустой период', 'Ошибка']) },
  {
    id: 'responsive', group: 'Экраны', title: 'Адаптивность',
    lead: 'Экран «Сегодня» на семи ширинах. Переключайте — рамка меняет настоящий размер, а компоновка перестраивается сама.',
    html: (ctx) => `<div class="screen-demo stage">
<div class="lab-bar"><span class="stage-label">Ширина</span>${seg('device', [['440x956', '440 · iPhone'], ['375x812', '375'], ['768x1024', '768 · планшет'], ['1024x768', '1024'], ['1280x800', '1280'], ['1440x900', '1440'], ['1920x1080', '1920']], 'Ширина экрана')}</div>
<div class="lab-stage frame-slot"><div class="frame" data-kind="phone" data-w="440" data-h="956" data-max="0.72"><div class="frame-in" style="width:440px;height:956px">${today(ctx, 'data')}</div></div></div>
</div>
<div class="sub"><h3>Что меняется на каждой ширине</h3></div>
<div class="spec"><div class="spec-scroll"><table><thead><tr><th>Ширина</th><th>Навигация</th><th>Содержание</th><th>Главная кнопка</th></tr></thead><tbody>
<tr><td>375–699 px</td><td>Нижняя панель, 3 раздела</td><td>Одна колонка, поля 16 px</td><td>48 px, закреплена внизу</td></tr>
<tr><td>700–999 px</td><td>Нижняя панель</td><td>Одна колонка до 720 px по центру, поля 28 px</td><td>Внизу</td></tr>
<tr><td>1000–1199 px</td><td>Боковая панель 64 px, только знаки</td><td>Две колонки 1,45 : 1</td><td>В шапке экрана</td></tr>
<tr><td>1200–1679 px</td><td>Боковая панель 220 px с подписями и счётчиками</td><td>Две колонки, поля 32 px</td><td>В шапке, с подсказкой клавиши</td></tr>
<tr><td>от 1680 px</td><td>Боковая панель 220 px</td><td>Содержание не шире 1320 px</td><td>В шапке</td></tr>
<tr><td>Телефон боком</td><td>Нижняя панель уходит влево как узкая боковая</td><td>Две колонки, учтены вырезы слева и справа</td><td>В шапке</td></tr>
</tbody></table></div></div>
<div class="sub"><h3>Пороги для приложения — один набор</h3></div>
<div class="spec"><div class="spec-scroll"><table><thead><tr><th>Чей порог</th><th>Ширина</th><th>Что меняется</th></tr></thead><tbody>
<tr><td>Экран (контейнер <code>app</code>)</td><td>700 · 1000 · 1200 · 1680</td><td>Навигация и колонки — по таблице выше. Других порогов у экрана нет</td></tr>
<tr><td>Плитки показателей</td><td>своя ширина 400 · 760</td><td>По две плитки, затем по три в ряд</td></tr>
<tr><td>Таблица</td><td>своя ширина 620</td><td>Строки становятся карточками</td></tr>
<tr><td>Карточка графика</td><td>своя ширина 520</td><td>Подписи над полосами, легенда в две строки</td></tr>
<tr><td>Телефон боком</td><td>высота до 500</td><td>Шапка не закреплена, панель слева 64 px</td></tr>
</tbody></table></div></div>
<p class="ref-note">В самой книге порогов больше (440, 480, 560, 640, 720) — это образцы, а не правило. В приложение переносится только этот набор.</p>
<div class="sub"><h3>Безопасные зоны и клавиатура</h3></div>
<div class="spec"><div class="spec-scroll"><table><thead><tr><th>Место</th><th>Правило</th></tr></thead><tbody>
<tr><td>Шапка</td><td>Отступ сверху <code>env(safe-area-inset-top)</code></td></tr>
<tr><td>Нижняя панель и закреплённая кнопка</td><td>Отступ снизу <code>env(safe-area-inset-bottom)</code>. Кнопка над панелью: 56 + 12 + отступ снизу</td></tr>
<tr><td>Лист</td><td>Отступ снизу — внутри подвала листа</td></tr>
<tr><td>Открыта клавиатура</td><td>Нижняя панель прячется, закреплённая кнопка поднимается над клавиатурой, лист с полем растягивается до верха</td></tr>
</tbody></table></div></div>`,
  },
];
