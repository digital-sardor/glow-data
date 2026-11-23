/* Скелет на время загрузки экрана (находка U, раздел 5): форма будущей страницы вместо белого экрана. */
export function Skeleton({ kind }: { kind: "today" | "clients" | "finances" | "report" | "stock" }) {
  // «Финансы»: шапка и выбор периода уже на месте — каркас только у плиток, графика и списков.
  if (kind === "finances") return <div className="skel skel-part" aria-busy="true" aria-live="polite">
    <span className="visually-hidden">Считаем суммы за период…</span>
    <i className="skel-line skel-sub" />
    <div className="skel-kpis">{Array.from({ length: 5 }, (_, i) => <i key={i} />)}</div>
    <div className="skel-cols"><div className="skel-card"><i className="skel-chart" /></div><div className="skel-card">{Array.from({ length: 4 }, (_, i) => <i key={i} className="skel-row" />)}</div></div>
  </div>;
  return <div className="page skel" aria-busy="true" aria-live="polite">
    <span className="visually-hidden">Загружаем…</span>
    <div className="skel-head"><i className="skel-line skel-title" /><i className="skel-line skel-sub" /></div>
    {kind === "today" && <><div className="skel-week">{Array.from({ length: 7 }, (_, i) => <i key={i} />)}</div>
      <div className="skel-card">{Array.from({ length: 4 }, (_, i) => <i key={i} className="skel-row" />)}</div></>}
    {kind === "report" && <><i className="skel-line skel-search" />
      <div className="skel-kpis">{Array.from({ length: 4 }, (_, i) => <i key={i} />)}</div>
      <div className="skel-card"><i className="skel-chart" /></div></>}
    {kind === "stock" && <><div className="skel-kpis">{Array.from({ length: 4 }, (_, i) => <i key={i} />)}</div>
      <i className="skel-line skel-search" />
      <div className="skel-card">{Array.from({ length: 5 }, (_, i) => <i key={i} className="skel-row" />)}</div></>}
    {kind === "clients" && <><i className="skel-line skel-search" />
      <div className="skel-card">{Array.from({ length: 7 }, (_, i) => <i key={i} className="skel-row" />)}</div></>}
  </div>;
}
