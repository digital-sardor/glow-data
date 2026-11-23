const fixed: Record<string, string> = {
  "01-01": "Новый год",
  "03-08": "День женщин",
  "03-21": "Навруз",
  "05-09": "День памяти и почестей",
  "09-01": "День Независимости",
  "10-01": "День учителя и наставника",
  "12-08": "День Конституции Узбекистана",
};

// Статья 208 ТК РУз: https://lex.uz/acts/6257291
// Подвижные даты публикуем только после официального объявления.
const announced: Record<string, string> = {
  "2026-03-20": "Рамазан хайит", // https://president.uz/ru/lists/view/9019
  "2026-05-27": "Курбан хайит", // https://president.uz/ru/lists/view/9233
};

export function uzbekHoliday(day: string) {
  return announced[day] ?? fixed[day.slice(5)] ?? null;
}
