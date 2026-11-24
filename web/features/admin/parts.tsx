import type { ReactNode } from "react";
import Link from "next/link";
import { Field, Icon } from "../../components/ui";
import { ADMIN_SECTIONS, AdminShell, type AdminSectionKey } from "../../components/ui/admin-shell";
import { ownerLogout } from "./auth-actions";
import { inAdmin } from "../../lib/admin-session";
import { QuickActions } from "./quick-actions";
import "./workspace.css";

export async function Frame({ section, children }: { section: AdminSectionKey; children: ReactNode }) {
  const owner = await inAdmin(async sql => {
    const [profile] = await sql`select admin.owner_name() as name`;
    return profile.name as string;
  });
  return (
    <AdminShell
      current={section}
      items={ADMIN_SECTIONS}
      owner={owner}
      logout={
        <form action={ownerLogout}>
          <button className="adm-link adm-link-rail adm-logout">
            <Icon name="logout" />
            <span className="adm-link-label">Выйти</span>
          </button>
        </form>
      }
    >
      <div className="page"><div className="adm-quick"><QuickActions /></div>{children}</div>
    </AdminShell>
  );
}
export function Pick({
  label,
  name,
  values,
  value,
  required,
}: {
  label: string;
  name: string;
  values: Record<string, string>;
  value?: string | null;
  required?: boolean;
}) {
  return (
    <Field label={label}>
      <select name={name} defaultValue={value ?? ""} required={required}>
        {Object.entries(values).map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </Field>
  );
}
export function TextBox({
  label,
  name,
  value,
  maxLength = 1500,
  required,
}: {
  label: string;
  name: string;
  value?: string | null;
  maxLength?: number;
  required?: boolean;
}) {
  return (
    <Field label={label}>
      <textarea name={name} defaultValue={value || ""} maxLength={maxLength} required={required} rows={3} />
    </Field>
  );
}
export function DateField({
  label,
  name,
  value,
  required,
  min,
  max,
}: {
  label: string;
  name: string;
  value?: string | null;
  required?: boolean;
  min?: string;
  max?: string;
}) {
  return (
    <Field label={label}>
      <input type="date" name={name} defaultValue={value || ""} required={required} min={min} max={max} />
    </Field>
  );
}
export function Hidden({ name, value }: { name: string; value: string }) {
  return <input type="hidden" name={name} value={value} />;
}
export function ListRow({
  title,
  sub,
  end,
  href,
}: {
  title: ReactNode;
  sub?: ReactNode;
  end?: ReactNode;
  href?: string;
}) {
  const body = (
    <>
      <span className="lrow-main">
        <span className="lrow-title">{title}</span>
        {sub && <span className="lrow-sub">{sub}</span>}
      </span>
      {end && <span className="lrow-end">{end}</span>}
    </>
  );
  return (
    <li>
      {href ? (
        <Link prefetch={false} className="lrow" href={href}>
          {body}
        </Link>
      ) : (
        <div className="lrow">{body}</div>
      )}
    </li>
  );
}
export function Views({
  label,
  current,
  links,
}: {
  label: string;
  current: string;
  links: { key: string; name: string; href: string }[];
}) {
  return (
    <nav className="seg" aria-label={label}>
      {links.map((l) => (
        <Link key={l.key} prefetch={false} href={l.href} aria-current={current === l.key ? "page" : undefined}>
          {l.name}
        </Link>
      ))}
    </nav>
  );
}
