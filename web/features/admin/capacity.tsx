"use client";

import { useState } from "react";

const number=(n:number) => n.toLocaleString("ru-RU",{maximumFractionDigits:1});
const cost=(n:number) => number(Math.round(n))+" сум";

export function Capacity({ cabinets, bytes }: { cabinets:number; bytes:number }) {
  const [fixed,setFixed]=useState("");
  const [variable,setVariable]=useState("");
  const [target,setTarget]=useState("100");
  const [uploads,setUploads]=useState("100");
  const [sizeMB,setSizeMB]=useState("0,5");
  const [downloads,setDownloads]=useState("1000");
  const count=Number(target);
  const valid=Number.isInteger(count) && count>=1 && count<=100000;
  const entered=[fixed,variable].every(value=>/^\d{1,10}$/.test(value));
  const total=Number(fixed)+Number(variable)*count;
  const mb=Number(sizeMB.replace(",","."));
  const scenario=valid && /^\d{1,6}$/.test(uploads) && /^\d{1,7}$/.test(downloads)
    && /^\d{1,3}([.,]\d{1,3})?$/.test(sizeMB) && mb>0;
  const gb=12*count*Number(uploads)*mb/1000;
  const traffic=count*Number(downloads)*mb/1000;
  const price=45+Math.max(0,gb-100)*0.0213+Math.max(0,traffic-250)*0.09;
  return <div className="capacity">
    <div className="chips" role="group" aria-label="Количество кабинетов">
      {[50,100,500,1000].map(n=><button type="button" key={n} className="chip" aria-pressed={count===n}
        onClick={()=>setTarget(String(n))}>{number(n)}</button>)}
    </div>
    <div className="capacity-fields">
      <label>Кабинетов<input type="number" className="input" inputMode="numeric" min={1} max={100000} value={target}
        onChange={e=>setTarget(e.target.value)} /></label>
      <label>Постоянно в месяц, сум<input className="input" inputMode="numeric" placeholder="Общие расходы" maxLength={10}
        value={fixed} onChange={e=>setFixed(e.target.value.replace(/\s/g,""))} /></label>
      <label>На кабинет в месяц, сум<input className="input" inputMode="numeric" placeholder="Переменные расходы" maxLength={10}
        value={variable} onChange={e=>setVariable(e.target.value.replace(/\s/g,""))} /></label>
    </div>
    <dl className="capacity-output" aria-live="polite">
      <div><dt>Объём фото</dt><dd>{valid && cabinets && bytes ? number(bytes/cabinets*count/1e6)+" МБ" : "—"}</dd></div>
      <div><dt>Расходы за месяц</dt><dd>{valid && entered ? cost(total) : "—"}</dd></div>
      <div><dt>В среднем на кабинет</dt><dd>{valid && entered ? cost(total/count) : "—"}</dd></div>
    </dl>
    <p className="small muted">{!valid ? "Укажите от 1 до 100 000 кабинетов." : !entered
      ? "Для расчёта введите обе суммы целыми числами. Если расходов нет, укажите 0."
      : "Общие расходы плюс переменные расходы на каждый кабинет. Введённые суммы не сохраняются."}</p>
    <p className="small muted">Объём фото рассчитан по текущему среднему среди {number(cabinets)} кабинетов. Миниатюры, копии и трафик учитывайте отдельно. Для разных тарифов меняйте суммы вручную.</p>
    <details className="disclosure">
      <summary>Оценить расходы на облако</summary>
      <div className="stack-sm">
        <p className="small muted">На один кабинет в месяц. Расчёт в долларах отдельно от сумм выше.</p>
        <div className="capacity-fields">
          <label>Новых фото<input className="input" inputMode="numeric" value={uploads} onChange={e=>setUploads(e.target.value)} /></label>
          <label>Средний размер, МБ<input className="input" inputMode="decimal" value={sizeMB} onChange={e=>setSizeMB(e.target.value)} /></label>
          <label>Открытий фото<input className="input" inputMode="numeric" value={downloads} onChange={e=>setDownloads(e.target.value)} /></label>
        </div>
        {scenario ? <dl className="capacity-output" aria-live="polite">
          <div><dt>Фото за год</dt><dd>{number(gb)} ГБ</dd></div>
          <div><dt>Трафик за месяц</dt><dd>{number(traffic)} ГБ</dd></div>
          <div><dt>В месяц через год</dt><dd>{price.toLocaleString("ru-RU",{style:"currency",currency:"USD"})}</dd></div>
        </dl> : <p role="status">Проверьте количество, размер снимка и число открытий.</p>}
        <p className="small muted">Ориентир на 15 декабря 2026. Базовые планы $45, свыше 100 ГБ хранения — $0,0213 за ГБ, свыше 250 ГБ исходящего трафика — $0,09 за ГБ. Без миниатюр, копий, налогов и дополнительной вычислительной мощности.</p>
        <div className="chips"><a href="https://supabase.com/pricing" className="btn" target="_blank" rel="noreferrer">Тарифы Supabase</a>
          <a href="https://vercel.com/pricing" className="btn" target="_blank" rel="noreferrer">Тарифы Vercel</a></div>
      </div>
    </details>
  </div>;
}
