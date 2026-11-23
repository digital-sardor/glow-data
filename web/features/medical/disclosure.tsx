"use client";

import { useEffect, useRef, type ComponentProps } from "react";
import "./medical.css";
import { Disclosure } from "../../components/ui";

export function MedicalDisclosure(props: ComponentProps<typeof Disclosure>) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function reveal() {
      if (location.hash !== "#" + props.id) return;
      const details = ref.current?.querySelector("details");
      if (details) details.open = true;
    }
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [props.id]);
  return (
    <div ref={ref} data-medical={props.id}>
      <Disclosure {...props} />
    </div>
  );
}
