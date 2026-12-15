import type { TransactionSql } from "postgres";
import { cyr, searchKey } from "./translit";

// Общий алфавит с поиском в браузере. translate заменяет только один знак,
// поэтому раскрываем ё, ч, ш, щ, ю и я отдельно, а пустые замены ставим в конец.
const letters = Object.entries(cyr);
const single = letters.filter(([,value])=>value.length===1);
const expand = letters.filter(([,value])=>value.length>1);
const source = single.map(([letter])=>letter).join("") +
  letters.filter(([,value])=>!value).map(([letter])=>letter).join("") + "'ʻʼ‘’`";
const target = single.map(([,value])=>value).join("");

export function directoryMatch(sql: TransactionSql, query: string) {
  const q=query.trim().toLowerCase();
  if (!q) return sql`true`;
  const digits=q.replace(/[^0-9]/g,"");
  const phone=digits.length<3 ? sql`false` : sql`phone<>'' and strpos(
    case when length(num)=9 and phone !~ '^[[:space:]]*[+]' then '998'||num else num end,
    ${digits})>0`;
  if (/^[0-9]+$/.test(q)) return sql`(strpos(name,${q})>0
    or strpos(array_to_string(tags,','),${q})>0 or (${phone}))`;

  // Сохраняем порядок замен searchKey. strpos воспринимает % и _ буквально.
  const latin=searchKey(q);
  const lower=sql`lower(name collate "ru-x-icu")`;
  let key=sql`translate(${lower},${source},${target})`;
  for (const [from,to] of expand) key=sql`replace(${key},${from},${to})`;
  // После kh|h → x сочетания zh и ch уже невозможны. Замены w и c
  // не пересекаются с ts и ye, их можно выполнить одним проходом.
  key=sql`replace(replace(translate(replace(${key},'kh','x'),'hwc','xvk'),'ts','s'),'ye','e')`;
  const translit=latin ? sql`strpos(trim(regexp_replace(${key},'[[:space:]]+',' ','g')),${latin})>0` : sql`false`;
  return sql`(strpos(${lower},${q})>0 or (${phone}) or ${translit}
    or exists(select from unnest(tags) as tag where strpos(lower(tag collate "ru-x-icu"),${q})>0))`;
}
