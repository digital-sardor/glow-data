// Издание 7: вторая живая таблица — клиенты — и контракт DataTable.
import { I } from './kit.mjs';

export const clientsTable = ({ d }) => {
  const debt = d.clients.filter((c) => c.balance < 0).length, adv = d.clients.filter((c) => c.balance > 0).length;
  const src = [...new Set(d.clients.map((c) => c.source))];
  return `
<div class="sub"><h3>Клиенты: закреплённая колонка, несколько фильтров, действия строки</h3></div>
<div class="tbl2 rv" data-ctable>
  <div class="t2-tools">
    <div class="input t2-search">${I('search')}<input type="search" data-c-q placeholder="Имя или 4 цифры телефона" aria-label="Поиск клиента"></div>
    <div class="t2-fgroup" role="group" aria-label="Расчёты">
      <button type="button" class="chip" data-c-bal="debt" aria-pressed="false">${I('debt')}Долг <span class="count">${debt}</span></button>
      <button type="button" class="chip" data-c-bal="adv" aria-pressed="false">${I('advance')}Аванс <span class="count">${adv}</span></button>
    </div>
    <div class="t2-fgroup t2-src" role="group" aria-label="Откуда пришли">${src.map((s) => `<button type="button" class="chip" data-c-src="${s}" aria-pressed="false">${s}</button>`).join('')}</div>
  </div>
  <div class="t2-active" data-c-active hidden></div>
  <div class="t2-bulk" data-c-bulk hidden><b data-c-n></b><span class="grow"></span><button type="button" class="btn btn-sm" data-c-copy>${I('copy')}Скопировать телефоны</button><button type="button" class="btn btn-sm btn-ghost" data-c-clear>Снять выбор</button></div>
  <div class="t2-scroll" tabindex="0" role="region" aria-label="Клиенты. Прокручивается вбок, имя закреплено"><table class="ctbl"><thead><tr>
    <th class="t2-sel"><label class="check"><input type="checkbox" data-c-all aria-label="Выбрать всех на экране"><span class="box">${I('check')}</span></label></th>
    <th class="t2-name"><button type="button" data-c-sort="name">Клиент${I('sort')}</button></th>
    <th><button type="button" data-c-sort="visits">Визитов${I('sort')}</button></th>
    <th><button type="button" data-c-sort="lastVisit" aria-sort="descending">Последний${I('sort-down')}</button></th>
    <th class="t2-num"><button type="button" data-c-sort="revenue">Выручка${I('sort')}</button></th>
    <th class="t2-num"><button type="button" data-c-sort="balance">Расчёты${I('sort')}</button></th>
    <th class="t2-next">Следующий шаг <span class="t2-edit-hint">${I('edit', 'i-16')}правка в строке</span></th>
    <th class="t2-act"><span class="sr">Действия</span></th>
  </tr></thead><tbody></tbody></table></div>
  <div class="t2-empty" hidden><div class="state"><div class="state-ico">${I('search', 'i-24')}</div><h5>Никого не нашли</h5><p>Измените запрос или сбросьте фильтры.</p><button type="button" class="btn btn-sm" data-c-reset>Сбросить все</button></div></div>
  <div class="t2-foot"><span data-c-range></span><button type="button" class="btn btn-sm" data-c-more>${I('chevron-down')}Показать ещё</button></div>
</div>
<div class="g2" style="align-items:start;margin-top:16px">
  <div class="spec"><div class="spec-scroll"><table><thead><tr><th>Возможность</th><th>Правило</th></tr></thead><tbody>
  <tr><td>Закреплённая колонка</td><td>Флажок и имя стоят на месте при прокрутке вбок; справа от них появляется мягкая тень</td></tr>
  <tr><td>Фильтры</td><td>Группы чипов: внутри группы — «или», между группами — «и». Активные — строкой с крестиками и «Сбросить все»</td></tr>
  <tr><td>Поиск</td><td>Имя или любые 4 цифры телефона: «0101» найдёт +998 90 555-01-01. Совпадение выделено</td></tr>
  <tr><td>Действия строки</td><td>Кнопка «⋯» в конце: на ноутбуке видна при наведении и фокусе, на телефоне — всегда</td></tr>
  <tr><td>Правка в строке</td><td>Только текст договорённости и заметки. Двойное нажатие или Enter, Enter сохраняет, Esc отменяет. Деньги и склад в строке не правятся</td></tr>
  <tr><td>Массовые действия</td><td>Только безопасные: скопировать телефоны. У операций массовых действий нет</td></tr>
  <tr><td>Показать ещё</td><td>По 8 строк в образце, в приложении — по 20 на телефоне. Счётчик «8 из 35» всегда виден</td></tr>
  <tr><td>Состояние в адресе</td><td><code>?q=&amp;bal=debt&amp;src=Instagram&amp;sort=-balance</code></td></tr>
  </tbody></table></div></div>
  <div class="code-block t2-api" role="region" aria-label="Контракт DataTable" tabindex="0"><pre>type Column&lt;Row&gt; = {
  id: string; header: string;
  align?: 'start' | 'end';          // деньги и количества — 'end'
  format?: 'money' | 'mln' | 'date' | 'count' | 'text';
  sortable?: boolean; defaultDir?: 'asc' | 'desc';
  sticky?: boolean;                 // первая колонка
  priority?: 1 | 2 | 3;             // 3 прячется первой
  editable?: boolean;               // никогда для денег и склада
  card?: 'title' | 'sub' | 'end' | 'end-sub' | 'hidden';
  total?: (rows: Row[]) =&gt; ReactNode;
};

&lt;DataTable
  columns rows getRowId
  state="data | loading | empty | empty-filtered | error"
  sort search filters density="normal | roomy | dense"
  selectable bulkActions selectionSummary
  expandable renderExpanded rowActions
  groupBy groupHeader
  pagination={{ pageSize: 25 }} mobile="cards" mobileMore={20}
  urlState
/&gt;</pre></div>
</div>`;
};
