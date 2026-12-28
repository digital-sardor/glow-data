export function median(values){
  if(!values.length)throw new Error("Пустая выборка");
  const ordered=values.slice().sort((a,b)=>a-b),n=ordered.length;
  return (ordered[(n-1)>>1]+ordered[n>>1])/2;
}
export function checkBudget(route,bytes,limits) {
  const key=route||"today";
  if(Object.hasOwn(limits,key) && !(bytes>0&&bytes<limits[key]))throw Error(key+" document bytes: "+bytes);
}
