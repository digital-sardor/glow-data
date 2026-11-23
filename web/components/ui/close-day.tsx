"use client";

import { useState, type ReactNode } from "react";
import { Icon, type IconName } from ".";
import { SuccessMark } from "./cards";
import "./v9.css";

/* UI kit v9 · «Закрыть день»: пункты по порядку, у каждого своё действие. Отметка «сделано» — касанием по кружку
   или само, когда модуль видит, что дело закрыто. Когда закрыты все — момент успеха «Всё закрыто. Вечер ваш». */

export type CloseDayItem = {
  id: string; icon: IconName; title: ReactNode; sub?: ReactNode;
  /** Кнопка или ссылка действия: «Закрыть приём», «Сверить». */ action?: ReactNode;
  done?: boolean;
  /** Пункт закрывается только действием (незакрытый приём), не кружком. */ locked?: boolean;
};

export function CloseDayList({ items, summary, onToggle }: { items: CloseDayItem[]; summary?: ReactNode; onToggle?: (id: string, done: boolean) => void }) {
  const [done, setDone] = useState(() => new Set(items.filter(item => item.done).map(item => item.id)));
  const count = done.size, total = items.length, all = count === total;
  const toggle = (id: string) => setDone(current => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    onToggle?.(id, next.has(id));
    return next;
  });
  return <div className="cday">
    <div className="cday-progress">
      <p><b>{count} из {total}</b> закрыто</p>
      <span className="cday-track" aria-hidden="true">{items.map(item => <i key={item.id} data-on={done.has(item.id) ? "" : undefined} />)}</span>
    </div>
    {all ? <SuccessMark title="Всё закрыто. Вечер ваш.">{summary}</SuccessMark> : <ol className="cday-list">
      {items.map(item => {
        const on = done.has(item.id);
        return <li key={item.id} className="cday-item" data-done={on ? "" : undefined}>
          <button type="button" className="cday-check" role="checkbox" aria-checked={on} disabled={item.locked && !on}
            aria-label={on ? "Отмечено. Снять отметку" : item.locked ? "Закроется после действия" : "Отметить сделанным"} onClick={() => toggle(item.id)}>
            <Icon name={on ? "check" : item.icon} />
          </button>
          <div className="cday-body"><p className="cday-title">{item.title}</p>{item.sub && <p className="cday-sub">{item.sub}</p>}</div>
          {!on && item.action && <div className="cday-do">{item.action}</div>}
        </li>;
      })}
    </ol>}
    {!all && <p className="cday-left">Осталось {total - count} — отметьте, и день закроется сам.</p>}
  </div>;
}
