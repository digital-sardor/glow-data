"use client";

import { createContext, useContext } from "react";

/** Quantity is expressed in product units ("0.3", "1"), never in money or thousandths. */
export type VisitPreset = {
  service?: string;
  price?: string;
  batch?: string;
  quantity?: string;
  range?: { from: string; to: string };
};
export type VisitEditor = {
  service: string;
  discount: string;
  discountReason: string;
  setDiscountReason: (value:string)=>void;
  batch: string;
  quantity: string;
  apply: (preset: VisitPreset) => void;
};
export const VisitEditorContext = createContext<VisitEditor | null>(null);
export const useVisitEditor = () => useContext(VisitEditorContext);
