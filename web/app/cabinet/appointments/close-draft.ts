import type { PaymentMethodValue } from "../payment-fields";

export const draftKey = (id: string) => `glow-close-draft:${id}`;

export type CloseDraft = {
  quantityVersion?: 2;
  serviceName: string;
  amounts: { price: string; discount: string; received: string };
  batch: string;
  quantity: string;
  method?: PaymentMethodValue;
  nextWindow: string;
  useAdvance: boolean;
  agreement: string;
  notes: string;
  from: string;
  to: string;
  freeOk: boolean;
};

export function readCloseDraft(raw: string): CloseDraft | null {
  const draft = JSON.parse(raw) as Partial<CloseDraft> | null;
  if (!draft?.amounts) return null;
  const { serviceName, amounts, batch, quantity, nextWindow, agreement, notes, from, to, useAdvance, freeOk } = draft;
  const textFields = [serviceName, amounts.price, amounts.discount, amounts.received, batch, quantity, nextWindow, agreement, notes, from, to];
  if (!textFields.every(value => typeof value === "string") || typeof useAdvance !== "boolean" || typeof freeOk !== "boolean") return null;
  return draft as CloseDraft;
}
