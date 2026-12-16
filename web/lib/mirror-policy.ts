type Status = {copies:number;age:number|null;nightAge:number|null};
const firstDeadline=Date.parse("2026-12-16T22:00:00Z");
const fresh=(age:number|null)=>age!==null && Number.isInteger(age) && age>=0 && age<36*60;
export function mirrorHealthy({copies,age,nightAge}:Status, now=Date.now()){
  return copies>0 && fresh(age) && (now<firstDeadline || fresh(nightAge));
}
export function requiresNewSnapshot(night:boolean, elapsed:number){
  return elapsed>=(night?1:12)*3600000;
}
