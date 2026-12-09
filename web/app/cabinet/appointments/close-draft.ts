import type { PaymentMethodValue } from "../payment-fields";

const prefix = "glow-close-draft:";
const generationKey = "glow-draft-generation";
const ttl = 24 * 60 * 60 * 1000;

export const draftKey = (cabinetId: string, appointmentId: string) => `${prefix}${cabinetId}:${appointmentId}`;
type DraftStorage = Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">;
export const draftGeneration = (storage: DraftStorage) => storage.getItem(generationKey);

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

function readCloseDraft(draft: Partial<CloseDraft> | null): CloseDraft | null {
  if (!draft?.amounts) return null;
  const { serviceName, amounts, batch, quantity, nextWindow, agreement, notes, from, to, useAdvance, freeOk } = draft;
  const textFields = [serviceName, amounts.price, amounts.discount, amounts.received, batch, quantity, nextWindow, agreement, notes, from, to];
  if (!textFields.every(value => typeof value === "string") || typeof useAdvance !== "boolean" || typeof freeOk !== "boolean") return null;
  return draft as CloseDraft;
}

function draftKeys(storage: DraftStorage) {
  return Array.from({ length: storage.length }, (_, index) => storage.key(index))
    .filter((key): key is string => Boolean(key?.startsWith(prefix)));
}

export function restoreCloseDraft(storage: DraftStorage, key: string, now = Date.now()) {
  const raw = storage.getItem(key);
  if (raw === null) return null;
  try {
    const saved = JSON.parse(raw);
    if (saved && Number.isFinite(saved.savedAt) && saved.savedAt <= now && now - saved.savedAt < ttl
        && saved.generation === draftGeneration(storage)) {
      const draft = readCloseDraft(saved.draft);
      if (draft) return draft;
    }
  } catch { /* повреждённый черновик */ }
  storage.removeItem(key);
  return null;
}

export function saveCloseDraft(storage: DraftStorage, key: string, draft: CloseDraft, generation: string | null, now = Date.now()) {
  if (generation !== draftGeneration(storage)) return;
  if (JSON.stringify(restoreCloseDraft(storage, key, now)) === JSON.stringify(draft)) return;
  const raw = JSON.stringify({ savedAt: now, generation, draft });
  storage.setItem(key, raw);
  if (generation !== draftGeneration(storage) && storage.getItem(key) === raw) storage.removeItem(key);
}

export function removeExpiredCloseDrafts(storage: DraftStorage, now = Date.now()) {
  for (const key of draftKeys(storage)) restoreCloseDraft(storage, key, now);
}

export function clearCloseDrafts(storage: DraftStorage) {
  // Forms in other tabs still hold the previous generation and cannot write it back.
  storage.setItem(generationKey, String(Date.now()));
  for (const key of draftKeys(storage)) storage.removeItem(key);
}
