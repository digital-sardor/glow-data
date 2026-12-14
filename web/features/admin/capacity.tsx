"use client";

import { useState } from "react";

const number=(n:number) => n.toLocaleString("ru-RU",{maximumFractionDigits:1});
const cost=(n:number) => number(Math.round(n))+" сум";

export function Capacity({ cabinets, bytes }: { cabinets:number; bytes:number }) {
  const [fixed,setFixed]=useState("");
  const [variable,setVariable]=useState("");
  const [target,setTarget]=useState("100");
  const count=Number(target);
  const valid=Number.isInteger(count) && count>=1 && count<=100000;
  const entered=[fixed,variable].every(value=>/^\d{1,10}$/.test(value));
  const total=Number(fixed)+Number(variable)*count;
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
  </div>;
}
