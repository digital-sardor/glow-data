/* Скелет на время загрузки экрана (находка U, раздел 5): форма будущей страницы вместо белого экрана. */
export function Skeleton({ kind }: { kind: "today" | "clients" | "finances" | "analytics" | "report" | "stock" }) {
  if (kind === "finances" || kind === "analytics") {
    const analytics = kind === "analytics";
    return <div className="skel skel-part" data-report={kind} aria-busy="true" role="status">
      <span className="visually-hidden">{analytics ? "Загружаем аналитику…" : "Считаем суммы за период…"}</span>
      <div className="skel-kpis">{Array.from({ length: analytics ? 3 : 5 }, (_, i) => <i key={i} />)}</div>
      <i className="skel-tabs" />
      <div className="skel-cols">
        <div className="skel-card"><i className="skel-line skel-sub" /><i className="skel-chart" /></div>
        <div className="skel-card"><i className="skel-line skel-sub" /><i className="skel-chart" /></div>
      </div>
    </div>;
  }
  return <div className="page skel" aria-busy="true" aria-live="polite">
    <span className="visually-hidden">Загружаем…</span>
    <div className="skel-head"><i className="skel-line skel-title" /><i className="skel-line skel-sub" /></div>
    {kind === "today" && <><div className="skel-week">{Array.from({ length: 7 }, (_, i) => <i key={i} />)}</div>
      <div className="skel-card">{Array.from({ length: 4 }, (_, i) => <i key={i} className="skel-row" />)}</div></>}
    {kind === "report" && <><i className="skel-line skel-search" /><Skeleton kind="analytics" /></>}
    {kind === "stock" && <><div className="skel-kpis">{Array.from({ length: 4 }, (_, i) => <i key={i} />)}</div>
      <i className="skel-line skel-search" />
      <div className="skel-card">{Array.from({ length: 5 }, (_, i) => <i key={i} className="skel-row" />)}</div></>}
    {kind === "clients" && <><i className="skel-line skel-search" />
      <div className="skel-card">{Array.from({ length: 7 }, (_, i) => <i key={i} className="skel-row" />)}</div></>}
  </div>;
}
