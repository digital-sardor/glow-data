"use client";

import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";

// Только зашифрованные черновики. Ключ зависит и от входа, и от вкладки.
// Ни cookie входа, ни ключ расшифровки не записываются в браузерное хранилище.
const table="pending";
const tabKey="glow.tab.v1";
const encoder=new TextEncoder();
const decoder=new TextDecoder();
type Entry={iv:Uint8Array<ArrayBuffer>; ciphertext:ArrayBuffer; expires:number};
let opening:Promise<IDBDatabase>|undefined;

function database(){
  return opening??=new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open("glow-drafts",1);
    request.onupgradeneeded=()=>request.result.createObjectStore(table);
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(new Error("blocked"));
  });
}

async function transaction(run:(store:IDBObjectStore)=>void){
  const db=await database();
  await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction(table,"readwrite");
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(tx.error);
    run(tx.objectStore(table));
  });
}

export async function clearPrivateDrafts(){
  try{sessionStorage.removeItem(tabKey)}catch{}
  try{await transaction(store=>store.clear())}catch{}
}

function makeVault(seed:string){
  let identity: Promise<{key:CryptoKey;prefix:string}>|undefined;
  function keys(){
    return identity??=(async()=>{
      let salt=sessionStorage.getItem(tabKey);
      if(!salt){
        salt=Array.from(crypto.getRandomValues(new Uint8Array(24))).join(".");
        sessionStorage.setItem(tabKey,salt);
      }
      const digest=await crypto.subtle.digest("SHA-512",encoder.encode(seed+":"+salt));
      const key=await crypto.subtle.importKey("raw",digest.slice(0,32),"AES-GCM",false,["encrypt","decrypt"]);
      const prefix=Array.from(new Uint8Array(digest,32,16)).join(".")+":";
      return {key,prefix};
    })();
  }
  async function address(prefix:string,id:string){
    const digest=await crypto.subtle.digest("SHA-256",encoder.encode(prefix+id));
    return Array.from(new Uint8Array(digest)).join(".");
  }
  const pending=new Map<string,Promise<unknown>>();
  function queue<T>(id:string,work:()=>Promise<T>){
    const result=(pending.get(id)??Promise.resolve()).then(work,work);
    pending.set(id,result);
    const done=()=>{if(pending.get(id)===result)pending.delete(id)};
    result.then(done,done);
    return result;
  }
  return {
    warm(){
      void keys().catch(()=>{});
      void transaction(store=>{
        const cursor=store.openCursor();
        cursor.onsuccess=()=>{
          const item=cursor.result;
          if(!item)return;
          if(item.value.expires<=Date.now())item.delete();
          item.continue();
        };
      }).catch(()=>{});
    },
    put(id:string,details:unknown,blob?:Blob){
      return queue(id,async()=>{
        const {key,prefix}=await keys();
        const expires=Date.now()+(blob?2:12)*3600000;
        const iv=crypto.getRandomValues(new Uint8Array(12));
        const bytes=await new Blob([JSON.stringify({details,type:blob?.type}),"\n",...(blob?[blob]:[])]).arrayBuffer();
        const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:encoder.encode(id+":"+expires)},key,bytes);
        const slot=await address(prefix,id);
        await transaction(store=>store.put({iv,ciphertext,expires},slot));
      });
    },
    read<T>(id:string){
      return queue(id,async()=>{
        const {key,prefix}=await keys();
        let request:IDBRequest<Entry|undefined>;
        const slot=await address(prefix,id);
        await transaction(store=>{request=store.get(slot)});
        const entry=request!.result;
        if(!entry || entry.expires<=Date.now())return null;
        const bytes=new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:entry.iv,
          additionalData:encoder.encode(id+":"+entry.expires)},key,entry.ciphertext));
        const offset=bytes.indexOf(10);
        const parsed=JSON.parse(decoder.decode(bytes.subarray(0,offset)));
        return {details:parsed.details as T,blob:parsed.type?new Blob([bytes.subarray(offset+1)],{type:parsed.type}):undefined};
      });
    },
    drop(id:string){
      return queue(id,async()=>{
        const {prefix}=await keys();
        const slot=await address(prefix,id);
        await transaction(store=>store.delete(slot));
      }).catch(()=>{});
    }
  };
}
const CloseSession=createContext("");
export const useCloseSession=()=>useContext(CloseSession);
const Context=createContext<ReturnType<typeof makeVault>|null>(null);
export function DraftVault({seed,children}:{seed:string;children:ReactNode}){
  const vault=useMemo(()=>makeVault(seed),[seed]);
  useEffect(()=>{vault.warm()},[vault]);
  return <CloseSession.Provider value={seed}><Context.Provider value={vault}>{children}</Context.Provider></CloseSession.Provider>;
}
export const useDraftVault=()=>useContext(Context);

export function useLeaveGuard(needed:boolean){
  useEffect(()=>{
    if(!needed)return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=true};
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[needed]);
}
