import type { Cabinet, Journal } from "./model";

export function journalRows(all:Journal[], cabs:Cabinet[], params:Record<string,string|undefined>){
  const kind = ["all","access"].includes(params.kind||"") ? params.kind : "changes";
  const shown = new Set(cabs.map(c => c.cabinet_id));
  const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent", year: "numeric", month: "2-digit", day: "2-digit" });
  return all.filter(event => !event.cabinet_id || shown.has(event.cabinet_id)).filter(event => {
    const [section, verb] = event.action.split(".");
    const local = params.from || params.to ? dayFormat.format(new Date(event.occurred_at)) : "";
    return (kind === "all" || (kind === "access") === event.action.startsWith("owner."))
      && (!params.section || params.section === section) && (!params.verb || params.verb === verb)
      && (!params.from || local >= params.from) && (!params.to || local <= params.to);
  });
}
