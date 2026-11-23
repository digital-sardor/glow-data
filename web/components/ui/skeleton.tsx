/* Скелет на время загрузки экрана (находка U, раздел 5): форма будущей страницы вместо белого экрана. */
export function Skeleton({ kind }: { kind: "today" | "clients" }) {
  return <div className="page skel" aria-busy="true" aria-live="polite">
    <span className="visually-hidden">Загружаем…</span>
    <div className="skel-head"><i className="skel-line skel-title" /><i className="skel-line skel-sub" /></div>
    {kind === "today" && <><div className="skel-week">{Array.from({ length: 7 }, (_, i) => <i key={i} />)}</div>
      <div className="skel-card">{Array.from({ length: 4 }, (_, i) => <i key={i} className="skel-row" />)}</div></>}
    {kind === "clients" && <><i className="skel-line skel-search" />
      <div className="skel-card">{Array.from({ length: 7 }, (_, i) => <i key={i} className="skel-row" />)}</div></>}
  </div>;
}
