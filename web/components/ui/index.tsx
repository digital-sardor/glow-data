import Link from "next/link";
import {
  cloneElement, useId, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type InputHTMLAttributes,
  type ReactElement, type ReactNode,
} from "react";
import { icons, type IconName } from "./icons";

export type { IconName };
const ZERO = BigInt(0);
type Variant = "primary" | "secondary" | "ghost" | "quiet" | "danger" | "good";
type Size = "sm" | "md" | "lg";

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");
const buttonClass = (variant: Variant = "secondary", size: Size = "md", block = false, extra?: string) =>
  cx("btn", variant !== "secondary" && `btn-${variant}`, size !== "md" && `btn-${size}`, block && "btn-block", extra);

export function Icon({ name, size, className, label }: { name: IconName; size?: number; className?: string; label?: string }) {
  return <svg className={cx("icon", className)} viewBox="0 0 24 24" width={size} height={size}
    aria-hidden={label ? undefined : true} role={label ? "img" : undefined} aria-label={label}
    dangerouslySetInnerHTML={{ __html: icons[name] }} />;
}

export function Button({ children, variant, size, icon, block, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant; size?: Size; icon?: IconName; block?: boolean;
}) {
  return <button className={buttonClass(variant, size, block, className)} {...props}>
    {icon && <Icon name={icon} />}{children}
  </button>;
}

export function ActionLink({ href, children, variant, size, icon, block, className, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string; children: ReactNode; variant?: Variant; size?: Size; icon?: IconName; block?: boolean;
}) {
  return <Link className={buttonClass(variant, size, block, className)} href={href} {...props}>
    {icon && <Icon name={icon} />}{children}
  </Link>;
}

export function Field({ label, children, hint }: { label: string; children: ReactElement<{ id?: string; "aria-describedby"?: string }>; hint?: ReactNode }) {
  const generatedId = useId();
  const id = children.props.id ?? generatedId;
  const hintId = hint ? id + "-hint" : undefined;
  const described = [children.props["aria-describedby"], hintId].filter(Boolean).join(" ") || undefined;
  return <div className="field ui-field">
    <label htmlFor={id}>{label}</label>
    {cloneElement(children, { id, "aria-describedby": described })}
    {hint && <p className="field-hint" id={hintId}>{hint}</p>}
  </div>;
}

export function Input({ label, hint, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode }) {
  return <Field label={label} hint={hint}><input {...props} /></Field>;
}

/** Денежное поле: число справа, «сум» внутри поля. */
export function MoneyInput({ label, hint, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode }) {
  const generatedId = useId();
  const id = props.id ?? generatedId;
  return <div className="field ui-field field-money">
    <label htmlFor={id}>{label}</label>
    <input id={id} type="number" inputMode="numeric" min={0} step={1} {...props}
      aria-describedby={[props["aria-describedby"], hint ? id + "-hint" : ""].filter(Boolean).join(" ") || undefined} />
    <span className="unit-in" aria-hidden="true" style={hint ? { bottom: "auto", top: 24 } : undefined}>сум</span>
    {hint && <p className="field-hint" id={id + "-hint"}>{hint}</p>}
  </div>;
}

export function Section({ title, children, id, count, description, action, icon, className, flush }: {
  title: string; children: ReactNode; id?: string; count?: number; description?: ReactNode; action?: ReactNode;
  icon?: IconName; className?: string; flush?: boolean;
}) {
  const headingId = useId();
  return <section id={id} aria-labelledby={headingId} className={cx("card ui-section", flush && "card-flush", className)}>
    <div className="card-head">
      <div>
        <h2 id={headingId}>{icon && <Icon name={icon} />}{title}{count !== undefined && <span className="count" aria-hidden="true">{count}</span>}</h2>
        {description && <p className="card-desc">{description}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>;
}

export function PageHeader({ title, subtitle, back, backLabel = "Назад", actions, children }: {
  title: string; subtitle?: ReactNode; back?: string; backLabel?: string; actions?: ReactNode; children?: ReactNode;
}) {
  return <header className="page-head enter">
    <div className="page-head-row">
      <div className="page-head-title">
        {back && <Link className="back-link" href={back} aria-label={backLabel}><Icon name="chevron-left" /></Link>}
        <div><h1>{title}</h1>{subtitle && <p className="page-sub">{subtitle}</p>}</div>
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
    {children}
  </header>;
}

export function Stack({ children, small }: { children: ReactNode; small?: boolean }) {
  return <div className={small ? "stack-sm" : "stack ui-stack"}>{children}</div>;
}

export function Row({ children, center }: { children: ReactNode; center?: boolean }) {
  return <div className={cx("row ui-row", center && "row-center")}>{children}</div>;
}

export function Notice({ children, error = false, tone }: { children: ReactNode; error?: boolean; tone?: "good" | "accent" }) {
  return <p className="ui-notice" role={error ? "alert" : "status"} data-tone={tone}>
    <Icon name={error ? "error" : tone === "good" ? "success" : "info"} />
    <span>{children}</span>
  </p>;
}

export function Banner({ children, tone = "accent", icon }: { children: ReactNode; tone?: "accent" | "warn" | "bad" | "good"; icon?: IconName }) {
  return <div className={`banner banner-${tone}`}>
    <Icon name={icon ?? (tone === "warn" ? "warn" : tone === "bad" ? "error" : tone === "good" ? "success" : "info")} />
    <div>{children}</div>
  </div>;
}

export type Tone = "neutral" | "accent" | "good" | "warn" | "bad" | "outline";
export function Tag({ children, tone = "neutral", icon, now }: { children: ReactNode; tone?: Tone; icon?: IconName; now?: boolean }) {
  return <span className={cx("tag", tone !== "neutral" && `tag-${tone}`, icon && "has-icon", now && "tag-now")}>
    {icon && <Icon name={icon} />}{children}
  </span>;
}

export function Empty({ icon = "empty", title, children, action }: { icon?: IconName; title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="empty">
    <span className="empty-icon"><Icon name={icon} /></span>
    <p>{title}</p>
    {children && <p>{children}</p>}
    {action}
  </div>;
}

export function Disclosure({ summary, children, icon, open, quiet, id }: {
  summary: string; children: ReactNode; icon?: IconName; open?: boolean; quiet?: boolean; id?: string;
}) {
  return <details className={cx("disclosure", quiet && "disclosure-quiet")} open={open} id={id}>
    <summary>{icon && <Icon name={icon} />}<span>{summary}</span><Icon name="chevron-down" className="chev" /></summary>
    <div className="disclosure-body">{children}</div>
  </details>;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "·";
}

export function Avatar({ name, size }: { name: string; size?: "sm" | "lg" }) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return <span className={cx("avatar", size && `avatar-${size}`)} data-tone={hash % 4} aria-hidden="true">{initials(name)}</span>;
}

/** Сумма в сумах: число и единица. Текст элемента — «1 000 000 сум». */
export function Money({ value, signed, tone }: { value: string | number | bigint; signed?: boolean; tone?: "auto" }) {
  const amount = BigInt(value);
  const sign = signed && amount > ZERO ? "+" : amount < ZERO ? "−" : "";
  const abs = amount < ZERO ? -amount : amount;
  return <span className={cx("money", tone === "auto" && amount < ZERO && "money-neg")}>
    {sign}{abs.toLocaleString("ru-RU")}<span className="unit"> сум</span>
  </span>;
}

/** Короткая сумма для плиток: «35,8 млн». */
export function shortMoney(value: number) {
  const abs = Math.abs(value);
  const sign = value < 0 ? "−" : "";
  if (abs >= 1_000_000) return { number: sign + (abs / 1_000_000).toLocaleString("ru-RU", { maximumFractionDigits: abs >= 100_000_000 ? 0 : 2, minimumFractionDigits: abs >= 100_000_000 ? 0 : 2 }), unit: "млн" };
  if (abs >= 1_000) return { number: sign + Math.round(abs / 1_000).toLocaleString("ru-RU"), unit: "тыс" };
  return { number: sign + abs.toLocaleString("ru-RU"), unit: "сум" };
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}
