// Limit simultaneous protected image loads, without keeping any URLs or bytes in a global cache.
const waiting=new Set<()=>void>();
const parallel=3;
let active=0;
function drain(){
  while(active<parallel && waiting.size){
    const next=waiting.values().next().value!;
    waiting.delete(next);
    next();
  }
}

export function queueThumbnail(start:()=>void){
  let state:"waiting"|"active"|"done"="waiting";
  function begin(){
    state="active";
    active++;
    try{start()}catch(error){release();throw error}
  }
  function release(){
    if(state==="done")return;
    if(state==="active")active--;
    else waiting.delete(begin);
    state="done";
    drain();
  }
  waiting.add(begin);
  drain();
  return release;
}
