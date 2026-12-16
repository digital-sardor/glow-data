"use client";

import {useEffect, useState} from "react";
import {Disclosure} from "../../../components/ui";

interface InstallEvent extends Event {
  prompt():Promise<unknown>;
}

export function InstallHelp(){
  const [applePhone,setApplePhone]=useState(false);
  const [installed,setInstalled]=useState(false);
  const [prompt,setPrompt]=useState<InstallEvent|null>(null);
  useEffect(()=>{
    setApplePhone(/iPhone|iPod|iPad/.test(navigator.userAgent) ||
      (navigator.platform==="MacIntel" && navigator.maxTouchPoints>1));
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
      <p><b>На iPhone</b> добавьте иконку через Safari.</p>
      <ol className="install-guide">
        <li>Откройте Glow Data в Safari и нажмите «Поделиться». Если кнопка скрыта, откройте меню «…».</li>
        <li>Выберите «На экран Домой». Если пункта нет, проверьте «Изменить действия» внизу списка.</li>
        <li>Оставьте название Glow Data, включите «Открывать как веб-приложение», если есть такой переключатель, и нажмите «Добавить».</li>
      </ol>
      <p>Откройте иконку на экране «Домой». При необходимости войдите с той же почтой.</p>
      {!applePhone && <p className="install-desktop"><b>На Mac</b> в Safari выберите «Файл» → «Добавить в Dock». В Chrome используйте значок установки в адресной строке.</p>}
      {!applePhone && prompt && <button type="button" className="btn btn-primary" onClick={()=>{void prompt.prompt().catch(()=>{});setPrompt(null);}}>Установить</button>}
      <p className="small muted">Для работы с клиентами и сохранения изменений нужен интернет.</p>
    </div>
  </Disclosure>;
}
