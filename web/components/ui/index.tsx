import Link from "next/link";
import {
  cloneElement, useId, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type InputHTMLAttributes,
  type ReactElement, type ReactNode,
} from "react";
import { icons, type IconName } from "./icons";
import { PhotoPreview } from "./photo-preview";
import { EmptyArt, type EmptyArtName } from "./empty-art";
import { DateInput } from "./pickers";
import { fullNumber, roundedMoney, shortMoney as shortMoneyText } from "../../lib/money-format";

export type { IconName };
const ZERO = BigInt(0);
type Variant = "primary" | "secondary" | "ghost" | "quiet" | "danger" | "good";
type Size = "sm" | "md" | "lg";

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");
const buttonClass = (variant: Variant = "secondary", size: Size = "md", block = false, extra?: string) =>
  cx("btn", variant !== "secondary" && `btn-${variant}`, size !== "md" && `btn-${size}`, block && "btn-block", extra);

export function Icon({ name, size, className, label, weight = "regular" }: {
  name: IconName; size?: number; className?: string; label?: string; weight?: "regular" | "duotone";
}) {
  const Glyph = icons[name];
  return <Glyph className={cx("icon icon-phosphor", className)} size={size} weight={weight}
    aria-hidden={label ? undefined : true} role={label ? "img" : undefined} aria-label={label} />;
}

export function Button({ children, variant, size, icon, block, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant; size?: Size; icon?: IconName; block?: boolean;
}) {
  return <button className={buttonClass(variant, size, block, className)} {...props}>
    {icon && <Icon name={icon} />}{children}
  </button>;
}

// Закрытые страницы с данными клиента запрашиваем только после явного перехода.
const privateRoute = (href: string) => href.startsWith("/cabinet") || href.startsWith("/medical/") || href === "/admin" || href.startsWith("/admin/");
export function ActionLink({ href, children, variant, size, icon, block, className, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string; children: ReactNode; variant?: Variant; size?: Size; icon?: IconName; block?: boolean;
}) {
  const content = <>{icon && <Icon name={icon} />}{children}</>;
  const classes = buttonClass(variant, size, block, className);
  // Object URLs represent local files. A router prefetch turns their UUID into a spurious page request.
  if (props.download != null || href.startsWith("blob:")) {
    return <a className={classes} href={href} {...props}>{content}</a>;
  }
  return <Link className={classes} prefetch={privateRoute(href) ? false : undefined} href={href} {...props}>{content}</Link>;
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
  // Дата — со своим календарём (меню на ноутбуке, лист снизу на телефоне); печатать можно как раньше.
  if (props.type === "date") return <Field label={label} hint={hint}><DateInput {...props} /></Field>;
  return <Field label={label} hint={hint}><input {...props} /></Field>;
}

export { MoneyInput } from "./money-input";
export { DateInput, Select, Sheet } from "./pickers";

export function Section({ title, children, id, count, description, action, icon, className, flush }: {
  title: string; children: ReactNode; id?: string; count?: number; description?: ReactNode; action?: ReactNode;
  icon?: IconName; className?: string; flush?: boolean;
}) {
  const headingId = useId();
  return <section id={id} aria-labelledby={headingId} className={cx("card ui-section", flush && "card-flush", className)}>
    <div className="card-head">
      <div>
        <h2 id={headingId}>{icon && <Icon name={icon} weight="duotone" />}{title}{count !== undefined && <span className="count" aria-hidden="true">{count}</span>}</h2>
        {description && <p className="card-desc">{description}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>;
}

export function PageHeader({ title, subtitle, portrait, back, backLabel = "Назад", actions, children }: {
  title: string; subtitle?: ReactNode; portrait?: ReactNode; back?: string; backLabel?: string; actions?: ReactNode; children?: ReactNode;
}) {
  return <header className="page-head enter">
    <div className="page-head-row">
      <div className="page-head-title">
        {back && <Link className="back-link" prefetch={privateRoute(back) ? false : undefined} href={back} aria-label={backLabel}><Icon name="chevron-left" /></Link>}
        {portrait}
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

/** Строка-алерт: значок, одна-две строки текста и действие справа. Вместо карточки-героя ради одной фразы (A-004, B-010). */
export function AlertRow({ title, children, action, tone = "neutral", icon = "info" }: {
  title: ReactNode; children?: ReactNode; action?: ReactNode; tone?: "neutral" | "accent" | "warn" | "bad" | "good"; icon?: IconName;
}) {
  return <div className="alert-row" data-tone={tone} role="status">
    <span className="alert-row-mark" aria-hidden="true"><Icon name={icon} /></span>
    <div className="alert-row-text"><b>{title}</b>{children && <span>{children}</span>}</div>
    {action && <div className="alert-row-action">{action}</div>}
  </div>;
}

export type Tone = "neutral" | "accent" | "good" | "warn" | "bad" | "outline";
export function Tag({ children, tone = "neutral", icon, now }: { children: ReactNode; tone?: Tone; icon?: IconName; now?: boolean }) {
  return <span className={cx("tag", tone !== "neutral" && `tag-${tone}`, icon && "has-icon", now && "tag-now")}>
    {icon && <Icon name={icon} />}{children}
  </span>;
}

/** `art` — линейный рисунок v9 вместо значка (для больших пустых состояний: первый вход, пустой раздел). */
export function Empty({ icon = "empty", art, title, children, action }: { icon?: IconName; art?: EmptyArtName; title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="empty" data-art={art ? "" : undefined}>
    {art ? <EmptyArt name={art} /> : <span className="empty-icon"><Icon name={icon} weight="duotone" /></span>}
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
  // Первая буква — целым символом, без эмодзи и знаков (находка T3-07: «😀Лола» давала «��» и расхождение сервера и браузера).
  const letter = (word: string) => Array.from(word).find(char => /\p{L}|\p{N}/u.test(char)) ?? "";
  const parts = name.trim().split(/\s+/).map(letter).filter(Boolean);
  return ((parts[0] ?? "") + (parts[1] ?? "")).toUpperCase() || "·";
}

export function Avatar({ name, size, photoId, thumbHash }: {
  name: string; size?: "sm" | "lg"; photoId?: string | null; thumbHash?: string | null;
}) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return <span className={cx("avatar", size && `avatar-${size}`)} data-tone={hash % 6} aria-hidden="true">
    {initials(name)}{photoId && <PhotoPreview id={photoId} hash={thumbHash} alt="" className="avatar-photo" />}
  </span>;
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

/** Короткая сумма для плиток — общее правило D-037, см. lib/money-format.ts. */
export { shortMoney, compactMoney } from "../../lib/money-format";

/** Сумма в плитке: целиком («15 750 000 сум»), а если плитка узкая — коротко («15,750 млн сум»).
    Переключает CSS по ширине плитки (контейнер .fit-box); для диктора — всегда полная сумма. */
export function FitMoney({ value, unit, rounded }: { value: number; unit?: "млн" | "тыс" | "сум";
  /** Точная сумма стоит рядом мелко — коротко можно округлить до одной цифры («36,5 млн»). */ rounded?: boolean }) {
  const short = (rounded ? roundedMoney : shortMoneyText)(value, value === 0 ? "сум" : unit);
  return <span className="fit-money">
    <span className="fit-full">{fullNumber(value)}<span className="unit"> сум</span></span>
    <span className="fit-short" aria-hidden="true">{short.number}<span className="unit"> {short.unit === "сум" ? "сум" : `${short.unit} сум`}</span></span>
  </span>;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}
