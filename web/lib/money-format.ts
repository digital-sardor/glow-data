/* Суммы в плитках (слово владельца 23.11, после D-037): если сумма целиком помещается — пишем полностью,
   «15 750 000 сум»; короткая форма — только где места нет (узкая плитка на телефоне, строки списков, подписи графиков).
   Выбор «помещается или нет» делает CSS по ширине плитки (FitMoney в components/ui), здесь — только тексты.

   Короткие суммы — одно правило на всё приложение (D-037).
   В «млн» (и «тыс») две цифры после запятой не бывает:
   - сумма ровная до сотен тысяч — одна цифра: 33 700 000 → «33,7 млн», 2 400 000 → «2,4 млн», 34 000 000 → «34 млн»;
   - иначе три цифры: 36 450 000 → «36,450 млн», 2 350 000 → «2,350 млн».
   Для «тыс» так же: 950 000 → «950 тыс», 950 500 → «950,5 тыс», 1 234 → «1,234 тыс».
   Оси графиков сюда не относятся: деления могут быть короче. Файл без серверного кода — его берут и клиентские компоненты. */

export type MoneyUnit = "млн" | "тыс" | "сум";

const DIV: Record<MoneyUnit, number> = { "млн": 1_000_000, "тыс": 1_000, "сум": 1 };

/** Единица, в которой сумма читается короче всего. */
export const unitFor = (value: number): MoneyUnit => {
  const abs = Math.abs(value);
  return abs >= 1_000_000 ? "млн" : abs >= 1_000 ? "тыс" : "сум";
};

/** Число без знака в заданной единице: 0, 1 или 3 цифры после запятой. */
function digitsIn(abs: number, unit: MoneyUnit) {
  const div = DIV[unit];
  const rounded = Math.round(abs);
  if (div === 1) return rounded.toLocaleString("ru-RU");
  const digits = rounded % div === 0 ? 0 : rounded % (div / 10) === 0 ? 1 : 3;
  return (rounded / div).toLocaleString("ru-RU", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Число в единице со знаком «−» для отрицательных: inUnit(36_450_000, "млн") → «36,450». */
export function inUnit(value: number, unit: MoneyUnit = unitFor(value)) {
  return (value < 0 ? "−" : "") + digitsIn(Math.abs(value), unit);
}

/** Для плиток: число и единица отдельно — { number: «33,7», unit: «млн» }. */
export function shortMoney(value: number, unit: MoneyUnit = unitFor(value)) {
  return { number: inUnit(value, unit), unit };
}

/** Короткая сумма одной строкой: «33,7 млн», «950 тыс», «500 сум». withSum — «33,7 млн сум». */
export function compactMoney(value: number, options: { withSum?: boolean; unit?: MoneyUnit } = {}) {
  const unit = options.unit ?? unitFor(value);
  const text = `${inUnit(value, unit)} ${unit}`;
  return options.withSum && unit !== "сум" ? `${text} сум` : text;
}

/** Общая единица для ряда соседних плиток: по наибольшей сумме. */
export function commonUnit(values: number[]): MoneyUnit {
  return unitFor(Math.max(0, ...values.map(Math.abs)));
}

/** Полная сумма без единицы: 15 750 000 → «15 750 000», со знаком «−». */
export const fullNumber = (value: number) => (value < 0 ? "−" : "") + Math.round(Math.abs(value)).toLocaleString("ru-RU");

/** Округлённо до одной цифры: 36 450 000 → «36,5», 24 870 000 → «24,9», 34 000 000 → «34».
    Только там, где точная сумма стоит рядом мелко (узкая плитка «Финансов», слово владельца 23.11). */
export function roundedMoney(value: number, unit: MoneyUnit = unitFor(value)) {
  const number = (value < 0 ? "−" : "") + (Math.abs(value) / DIV[unit]).toLocaleString("ru-RU", { maximumFractionDigits: unit === "сум" ? 0 : 1 });
  return { number, unit };
}

/** Оценки выручки показываем с точностью до 0,1 млн или до тысячи сумов. */
export function estimatedMoney(value: number) {
  if (Math.abs(value) >= 1_000_000) return roundedMoney(value, "млн").number + " млн сум";
  if (Math.abs(value) >= 1_000) return fullNumber(Math.sign(value) * Math.round(Math.abs(value) / 1_000)) + " тыс сум";
  return fullNumber(value) + " сум";
}
