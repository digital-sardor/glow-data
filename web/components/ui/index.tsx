import Link from "next/link";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

export function Button({ children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className="ui-button" {...props}>{children}</button>;
}

export function ActionLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link className="ui-button" href={href}>{children}</Link>;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="ui-field"><span>{label}</span>{children}</label>;
}

export function Input({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return <Field label={label}><input {...props} /></Field>;
}

export function Section({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return <section id={id} className="ui-section"><h2>{title}</h2>{children}</section>;
}

export function Stack({ children }: { children: ReactNode }) {
  return <div className="ui-stack">{children}</div>;
}

export function Row({ children }: { children: ReactNode }) {
  return <div className="ui-row">{children}</div>;
}

export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <p className="ui-notice" role={error ? "alert" : "status"}>{children}</p>;
}
