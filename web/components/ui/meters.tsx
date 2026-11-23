import type { CSSProperties, ReactNode } from "react";
import "./v9.css";

/* UI kit v9 · шкалы: цель месяца, загрузка, ёмкость, «день окупается». Одна шкала на все случаи.
   Цвет не говорит один: у каждой части есть подпись, у цели — метка с числом. */

export type MeterPart = { value: number; label: string; tone?: "accent" | "good" | "warn" | "bad" | "soft" | "hatch" };

export function Meter({ label, total, parts, target, targetLabel, head, foot, size = "md" }: {
  label: string;
  /** Полная шкала (100 %): потолок, ёмкость, цель ×1,2 — что угодно в одних единицах с частями. */ total: number;
  parts: MeterPart[];
  /** Отметка на шкале (цель, точка окупаемости) и её подпись. */ target?: number; targetLabel?: string;
  /** Строка над шкалой: главное число слева, пояснение справа. */ head?: ReactNode;
  foot?: ReactNode; size?: "md" | "lg";
}) {
  const share = (value: number) => `${Math.max(0, Math.min(100, (value / total) * 100))}%`;
  const describe = parts.map(part => `${part.label}`).join("; ");
  return <div className="meter" data-size={size}>
    {head && <div className="meter-head">{head}</div>}
    <div className="meter-track" role="img" aria-label={`${label}: ${describe}${targetLabel ? `; ${targetLabel}` : ""}`}>
      {parts.map((part, index) => <i key={index} data-tone={part.tone ?? "accent"} style={{ width: share(part.value) }} />)}
      {target !== undefined && <span className="meter-target" style={{ ["--at" as string]: share(target) } as CSSProperties} />}
    </div>
    <ul className="meter-legend" aria-hidden="true">
      {parts.map((part, index) => <li key={index}><i data-tone={part.tone ?? "accent"} />{part.label}</li>)}
      {targetLabel && <li className="meter-legend-target"><i />{targetLabel}</li>}
    </ul>
    {foot && <div className="meter-foot">{foot}</div>}
  </div>;
}
