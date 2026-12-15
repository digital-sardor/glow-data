"use client";

import Link from "next/link";
import {useState} from "react";
import {quickLink} from "../../features/schedule/slot-link";
import type {WeekAvailability} from "../../lib/analytics-operations";
import {dayMonth} from "../../lib/dates";
import styles from "./decisions.module.css";

const duration=(minutes:number)=>[Math.floor(minutes/60)?Math.floor(minutes/60)+" ч":"",minutes%60?minutes%60+" мин":""].filter(Boolean).join(" ")||"0 мин";
export function Availability({week}:{week:WeekAvailability}){
  const [minutes,setMinutes]=useState(60);
  const choice=week.choices.find(c=>c.minutes===minutes)!;
  const load=week.total?Math.round((week.total-week.available)/week.total*100):null;
  return <section className={styles.next} aria-label="Ближайшие окна">
    <div className={styles.rankHead}><h3>Ближайшие 7 дней</h3>
      <span className={styles.caption}>{dayMonth(week.today)} – {dayMonth(week.end)}</span></div>
    {load===null ? <Link href="/cabinet/settings#schedule-work" prefetch={false}>Нет рабочих часов. Проверить график</Link> : <>
      <div className={styles.track} aria-hidden="true"><i style={{width:load+"%"}} /></div>
      <p className={styles.caption}>Занято {load} % · свободно {duration(week.available)} из {duration(week.total)} по графику</p>
      <div className={styles.controls} role="group" aria-label="Длительность записи">
        {week.choices.map(c=><button type="button" key={c.minutes} className="chip"
          aria-pressed={minutes===c.minutes} onClick={()=>setMinutes(c.minutes)}>{c.minutes} мин</button>)}
      </div>
      <div aria-live="polite">
        {choice.slots.length ? <>
          <p className={styles.caption}>Свободных промежутков на {minutes} мин и дольше — {choice.count}. Выберите начало записи.</p>
          <div className={styles.slots}>{choice.slots.map(slot=>
            <Link key={slot.date+slot.start} href={quickLink(slot.date,slot.start,minutes)} prefetch={false}>
              <span>{dayMonth(slot.date)}</span><b>{slot.start}–{slot.end}</b>
            </Link>)}</div>
        </> : <p className={styles.caption}>Нет свободного промежутка на {minutes} мин. <Link href="/cabinet?view=week" prefetch={false}>Открыть неделю</Link></p>}
      </div>
    </>}
  </section>;
}
