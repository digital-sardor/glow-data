import { useEffect, useMemo, useState } from "react";
import { directoryRetryDelay, directoryRetries } from "../../lib/directory-retry.mjs";
import { sample } from "../../lib/runtime-events";
import type { ClientStatus } from "../../lib/clients";
import type { DirectoryPage } from "../../lib/directory-page";
import { unpackClients } from "../../lib/client-list";
import { countMatches, directoryKey, directoryResult, optionsFor, type State } from "./directory";

type Cursor = { key: string; revision: string; offset: number; lane?: ClientStatus };
async function request<T>(input: {key:string; preview?:boolean; offset?:number; selecting?:boolean}, signal: AbortSignal): Promise<T> {
  const op = input.preview ? "filter" : input.offset ? "more" : new URLSearchParams(input.key).has("q") ? "search" : "list";
  const start = performance.now();
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener("abort",cancel,{once:true});
  const timer = window.setTimeout(cancel,12000);
  try {
    const res = await fetch("/api/clients/page", {
      method:"POST", headers:{"Content-Type":"application/json"},body:JSON.stringify(input),
      signal:controller.signal,cache:"no-store",
    });
    if (!res.ok) throw new Error("Client list unavailable");
    const data = await res.json();
    if (!signal.aborted) sample(op,start);
    return data;
  } catch (error) {
    if (!signal.aborted) sample(op,start,true);
    throw error;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort",cancel);
  }
}

export function useDirectory(first: DirectoryPage | null, localRows: Parameters<typeof unpackClients>[0],
  state: State, selecting: boolean, preview: State | null, resetSelection: () => void) {
  const local = useMemo(() => unpackClients(localRows), [localRows]);
  const key = directoryKey(state);
  const [page,setPage] = useState(first);
  const [cursor,setCursor] = useState<Cursor | null>(null);
  const [failed,setFailed] = useState(false);
  const [attempt,retry] = useState(0);
  const [changed,setChanged] = useState(false);
  const [source,setSource] = useState(first);
  if (first !== source) {
    setSource(first);
    setPage(first);
    setCursor(null);
    setFailed(false);
  }
  const pending = !!first && (key !== page?.key || selecting !== page.selecting);
  const more = pending ? null : cursor;

  // Only the directory read is eligible for a network retry. A server
  // response (including 503) still requires an explicit manual retry.
  useEffect(() => {
    if (!first) return;
    if (pending && cursor) { setCursor(null); return; }
    if (!pending && !more) return;
    const query = new URLSearchParams(key).get("q");
    const typing = query && query !== new URLSearchParams(page?.key).get("q");
    const controller = new AbortController();
    setFailed(false);
    let reconnects = 0;
    let timer: number;
    const resume = () => {
      if (controller.signal.aborted) return;
      window.removeEventListener("online", resume);
      window.clearTimeout(timer);
      reconnects++;
      setFailed(false);
      void load();
    };
    async function load() {
      try {
        const data = await request<DirectoryPage>({ ...more, key, selecting },controller.signal);
        if (controller.signal.aborted) return;
        if (data.key !== key) throw new Error("Unexpected client page");
        if (more && !data.append) {
          resetSelection();
          setChanged(true);
        } else setChanged(false);
        setPage(prev => data.append && prev && prev.revision === data.revision
          ? { ...data, rows: [...prev.rows,...data.rows], contacts: prev.contacts }
          : data);
        setCursor(null);
      } catch (error) {
        if (controller.signal.aborted) return;
        setFailed(true);
        if (error instanceof TypeError) {
          // The browser can report online before the failed fetch settles.
          // Also handle a second reset while the accept queue is draining.
          window.addEventListener("online", resume);
          if (reconnects < directoryRetries && navigator.onLine) timer = window.setTimeout(resume, directoryRetryDelay(reconnects));
        }
      }
    }
    timer = window.setTimeout(load, !more && typing ? 160 : 0);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      window.removeEventListener("online", resume);
    };
  }, [first,key,page?.key,selecting,more,cursor,pending,attempt,resetSelection]);

  const previewKey = preview && directoryKey(preview);
  const [estimate,setEstimate] = useState<{ key: string; count: number | null } | null>(null);
  useEffect(() => {
    if (!first || previewKey === null) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const data = await request<{ count: number }>({ key: previewKey, preview: true },controller.signal);
        if (!controller.signal.aborted) setEstimate({key:previewKey,count:data.count});
      } catch {
        if (!controller.signal.aborted) setEstimate({key:previewKey,count:null});
      }
    },120);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [first, previewKey]);

  const rows = page?.rows;
  const items = useMemo(() => rows ? unpackClients(rows) : [], [rows]);
  const result = useMemo(() => page ? { ...page, rows: items } : directoryResult(local,state),[page,items,local,state]);
  const options = useMemo(() => page?.options ?? optionsFor(local),[page,local]);
  function loadMore(lane?: ClientStatus) {
    if (!page || pending || cursor) return;
    const offset = lane ? items.filter(c => c.status === lane).length : items.length;
    setCursor({key,revision:page.revision,offset,lane});
  }
  return {
    ...result, options, preview: page ? unpackClients(page.preview)[0] ?? null : null, contacts: page?.contacts ?? result.rows,
    previewCount: !preview ? 0 : !first ? countMatches(local,preview) : estimate?.key === previewKey ? estimate.count : undefined,
    pending, loading: !!more, failed: failed && (pending || !!more), changed, loadMore,
    retry: () => retry(n => n+1),
  };
}
