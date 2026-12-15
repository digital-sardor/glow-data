"use client";

import {useEffect, useState} from "react";
import {Disclosure} from "../../../components/ui";

interface InstallEvent extends Event {
  prompt():Promise<unknown>;
}

export function InstallHelp(){
  const [installed,setInstalled]=useState(false);
  const [prompt,setPrompt]=useState<InstallEvent|null>(null);
  useEffect(()=>{
    const media=matchMedia("(display-mode: standalone)");
    const sync=()=>setInstalled(media.matches || !!(navigator as Navigator & {standalone?:boolean}).standalone);
    const ready=(e:Event)=>{e.preventDefault();setPrompt(e as InstallEvent);};
    const finish=()=>{setInstalled(true);setPrompt(null);};
    sync();
    media.addEventListener("change",sync);
    window.addEventListener("beforeinstallprompt",ready);
    window.addEventListener("appinstalled",finish);
    return ()=>{
      media.removeEventListener("change",sync);
      window.removeEventListener("beforeinstallprompt",ready);
      window.removeEventListener("appinstalled",finish);
    };
  },[]);
  if(installed)return null;
  return <Disclosure summary="Установить Glow Data" icon="plus">
    <div className="stack-sm">
      <p><b>На iPhone</b> откройте кабинет в Safari, нажмите «Поделиться» и выберите «На экран Домой». Включите «Открывать как веб-приложение», если этот пункт доступен.</p>
      <p><b>На Mac</b> в Safari выберите «Файл» → «Добавить в Dock». В Chrome используйте значок установки в адресной строке.</p>
      {prompt && <button type="button" className="btn btn-primary" onClick={()=>{void prompt.prompt().catch(()=>{});setPrompt(null);}}>Установить</button>}
      <p className="small muted">Для работы с клиентами и сохранения изменений нужен интернет.</p>
    </div>
  </Disclosure>;
}
