import type { ReactNode } from "react";

/* Операции по дням (D-036, просьба владельца «чтобы логика была понятная в дистанции»).
   Один день — одна группа: заголовок с датой и числом операций, под ним строки с ровным шагом.
   Между строками дня — тонкая линия, между днями — воздух вдвое больше и заголовок. Порядок строк не меняется. */
export function DayGroups<T extends { day: string }>({ items, dayLabel, row, countLabel }: {
  items: T[]; dayLabel: (day: string) => ReactNode; row: (item: T) => ReactNode; countLabel?: (count: number) => string;
}) {
  const groups: { day: string; items: T[] }[] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last.day === item.day) last.items.push(item); else groups.push({ day: item.day, items: [item] });
  }
  return <div className="day-groups">
    {groups.map(group => <section className="day-group" key={group.day}>
      <h4 className="day-head"><span>{dayLabel(group.day)}</span>
        <small>{[weekdayText(group.day), countLabel && group.items.length > 1 ? countLabel(group.items.length) : ""].filter(Boolean).join(" · ")}</small></h4>
      <ul className="list day-list">{group.items.map(row)}</ul>
    </section>)}
  </div>;
}

export const operationsText = (count: number) => `${count} ${count % 10 === 1 && count % 100 !== 11 ? "операция"
  : [2, 3, 4].includes(count % 10) && ![12, 13, 14].includes(count % 100) ? "операции" : "операций"}`;

const weekdays = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
/** День недели по дате «ГГГГ-ММ-ДД» (без часового пояса: дата уже местная). */
export const weekdayText = (day: string) => {
  const [y, m, d] = day.slice(0, 10).split("-").map(Number);
  return y && m && d ? weekdays[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] : "";
};
