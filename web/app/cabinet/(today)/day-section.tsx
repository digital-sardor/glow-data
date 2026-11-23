"use client";

import { useEffect, useRef, type ComponentProps } from "react";
import { Icon, Section } from "../../../components/ui";

export function DaySection({ collapsedSummary, children, ...props }: ComponentProps<typeof Section> & {
  collapsedSummary?: string;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function reveal() {
      if (details.current && props.id && location.hash.slice(1) === props.id) details.current.open = true;
    }
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [props.id, collapsedSummary]);
  if (!collapsedSummary) return <Section {...props}>{children}</Section>;
  return <section className={props.className} id={props.id} aria-label={props.title}>
    <details className="disclosure" ref={details}>
      <summary>{props.icon && <Icon name={props.icon} />}<span>{collapsedSummary}</span><Icon name="chevron-down" className="chev" /></summary>
      <div className="disclosure-body">{children}</div>
    </details>
  </section>;
}
