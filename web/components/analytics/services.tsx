"use client";

import {useState} from "react";
import type {ServiceRow} from "../../lib/analytics";
import {fullNumber} from "../../lib/money-format";
import {ChartSwitch} from "./chart-switch";
import styles from "./decisions.module.css";

const metrics = [
  { key:"revenue", title:"Выручка", caption:"Начислено за визиты" },
  { key:"after", title:"Остаток", caption:"После препаратов за период" },
  { key:"unit", title:"За визит", caption:"После препаратов в среднем за визит" },
  { key:"count", title:"Визиты", caption:"Количество визитов" },
] as const;
type Metric = typeof metrics[number]["key"];
const money=(n:number)=>fullNumber(Math.round(n))+" сум";
const value=(row:ServiceRow,key:Metric)=>key==="unit" ? row.after/row.count : row[key];

export function ServiceRanking({rows}:{rows:ServiceRow[]}) {
  const [key,setKey]=useState<Metric>("revenue");
  const label=metrics.find(m=>m.key===key)!.caption;
  const ranked=[...rows].sort((a,b)=>value(b,key)-value(a,key)||b.count-a.count||a.name.localeCompare(b.name,"ru"));
  const values=ranked.map(r=>value(r,key));
  const low=Math.min(0,values.at(-1)??0), high=Math.max(0,values[0]??0);
  const span=high-low||1, zero=-low/span*100;
  return <div className={styles.ranking}>
    <div className={styles.controls} role="group" aria-label="Сортировать услуги">
      {metrics.map(m=><button type="button" className="chip" key={m.key} aria-pressed={m.key===key}
        onClick={()=>setKey(m.key)}>{m.title}</button>)}
    </div>
    <ChartSwitch immediate label="услуги" chart={<div>
      <p className={styles.caption} aria-live="polite">{label}</p>
      <ol className={styles.ranks}>
        {ranked.map(row=>{
          const v=value(row,key);
          return <li key={row.id} data-testid="service-rank">
            <div className={styles.rankHead}><b>{row.name}</b>
              <strong data-negative={v<0 || undefined}>{key==="count"?fullNumber(v):money(v)}</strong>
            </div>
            <div className={styles.track} aria-hidden="true">
              <i data-negative={v<0 || undefined} style={{left:Math.max(0,zero+Math.min(0,v)/span*100)+"%",width:Math.abs(v)/span*100+"%"}} />
              {low<0 && <span style={{left:zero+"%"}} />}
            </div>
            <div className={styles.note}>
              {key!=="count" && <span>Визитов {row.count}</span>}
              {key!=="revenue" && <span>Выручка {money(row.revenue)}</span>}
              <span>Препараты {money(row.cost)}</span>
              {key!=="after" && <span>Остаток {money(row.after)}</span>}
              {row.revenue>0 && row.cost!==0 && <span>Доля остатка {fullNumber(100*row.after/row.revenue)} %</span>}
            </div>
          </li>;
        })}
      </ol>
    </div>} table={<table className="tbl">
      <caption className={styles.caption}>{label} · по убыванию</caption>
      <thead><tr><th>Услуга</th>
        {([["count","Визитов"],["revenue","Выручка"],["avg","Средняя цена"],["cost","Препараты"],["after","Остаток"],["unit","Остаток за визит"]] as const)
          .map(([k,title])=><th key={k} className="num" aria-sort={key===k?"descending":undefined}>{title}</th>)}
      </tr></thead>
      <tbody>{ranked.map(row=><tr key={row.id}><td>{row.name}</td>
        <td className="num">{row.count}</td><td className="num">{money(row.revenue)}</td>
        <td className="num">{row.avg===null?"—":money(row.avg)}</td><td className="num">{money(row.cost)}</td>
        <td className="num" data-negative={row.after<0 || undefined}>{money(row.after)}</td>
        <td className="num">{money(value(row,"unit"))}</td></tr>)}</tbody>
    </table>}/>
  </div>;
}
