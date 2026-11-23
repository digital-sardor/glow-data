// Общие помощники карточек графиков: заголовок, легенда, состояния, таблица, подписи.
export const I = (n, c = '') => `<svg class="i ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
export const seg = (role, opts, label, cls = 'seg-sm') => `<div class="seg ${cls}" data-role="${role}" role="group" aria-label="${label}">${opts.map(([v, t], i) => `<button type="button" data-v="${v}" aria-pressed="${i === 0}">${t}</button>`).join('')}</div>`;
export const key = (c, t, cls = '') => `<span class="key ${cls}" style="--c:${c}"><i></i>${t}</span>`;
export const states = (kind = 'bars') => `
<div class="cc-state cc-state-loading" aria-label="Загрузка"><div class="sk-bars">${[42, 58, 50, 66, 74, 88, 70, 62, 80, 96, 100, 84].map((h) => `<i class="sk" style="--h:${kind === 'line' ? Math.round(h * 0.6 + 20) : h}%"></i>`).join('')}</div></div>
<div class="cc-state cc-state-empty"><div class="state"><div class="state-ico">${I('empty', 'i-24')}</div><h5>За этот период данных нет</h5><p>График появится после первого закрытого приёма или платежа в этом периоде.</p></div></div>
<div class="cc-state cc-state-error"><div class="banner banner-bad" role="alert">${I('offline')}<div><b>Нет связи.</b> Показаны данные на 14:02, новые появятся после обновления.</div><button type="button" class="btn btn-sm" data-retry>${I('refresh')}<span>Повторить</span></button></div></div>`;
// карточка графика: шапка, легенда, сцена с состояниями, таблица, подпись
export const cc = (o) => `<figure class="cc rv" data-state="data" data-view="chart" ${o.attrs || ''}>
<div class="cc-head"><div><h4>${o.title}</h4><p>${o.sub}</p>${o.reserve ? `<span class="reserve cc-reserve">${I('info', 'i-16')}Вид в запасе · не в первой версии</span>` : ''}</div><div class="cc-tools">${o.tools || ''}${o.table ? seg('view', [['chart', 'График'], ['table', 'Таблица']], 'Вид') : ''}</div></div>
${o.legend ? `<div class="cc-legend">${o.legend}</div>` : ''}
<div class="cc-body"><div class="cc-data"><div class="cc-plot">${o.plot}</div>${o.table ? `<div class="cc-table"><div class="spec"><div class="spec-scroll">${o.table}</div></div></div>` : ''}</div>${o.noState ? '' : states(o.kind)}</div>
${o.foot ? `<div class="cc-foot">${I('info')}<span>${o.foot}</span></div>` : ''}${o.phone ? `<div class="cc-foot cc-phone">${I('device')}<span><b>На телефоне.</b> ${o.phone}</span></div>` : ''}
</figure>`;

