/* Даты по главе книги «Деньги и даты»: месяц словом («19 ноября»), год — только если он не текущий;
   в плотных столбцах — «19.11»; окно — «10–17 декабря» или «28 ноября – 5 декабря». Текущий год — по часам Ташкента. */
const monthsGen = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const yearFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent", year: "numeric" });
const thisYear = () => yearFormat.format(new Date());
export const dayMonth = (value: string) => `${Number(value.slice(8, 10))}\u00a0${monthsGen[Number(value.slice(5, 7)) - 1]}`;
export const dateText = (value: string) => dayMonth(value) + (value.slice(0, 4) !== thisYear() ? ` ${value.slice(0, 4)}` : "");
export const dateShort = (value: string) => `${value.slice(8, 10)}.${value.slice(5, 7)}` + (value.slice(0, 4) !== thisYear() ? `.${value.slice(2, 4)}` : "");

export function windowText(from: string | null, to: string | null) {
  if (!from || !to) return "Без срока";
  if (from === to) return dateText(from);
  const year = (value: string) => value.slice(0, 4) !== thisYear() ? ` ${value.slice(0, 4)}` : "";
  if (from.slice(0, 7) === to.slice(0, 7)) return `${Number(from.slice(8, 10))}–${dayMonth(to)}${year(to)}`;
  return `${dayMonth(from)}${from.slice(0, 4) !== to.slice(0, 4) ? year(from) : ""} – ${dayMonth(to)}${year(to)}`;
}
