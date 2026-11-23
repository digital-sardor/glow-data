"use client";

import { useEffect, useState } from "react";
import { Field, Input, Select } from "../../components/ui";
import { findBatchUses } from "./visit-search";

type Option = {id:string; label:string};
export function VisitPicker({ batches }: { batches:Option[] }) {
  const [batch,setBatch] = useState("");
  const [search,setSearch] = useState("");
  const [matches,setMatches] = useState<Option[]>([]);
  const [pending,setPending] = useState(false);
  const [error,setError] = useState(false);

  useEffect(() => {
    if (!batch) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const rows = await findBatchUses(batch,search);
        if (active) setMatches(rows);
      } catch { if (active) setError(true); }
      finally { if (active) setPending(false); }
    }, search ? 180 : 0);
    return () => { active=false; clearTimeout(timer); };
  },[batch,search]);

  function loading() { setMatches([]); setPending(true); setError(false); }
  return <>
    <Field label="Партия препарата"><Select value={batch} required onChange={e => { loading();setBatch(e.target.value);setSearch(""); }}>
      <option value="" disabled>Выберите</option>{batches.map(b=><option key={b.id} value={b.id}>{b.label}</option>)}
    </Select></Field>
    {batch && <>
      <Input label="Найти приём по имени или дате" value={search} maxLength={160}
        onChange={e=>{ loading();setSearch(e.target.value); }}/>
      <Field label="Партия и приём" hint={error ? "Не удалось загрузить приёмы. Повторите поиск." :
        matches.length>50 ? "Показаны последние 50 результатов. Уточните имя или дату." : undefined}>
        <Select key={batch + "/" + search} name="movement" required defaultValue="">
          <option value="" disabled>{pending ? "Загрузка…" : matches.length ? "Выберите приём" : "Приёмов не найдено"}</option>
          {matches.slice(0,50).map(m=><option key={m.id} value={m.id}>{m.label}</option>)}
        </Select></Field>
    </>}
  </>;
}
