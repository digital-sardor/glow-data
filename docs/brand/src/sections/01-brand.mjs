// Бренд: обложка, характер, правила, словесный знак, голос.
import { phrasebook } from '../parts/reference.mjs';
export default [
  {
    id: 'cover', group: 'Бренд', title: 'Обложка', bare: true,
    html: ({ d, lib, version, assets }) => {
      const { money, ico, dm, num } = lib;
      const dil = d.today.visits.find((v) => v.firstName === 'Дилноза');
      const m = d.months.at(-1), p = d.months.at(-2);
      const bB = d.batches.find((b) => b.prepId === 'p-ha' && b.label === 'B');
      return `<div class="cover">
  <div class="cover-top"><span>Брендбук и UI kit</span><span>Издание ${String(version).padStart(2, '0')} · ноябрь 2026</span></div>
  <h1 class="cover-title"><span>Glow</span> <span>Data</span></h1>
  <div class="cover-labels" aria-hidden="true">
    <span class="lbl lbl-a">${ico('advance')}Аванс ${num(d.dilnoza.balanceMorning)}</span>
    <span class="lbl lbl-b">${ico('batch')}Партия ${bB.label} · ${bB.left + 1} из ${bB.qty}</span>
    <span class="lbl lbl-c">${ico('window')}через 3–4 недели</span>
  </div>
  <p class="cover-lead">Кабинет косметолога, в котором видно три вещи: что делали в прошлый раз, что происходит на приёме сейчас и какой шаг следующий. Деньги и препараты сходятся до сума.</p>
  <div class="cover-collage">
    <div class="cv cv-1 card card-raised rv" style="--i:1">
      <div class="cv-cap">Сегодня · ${dm(d.today.date)}</div>
      <div class="appt is-now"><div class="appt-time">${dil.time}<small>${dil.minutes} мин</small></div><div><div class="appt-name">${dil.client}</div><div class="appt-sub">${dil.service} · 3 из 4</div></div><div class="appt-end"><span class="tag tag-accent">Сейчас</span></div></div>
      <div class="meta" style="margin-top:12px"><span>${ico('batch')}Партия ${dil.batch.label}</span><span>${ico('advance')}Аванс ${num(dil.balanceBefore)}</span><span>${ico('camera')}Фото «до»</span></div>
    </div>
    <div class="cv cv-2 card card-raised rv" style="--i:2">
      <div class="kpi-l">Выручка · ${m.full.toLowerCase()}</div>
      <div class="kpi-v"><b data-count="${m.revenue}">${num(m.revenue)}</b><i>сум</i></div>
      <div class="kpi-d">${lib.delta(m.revenue, p.revenue)}<small>к октябрю</small></div>
      <div class="cv-spark" data-spark="${d.months.map((x) => x.revenue).join(',')}"></div>
    </div>
    <div class="cv cv-3 card card-raised rv" style="--i:3">
      <div class="cv-cap">Курс · осталось</div>
      <div class="bal" style="margin:10px 0 0"><i class="b-used" style="--v:2"></i><i class="b-now" style="--v:1"></i><i class="b-left" style="--v:1"></i></div>
      <div class="bal-legend"><span class="key" style="--c:var(--accent)"><i></i>сделано 2</span><span class="key" style="--c:var(--today)"><i></i>сегодня</span><span class="key" style="--c:var(--accent-soft-2)"><i></i>впереди 1</span></div>
      <div class="ledger" style="margin-top:8px"><div class="ledger-r total"><span>Остаток</span>${money(d.dilnoza.balanceAfter)}</div></div>
    </div>
    <div class="cv cv-4 card card-raised rv" style="--i:4">
      <div class="cv-cap">До и после</div>
      <div class="pair"><span class="photo" style="aspect-ratio:1"><img src="${assets.before}" alt="Учебный снимок «до»"><span class="photo-tag">До</span></span><span class="photo" style="aspect-ratio:1"><img src="${assets.after}" alt="Учебный снимок «после»"><span class="photo-tag">После</span></span></div>
      <div class="meta" style="margin-top:12px"><span>${ico('syringe')}Ревиталь HA 2 мл</span><span>${ico('batch')}Партия B</span></div>
    </div>
  </div>
  <div class="cover-foot">
    <span>${ico('device')}iPhone 17 Pro Max — главный экран</span><span>${ico('laptop')}Ноутбук — расписание, база, деньги</span><span>${ico('sun')}Светлая и тёмная темы</span><span>${ico('shield')}Все люди и суммы вымышлены</span>
  </div>
</div>`;
    },
  },
  {
    id: 'character', group: 'Бренд', title: 'Характер',
    lead: 'Glow Data — рабочий инструмент рядом с кушеткой. Он не украшает приём и не продаёт красоту. Он держит в порядке память о клиенте, деньги и препараты.',
    html: ({ lib: { ico } }) => `
<div class="traits">
  ${[
    ['Спокойный', 'Белая бумага, тёмные чернила, один синий акцент. На экране нет ничего, что спорит с лицом клиента и с фотографией кожи.', 'drop'],
    ['Точный', 'Суммы целые, в сумах, с подписью. Аванс, долг и остаток партии видны числом, а не намёком. Примерное всегда помечено как примерное.', 'check'],
    ['Быстрый', 'Главные действия — под большим пальцем. Обычный приём закрывается за 45 секунд, прошлое фото открывается в два касания.', 'clock'],
  ].map(([t, p, i], k) => `<div class="trait rv" style="--i:${k}"><div class="trait-i">${ico(i, 'i-24')}</div><h3>${t}</h3><p>${p}</p></div>`).join('')}
</div>
<div class="sub"><h3>Каким он не бывает</h3></div>
<div class="spec"><div class="spec-scroll"><table>
<thead><tr><th>Вместо</th><th>Glow Data</th><th>Почему</th></tr></thead>
<tbody>
<tr><td>Розовая «бьюти»-эстетика</td><td>Нейтральная бумага и navy</td><td>Инструмент специалиста, а не витрина салона</td></tr>
<tr><td>Серые плашки под каждый блок</td><td>Белые поверхности и волосяные линии</td><td>Серое на сером выглядит грязно и глушит цифры (D-020)</td></tr>
<tr><td>Синяя тёмная тема</td><td>Нейтральный графит</td><td>Синий фон искажает цвет кожи на фото (D-020)</td></tr>
<tr><td>Крупное число без объяснения</td><td>Число, подпись, сравнение и состав</td><td>«−400 000» без контекста не говорит, хорошо это или плохо</td></tr>
<tr><td>Угловатые линии графиков</td><td>Плавные монотонные кривые</td><td>Ломаная читается как шум, а не как ход месяца (D-023)</td></tr>
</tbody></table></div></div>`,
  },
  {
    id: 'laws', group: 'Бренд', title: 'Правила интерфейса',
    lead: 'Семь правил, по которым решается любой спорный экран. Если решение нарушает правило — оно неверное, как бы красиво ни выглядело.',
    html: () => [
      ['Одно главное действие на экране', 'Синяя кнопка одна. На телефоне она закреплена внизу, над безопасной зоной. Остальные действия — тише.'],
      ['Число всегда с единицей и смыслом', 'Сумма идёт с «сум», дата — с месяцем словом. Рядом стоит то, с чем её сравнивать: прошлый месяц, остаток, план.'],
      ['Цвет не говорит один', 'Статус — это точка, слово и, если нужно, знак. Минус пишется знаком «−», а не только красным.'],
      ['Примерное выглядит примерным', 'Окно «через 3–4 недели» — штриховая рамка, точная дата — сплошная заливка. Их нельзя спутать.'],
      ['Движение объясняет', 'Лист выезжает оттуда, куда вернётся. График рисуется слева направо один раз. То, чем пользуются десятки раз в день, не анимируется.'],
      ['Каждое состояние нарисовано', 'Пусто, загрузка, ошибка, недоступно, успех — у каждого элемента. Ошибка называет причину и следующий шаг и не стирает введённое.'],
      ['Записи о деньгах не исчезают', 'Платёж и списание нельзя удалить или поправить. Исправление — обратная запись, и обе строки видны.'],
    ].map(([t, p], i) => `<div class="rule rv"><div class="rule-n">${i + 1}</div><h3>${t}</h3><p>${p}</p></div>`).join(''),
  },
  {
    id: 'wordmark', group: 'Бренд', title: 'Словесный знак',
    lead: 'У первой версии нет отдельной эмблемы (D-016). Имя набрано шрифтом Manrope, плотно, с маленькой буквы после заглавной. Два слова стоят как одно.',
    html: () => `
<div class="duo">
  <div data-theme="light"><span class="duo-tag">Светлая</span><div class="wm-stage"><span class="wm wm-xl">Glow Data</span></div></div>
  <div data-theme="dark"><span class="duo-tag">Тёмная</span><div class="wm-stage"><span class="wm wm-xl">Glow Data</span></div></div>
</div>
<div class="sub"><h3>Размеры и поле</h3><p>Свободное поле вокруг — высота заглавной G. Меньше 14 px знак не ставится.</p></div>
<div class="stage stage-plain"><div class="wm-sizes">
  ${[[56, 'Обложка, вход'], [28, 'Шапка книги'], [20, 'Боковая панель'], [14, 'Минимум']].map(([s, l]) => `<div><span class="wm" style="font-size:${s}px">Glow Data</span><small>${s} px · ${l}</small></div>`).join('')}
  <div><span class="wm-clear"><span class="wm" style="font-size:28px">Glow Data</span></span><small>Поле = высота G</small></div>
</div></div>
<div class="sub"><h3>Так нельзя</h3></div>
<div class="g4 wm-miss">
  ${[
    ['<span class="wm" style="font-size:26px;letter-spacing:.04em">Glow Data</span>', 'Разрядка'],
    ['<span class="wm" style="font-size:26px;font-style:italic;transform:skewX(-10deg);display:inline-block">Glow Data</span>', 'Наклон'],
    ['<span class="wm" style="font-size:26px;color:var(--bad)">Glow Data</span>', 'Чужой цвет'],
    ['<span class="wm" style="font-size:26px;text-transform:uppercase">Glow Data</span>', 'Все заглавные'],
    ['<span class="wm" style="font-size:26px;font-weight:300">Glow Data</span>', 'Тонкое начертание'],
    ['<span class="wm" style="font-size:26px">Glow<br>Data</span>', 'Перенос на две строки'],
    ['<span class="wm" style="font-size:26px;text-shadow:0 0 14px var(--accent)">Glow Data</span>', 'Свечение'],
    ['<span class="wm" style="font-size:26px;font-family:Georgia,serif">Glow Data</span>', 'Другой шрифт'],
  ].map(([h, t]) => `<div class="dd dd-no"><div class="dd-body">${h}</div><div class="dd-note"><svg class="i" aria-hidden="true"><use href="#i-close"/></svg>${t}</div></div>`).join('')}
</div>`,
  },
  {
    id: 'voice', group: 'Бренд', title: 'Голос продукта',
    lead: 'Интерфейс говорит как внимательный администратор: коротко, по делу, на «вы». Он называет вещи словами косметолога, а не программиста.',
    html: ({ lib: { ico } }) => `
<div class="spec"><div class="spec-scroll"><table>
<thead><tr><th>Ситуация</th><th>Пишем</th><th>Не пишем</th></tr></thead>
<tbody>
<tr><td>Кнопка</td><td>Завершить приём</td><td>Сохранить · ОК · Отправить</td></tr>
<tr><td>Пустой день</td><td>На сегодня записей нет. Запишите клиента — это 10 секунд.</td><td>Нет данных</td></tr>
<tr><td>Ошибка сети</td><td>Не удалось сохранить: нет связи. Введённое на месте, попробуйте ещё раз.</td><td>Ошибка 503</td></tr>
<tr><td>Аванс</td><td>Остаток аванса 1 000 000 сум</td><td>Баланс: 1000000</td></tr>
<tr><td>Долг</td><td>Клиент должен 300 000 сум</td><td>Задолженность −300 000</td></tr>
<tr><td>Примерный срок</td><td>Следующий этап через 3–4 недели, 10–17 декабря</td><td>Следующий визит: 10.12.2026</td></tr>
<tr><td>Исправление</td><td>Сделать обратную запись</td><td>Удалить платёж</td></tr>
<tr><td>Успех</td><td>Приём закрыт. Аванс уменьшен на 1 000 000 сум.</td><td>Успешно!</td></tr>
</tbody></table></div></div>
<div class="sub"><h3>Три правила текста</h3></div>
<div class="g3">
  <div class="card card-pad">${ico('check', 'i-24')}<h4 class="c-h">Действие называет результат</h4><p class="c-p">«Завершить приём», «Записать», «Вернуть 400 000 сум». Глагол и предмет.</p></div>
  <div class="card card-pad">${ico('agreement', 'i-24')}<h4 class="c-h">Ошибка — причина и шаг</h4><p class="c-p">Что случилось и что сделать. Без кодов, без извинений, без слова «некорректный».</p></div>
  <div class="card card-pad">${ico('tag', 'i-24')}<h4 class="c-h">Один предмет — одно слово</h4><p class="c-p">Аванс, долг, партия, приём, договорённость, шаг плана. Синонимов нет.</p></div>
</div>`,
  },
  phrasebook,
];
