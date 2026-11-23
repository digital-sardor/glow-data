// Издание 7: графики склада первой версии — остаток по препаратам и сроки годности партий в работе.
// Все числа — из демо-кабинета: закуплено = списано + остаток, сроки — из партий.
import { cc, key } from './kit.mjs';

const plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c);
const units = { шприц: ['шприц', 'шприца', 'шприцев'], флакон: ['флакон', 'флакона', 'флаконов'], ампула: ['ампула', 'ампулы', 'ампул'] };
const qty = (n, u) => `${n} ${units[u] ? plural(n, ...units[u]) : u}`;
const dd = (iso) => `${iso.slice(8)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
const months = (a, b) => { const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0); };

export default [{
  id: 'charts-stock', group: 'Данные', title: 'Склад: остатки и сроки',
  lead: 'Два вида для препаратов. Остаток — горизонтальная полоса «списано + осталось», вместе это вся закупка. Сроки — полоса от сегодня до конца годности, ближайший срок сверху.',
  html: ({ d, lib: { num } }) => {
    const st = [...d.stock].sort((a, b) => b.leftAmount - a.leftAmount);
    const max = Math.max(...st.map((s) => s.bought));
    const left = st.reduce((s, r) => s + r.leftAmount, 0);
    const today = d.today.date;
    const act = d.batches.filter((b) => b.left > 0).sort((a, b) => a.expires.localeCompare(b.expires));
    const end = act[act.length - 1].expires;
    const span = Math.max(...act.map((b) => months(today, b.expires))) + 1;
    const ticks = []; for (let m = 0; m <= span; m += 3) ticks.push(m);
    const [ty, tm] = today.split('-').map(Number);
    const tickLabel = (m) => { const mm = ((tm - 1 + m) % 12) + 1, yy = ty + Math.floor((tm - 1 + m) / 12); return `${String(mm).padStart(2, '0')}.${String(yy).slice(2)}`; };
    const stockRows = st.map((s) => `<li><span class="sk-name"><b>${s.name}</b><small>партия ${s.active.join(', ')} · закуплено ${num(s.bought)}</small></span>
<span class="sk-bar" role="img" aria-label="${s.name}: списано ${num(s.written)}, осталось ${num(s.leftAmount)} сум"><i class="sk-w" style="width:${(s.written / max) * 100}%"></i><i class="sk-l" style="width:${(s.leftAmount / max) * 100}%"></i></span>
<span class="sk-val"><b>${num(s.leftAmount)}</b><small>${qty(s.leftQty, s.unit)}</small></span></li>`).join('');
    const expRows = act.map((b) => { const m = months(today, b.expires); return `<li><span class="sk-name"><b>${b.prep}</b><small>партия ${b.label} · ${b.series} · ${qty(b.left, b.unit)}</small></span>
<span class="ex-track" role="img" aria-label="${b.prep}, партия ${b.label}: годен до ${dd(b.expires)}, ${m} мес."><i style="width:${(m / span) * 100}%"></i></span>
<span class="sk-val"><b>до ${dd(b.expires)}</b><small>${m} мес.</small></span></li>`; }).join('');
    return `
<div class="g2" style="align-items:start">
${cc({ title: 'Остаток по препаратам', sub: `Себестоимость, сум · всего на складе ${num(left)}`, noState: true, legend: key('var(--sk-w)', 'Списано в приёмах') + key('var(--s1)', 'Осталось'), plot: `<ul class="sk-list">${stockRows}</ul>`, foot: 'Порядок — по остатку в деньгах. Полоса целиком — вся закупка препарата за год, поэтому видно и сколько ушло, и сколько лежит.', phone: 'Имя и сумма в строке, полоса под ними во всю ширину.' })}
${cc({ title: 'Сроки годности партий в работе', sub: `От сегодня, ${dd(today)}, до конца срока`, noState: true, plot: `<ul class="sk-list ex-list">${expRows}<li class="ex-axis-row" aria-hidden="true"><span></span><span class="ex-axis">${ticks.map((m) => `<span style="left:${(m / span) * 100}%">${tickLabel(m)}</span>`).join('')}</span><span></span></li></ul>`, foot: `Ближайший срок сверху. Порог «скоро истекает» в первой версии не задан, поэтому цветом ничего не выделено: только порядок и число месяцев. Последний срок — ${dd(end)}.`, phone: 'Так же: строка, под ней полоса. Ось подписана раз в квартал.' })}
</div>
<div style="margin-top:16px"></div><div class="spec"><div class="spec-scroll"><table><thead><tr><th>Вид</th><th>Когда</th><th>Правило</th></tr></thead><tbody>
<tr><td>Остаток по препаратам</td><td>Экран «Склад», вверху</td><td>Сумма — себестоимость остатка. Количество — подписью под суммой, в единицах препарата</td></tr>
<tr><td>Сроки партий</td><td>Экран «Склад», вкладка партий</td><td>Только партии с остатком. Отсчёт от сегодня, без цвета тревоги, пока владелец не задал порог</td></tr>
<tr><td>Пусто</td><td>Склад ещё не заведён</td><td>«Добавьте первую партию — и здесь появятся остатки» и кнопка «Добавить партию»</td></tr>
</tbody></table></div></div>`;
  },
}];
