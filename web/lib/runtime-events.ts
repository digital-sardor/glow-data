export const operations = {
  navigation: "Открытие страницы", list: "Список клиентов", search: "Поиск клиентов",
  more: "Загрузка следующей страницы", filter: "Предпросмотр фильтра",
  save: "Сохранение формы", script: "Ошибка браузера", offline: "Потеря связи",
} as const;
type Operation = keyof typeof operations;
const batch: {op:Operation; ms:number}[]=[];
let timer: number | undefined;
let lastFailure=0;

export function flushRuntime() {
  clearTimeout(timer);
  timer=undefined;
  if (!batch.length || navigator.onLine===false) return;
  const body=JSON.stringify(batch.splice(0,20));
  void fetch("/api/runtime",{method:"POST",headers:{"Content-Type":"application/json"},
    body,keepalive:true,referrerPolicy:"no-referrer",credentials:"same-origin"}).catch(()=>{});
}

// В телеметрию не передаём маршрут, сообщение ошибки или поля формы.
export function sample(op:Operation, start?:number, failed=false) {
  if (typeof window==="undefined" || !location.pathname.startsWith("/cabinet")) return;
  if (op==="script") {
    if (Date.now()-lastFailure<10000) return;
    lastFailure=Date.now();
  }
  if (batch.length===20) flushRuntime();
  if (batch.length===20) return;
  const ms=failed ? -1 : start===undefined ? 0 : Math.max(25,Math.min(5000,25*Math.ceil((performance.now()-start)/25)));
  batch.push({op,ms});
  timer ??= window.setTimeout(flushRuntime,15000);
}
