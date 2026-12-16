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
  { key:"hour", title:"За час", caption:"После препаратов за час по длительности записей. Общие расходы не вычтены." },
  { key:"count", title:"Визиты", caption:"Количество визитов" },
] as const;
type Metric = typeof metrics[number]["key"];
const money=(n:number)=>fullNumber(Math.round(n))+" сум";
const value=(row:ServiceRow,key:Metric)=>key==="hour" ? row.after*60/Number(row.minutes) : key==="unit" ? row.after/row.count : row[key];

export function ServiceRanking({rows}:{rows:ServiceRow[]}) {
  const [key,setKey]=useState<Metric>("revenue");
  const label=metrics.find(m=>m.key===key)!.caption;
  const ranked=rows.filter(row=>key!=="hour" || !!row.minutes).sort((a,b)=>value(b,key)-value(a,key)||b.count-a.count||a.name.localeCompare(b.name,"ru"));
  const values=ranked.map(r=>value(r,key));
  const low=Math.min(0,values.at(-1)??0), high=Math.max(0,values[0]??0);
  const span=high-low||1, zero=-low/span*100;
  return <div className={styles.ranking}>
    <div className={styles.controls} role="group" aria-label="Сортировать услуги">
      {metrics.map(m=><button type="button" className="chip" key={m.key} aria-pressed={m.key===key}
        onClick={()=>setKey(m.key)}>{m.title}</button>)}
    </div>
    {key==="hour" && ranked.length<rows.length && <p className={styles.caption} role="status">
      Не хватает данных о длительности. Скрыто услуг — {rows.length-ranked.length} из {rows.length}.
    </p>}
    <Scenario rows={rows} />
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
        {([["count","Визитов"],["revenue","Выручка"],["avg","Средняя цена"],["cost","Препараты"],["after","Остаток"],["unit","Остаток за визит"],["hour","Остаток за час"]] as const)
          .map(([k,title])=><th key={k} className="num" aria-sort={key===k?"descending":undefined}>{title}</th>)}
      </tr></thead>
      <tbody>{ranked.map(row=><tr key={row.id}><td>{row.name}</td>
        <td className="num">{row.count}</td><td className="num">{money(row.revenue)}</td>
        <td className="num">{row.avg===null?"—":money(row.avg)}</td><td className="num">{money(row.cost)}</td>
        <td className="num" data-negative={row.after<0 || undefined}>{money(row.after)}</td>
        <td className="num">{money(value(row,"unit"))}</td><td className="num">{row.minutes ? money(value(row,"hour")) : "—"}</td></tr>)}</tbody>
    </table>}/>
  </div>;
}


function Scenario({rows}:{rows:ServiceRow[]}) {
  const [id,setId]=useState("");
  const [change,setChange]=useState(0);
  const row=rows.find(r=>r.id===id)??rows[0];
  if(!row)return null;
  const delta=Math.round(row.revenue*change/100);
  const result=row.after+delta;
  return <details className={styles.scenario}>
    <summary>Остаток за час и изменение цены</summary>
    <div>
      <label>Услуга
        <select className="input" value={row.id} onChange={e=>{setId(e.target.value);setChange(0)}}>
          {rows.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <label>Цена {change>0?"+":""}{change} %
        <input type="range" min={-30} max={30} step={5} value={change} aria-label="Изменение цены в процентах"
          aria-valuetext={change+" %"} onChange={e=>setChange(Number(e.target.value))}/>
      </label>
      <dl aria-live="polite">
        <div><dt>За визит</dt><dd>{money(result/row.count)}</dd></div>
        <div><dt>За час</dt><dd>{row.minutes?money(result*60/row.minutes):"—"}</dd></div>
        <div><dt>За период</dt><dd data-negative={result<0||undefined}>{money(result)}</dd></div>
        <div><dt>Изменение</dt><dd>{delta>0?"+":""}{money(delta)}</dd></div>
      </dl>
      <p className={styles.caption}>Модель для {row.count} визитов при прежних объёме и расходе препаратов. Прайс не меняется. {row.minutes?"Час рассчитан по длительности записей.":"Для расчёта за час нужна длительность всех записей."}</p>
      {change!==0 && <button type="button" className="btn btn-quiet" onClick={()=>setChange(0)}>Вернуть исходную цену</button>}
    </div>
  </details>;
}
