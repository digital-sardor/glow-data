import { Disclosure, Section } from "../../components/ui";
import { operations } from "../../lib/runtime-events";
import type { System } from "./model";
import { Capacity } from "./capacity";

const duration=(ms:number|null)=>ms===null?"—":ms>=5000?"от 4 975 мс":ms+" мс";
export function Reliability({system}:{system:System}) {
  const rows=system.runtime ?? [];
  const latency=rows.filter(r=>r.median!==null || r.failed>0).sort((a,b)=>(b.p95??0)-(a.p95??0));
  const failed=rows.reduce((n,r)=>n+r.failed,0);
  const slow=rows.reduce((n,r)=>n+r.slow,0);
  const signal=(op:string)=>rows.find(r=>r.operation===op)?.hits??0;
  const backup=system.observation.backup_at;
  const age=backup ? (Date.now()-Date.parse(backup))/86400000 : null;
  return <>
    <Section title="Скорость и сбои" icon="clock" description="Последние 7 календарных дней по Ташкенту, включая сегодня">
      {system.runtime===undefined ? <p>Для замеров требуется обновление базы.</p> : <>
        <div className="ops-signals">
          {([["Ошибки сервера",system.errors_week??0],["Ошибки браузера",signal("script")],["Потеря связи",signal("offline")],
            ["Сбой запроса",failed],["Дольше 500 мс",slow]] as const).map(([label,n])=>
              <span key={label}>{label}<b data-issue={n>0 || undefined}>{n}</b></span>)}
        </div>
        {latency.length ? <div className="ops-lines">{latency.map(r=>
          <div key={r.operation}>
            <div><strong>{operations[r.operation as keyof typeof operations]}</strong>
              <small>Замеров {r.hits-r.failed} · ошибок {r.failed}</small></div>
            <div><small>Медиана</small><b>{duration(r.median)}</b></div>
            <div><small>95-й перцентиль</small><b data-issue={r.hits-r.failed>=20 && (r.p95??0)>500||undefined}>{r.hits-r.failed<20 ? "Мало данных" : duration(r.p95)}</b></div>
          </div>)}</div> : <p className="small muted">Замеров времени пока нет. Они появятся после работы в кабинете.</p>}
        <Disclosure quiet summary="Что входит в замеры">
          <p className="small muted">Открытие страницы — до подключения интерфейса при прямом входе. Для большого списка измеряется запрос с разбором ответа, для форм — время до подтверждения сервера. 95-й перцентиль показываем от 20 успешных замеров. Это время, за которое успевают 95% операций. Округляем вверх до 25 мс, значения свыше 4 975 мс объединяем. Ошибки не участвуют в расчёте времени. При отсутствии сети или закрытии вкладки часть замеров может не дойти.</p>
        </Disclosure>
      </>}
    </Section>
    <Section title="Запас ресурсов" icon="bars" description="Оценка при росте числа кабинетов">
      <p className="small" data-issue={age===null || age>1 || age<0 || undefined}>{age===null ? "Дата резервной копии не указана." : age<0 ? "Дата копии в будущем. Проверьте отметку." : age>1 ? "Последняя отметка о копии старше суток." : "Копия отмечена за последние сутки."} Дата вводится вручную. Восстановление проверяется отдельно.</p>
      <Disclosure quiet summary="Рассчитать расходы и объём фото">
        <Capacity cabinets={system.cabinets} bytes={system.storage_bytes}/>
      </Disclosure>
    </Section>
  </>;
}
