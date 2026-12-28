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
  discountReason?: string;
  paymentDay?: "visit" | "today";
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

function envelope(raw: string | null, generation: string | null, now: number) {
  if (!raw) return null;
  try {
    const value=JSON.parse(raw);
    if (value.generation===generation && Number.isFinite(value.savedAt) && value.savedAt<=now && now-value.savedAt<ttl &&
        typeof value.payload==="string" && typeof value.iv==="string") return value;
  } catch {}
  return null;
}

// Closing a visit is shared by tabs of this login only. The server supplies the
// session-bound secret already used by DraftVault. Never persist the key.
const encoder=new TextEncoder();
async function sessionKey(seed:string){
  if (!seed) throw new Error("Нет активного сеанса");
  const material=await crypto.subtle.digest("SHA-256",encoder.encode("visit-v2:"+seed));
  return crypto.subtle.importKey("raw",material,"AES-GCM",false,["encrypt","decrypt"]);
}
const binary=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export async function restoreCloseDraft(storage:DraftStorage,key:string,seed:string,now=Date.now()){
  const raw=storage.getItem(key),saved=envelope(raw,draftGeneration(storage),now);
  if (!saved) {
    if(raw)storage.removeItem(key);
    return null;
  }
  try {
    const data=await crypto.subtle.decrypt({name:"AES-GCM",iv:binary(saved.iv),
      additionalData:encoder.encode(key+":"+saved.savedAt)},await sessionKey(seed),binary(saved.payload));
    return readCloseDraft(JSON.parse(new TextDecoder().decode(data)));
  }catch{return null}
}

export async function saveCloseDraft(storage:DraftStorage,key:string,draft:CloseDraft,generation:string|null,
  seed:string,now=Date.now(),allowed=()=>true){
  if(generation!==draftGeneration(storage))return;
  const prior=storage.getItem(key);
  if (prior && JSON.stringify(await restoreCloseDraft(storage,key,seed,now))===JSON.stringify(draft)) {
    if(allowed() && generation===draftGeneration(storage) && storage.getItem(key)===prior)return prior;
    return;
  }
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const bytes=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:encoder.encode(key+":"+now)},
    await sessionKey(seed),encoder.encode(JSON.stringify(draft)));
  if(!allowed() || generation!==draftGeneration(storage))return;
  const raw=JSON.stringify({savedAt:now,generation,iv:btoa(String.fromCharCode(...iv)),
    payload:btoa(String.fromCharCode(...new Uint8Array(bytes)))});
  storage.setItem(key,raw);
  if(generation!==draftGeneration(storage)&&storage.getItem(key)===raw)storage.removeItem(key);
  return raw;
}

export function removeExpiredCloseDrafts(storage: DraftStorage, now = Date.now()) {
  for (const key of draftKeys(storage)) if(!envelope(storage.getItem(key),draftGeneration(storage),now))storage.removeItem(key);
}

export function clearCloseDrafts(storage: DraftStorage) {
  // Forms in other tabs still hold the previous generation and cannot write it back.
  storage.setItem(generationKey, String(Date.now()));
  for (const key of draftKeys(storage)) storage.removeItem(key);
}
