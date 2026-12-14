import { createHash } from "node:crypto";
import { directoryKey, directoryResult, optionsFor, PAGE_SIZE, type State } from "../components/clients/directory";
import { packClients } from "./client-list";
import { statusOrder, type ClientSummary, type ClientStatus } from "./clients";

type PageOptions = {
  selecting?: boolean; offset?: number; lane?: ClientStatus; previous?: string; open?: string;
};

export function directoryPage(clients: ClientSummary[], state: State, {
  selecting = false, offset = 0, lane, previous, open,
}: PageOptions = {}) {
  const { rows, ...summary } = directoryResult(clients,state);
  const key = directoryKey(state);
  // При изменении выдачи нельзя склеивать разные версии. Возвращаем новую первую страницу.
  const digest = createHash("sha256").update(key);
  for (const row of rows) digest.update(JSON.stringify(row));
  const revision = digest.digest("hex");
  const append = offset > 0 && previous === revision;
  const start = append ? offset : 0;
  const slice = state.view !== "board" ? rows.slice(start,start + PAGE_SIZE)
    : append && lane ? rows.filter(row => row.status === lane).slice(start,start + PAGE_SIZE)
    : statusOrder.flatMap(status => rows.filter(row => row.status === status).slice(0,PAGE_SIZE));
  const preview = open && !slice.some(row => row.id === open) ? rows.find(row => row.id === open) : null;
  return {
    preview: packClients(preview ? [preview] : []),
    key, revision, append, selecting, ...summary, options: optionsFor(clients),
    rows: packClients(slice),
    contacts: selecting && !append ? rows.map(({id,name,phone}) => ({id,name,phone})) : [],
  };
}

export type DirectoryPage = ReturnType<typeof directoryPage>;
