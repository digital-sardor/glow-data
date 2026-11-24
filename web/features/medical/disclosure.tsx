"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import "./medical.css";
import { Disclosure } from "../../components/ui";

export const LazyFaceEditor = dynamic(() => import("./face-editor").then(module => module.FaceEditor));

export function MedicalDisclosure({ defer, children, ...props }: ComponentProps<typeof Disclosure> & { defer?: boolean }) {
  const [opened, setOpened] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const details = ref.current?.querySelector("details");
    const onToggle = () => { if (defer && details?.open) setOpened(true); };
    details?.addEventListener("toggle", onToggle);
    function reveal() {
      if (location.hash !== "#" + props.id) return;
      if (details) details.open = true;
    }
    reveal();
    window.addEventListener("hashchange", reveal);
    onToggle();
    return () => {
      details?.removeEventListener("toggle", onToggle);
      window.removeEventListener("hashchange", reveal);
    };
  }, [defer, props.id]);
  return (
    <div ref={ref} data-medical={props.id}>
      <Disclosure {...props}>{(!defer || opened) && children}</Disclosure>
    </div>
  );
}
