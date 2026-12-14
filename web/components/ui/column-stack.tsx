import { useId } from "react";

type Slice = { height: number; fill: string };

/** Один силуэт для всей стопки. Длина сегмента не зависит от радиуса.
 * Тонкая разделительная линия лежит поверх стыка. */
export function ColumnStack({ x, baseline, width, slices, down = false, index }: {
  x: number; baseline: number; width: number; slices: Slice[]; down?: boolean; index: number;
}) {
  const clip = useId();
  const visible = slices.filter(slice => slice.height > 0);
  const height = visible.reduce((total, slice) => total + slice.height, 0);
  if (!height || width <= 0) return null;
  const r = Math.min(5, width * .2, height / 2);
  const sign = down ? 1 : -1;
  const tip = baseline + sign * height;
  const bend = tip - sign * r;
  const right = x + width;
  const outline = `M${x},${baseline} V${bend} Q${x},${tip} ${x + r},${tip}
    H${right - r} Q${right},${tip} ${right},${bend} V${baseline}Z`;
  let edge = baseline;
  return <g className={down ? "draw-bar-neg" : "draw-bar"} style={{ animationDelay: `${Math.min(index, 6) * 16}ms` }}>
    <defs><clipPath id={clip}><path d={outline} /></clipPath></defs>
    <g clipPath={`url(#${clip})`}>
      {visible.map((slice, i) => {
        const start = edge;
        edge += sign * slice.height;
        const divide = i > 0 && slice.height >= 3 && visible[i-1].height >= 3;
        return <g key={i}>
          <rect x={x} y={Math.min(start, edge)} width={width} height={slice.height} fill={slice.fill} />
          {divide && <line x1={x} x2={right} y1={start} y2={start} stroke="var(--surface)" strokeWidth={1.25} />}
        </g>;
      })}
    </g>
  </g>;
}
