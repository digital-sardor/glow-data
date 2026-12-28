export const tiers = { basic: "Базовая", pro: "Pro" };
export const states = { trial: "Пробный", active: "Оплачена", overdue: "Просрочена", cancelled: "Отменена" };
export const stages = { new: "Новый", demo: "Показ", trial: "Пробный", paid: "Оплатил", lost: "Отказ" };
export const methods = { cash: "Наличные", transfer: "Перевод", payme: "Payme", click: "Click" };
export const inboxStates = { new: "Новое", working: "В работе", resolved: "Решено" };
export type Tier = keyof typeof tiers;
export type Cabinet = {
  revision?: string;
  cabinet_id: string;
  email: string;
  tag: string;
  panel_kind: "customer" | "internal" | "training";
  owner_name: string | null;
  cabinet_title: string | null;
  registered_at: string | null;
  named_at: string | null;
  last_active: string | null;
  first_client: string | null;
  first_visit: string | null;
  second_week: string | null;
  clients: number;
  visits: number;
  visits_30d: number;
  photos: number;
  storage_bytes: number;
  tier: Tier;
  status: keyof typeof states | "none";
  paid_until: string | null;
  trial_until: string | null;
  price_sum: number | null;
  period_months: number | null;
  agreed_price_sum: number | null;
  assigned_tier: Tier;
  blocked: boolean;
  note: string | null;
  contact: string | null;
  next_action: string | null;
  due_on: string | null;
  source: string | null;
  health: "active" | "new" | "silent" | "at_risk";
};
export type Week = { week: string; registrations: number; active: number; visits: number };
export type Payment = {
  id: string;
  cabinet_id: string;
  amount_sum: number;
  method: keyof typeof methods;
  paid_on: string;
  reversal_of: string | null;
  promo_code?: string;
  discount_pct?: number;
};
export type Message = {
  id: string;
  cabinet_id: string;
  body: string;
  submitted_at: string;
  status: keyof typeof inboxStates;
  note: string;
  tag: string;
};
export type CabinetDetail = Cabinet & { weekly: Week[]; features: string[]; touches: Touch[]; payments: Payment[]; messages: Message[] };
export type Overview = {
  metrics: { mrr_previous: number | null; new_pro_30d: number } & Record<
    | "cabinets"
    | "active_7d"
    | "active_30d"
    | "previous_active_7d"
    | "previous_new_30d"
    | "new_30d"
    | "registered_yesterday"
    | "new_month"
    | "basic"
    | "pro"
    | "mrr_sum"
    | "overdue"
    | "overdue_period_sum"
    | "unpriced"
    | "income_sum",
    number
  >;
  funnel: Record<"registered" | "named" | "first_client" | "first_visit" | "returned_week_two", number>;
  weekly: Week[];
  goals: { cabinet_goal: number; income_goal_sum: number } | null;
  unread: number;
  todo: {
    kind: "lead" | "cabinet" | "trial" | "overdue" | "message";
    target: string;
    id: string;
    source_day: string;
    label: string;
    day: string | null;
  }[];
  risk: Pick<Cabinet, "cabinet_id" | "cabinet_title" | "email" | "last_active">[];
};
export type FilterSpec = {
  filter: string;
  query: string;
  additional?: string[];
  sort: { key: string; dir: "asc" | "desc" } | null;
};
export type SavedFilter = { id: string; name: string; filters: FilterSpec };
export type Lead = {
  id: string;
  name: string;
  contact: string;
  source: string;
  stage: keyof typeof stages;
  next_action: string;
  loss_reason: string;
  due_time: string | null;
  due_on: string | null;
  note: string;
  cabinet_id: string | null;
};
export const contactMedia = { telegram: "Telegram", whatsapp: "WhatsApp", call: "Звонок", email: "Почта", other: "Другое" };
export type Touch = { id: string; medium: keyof typeof contactMedia; note: string; created_at: string };
export type LeadDetail = Lead & { touches: Touch[]; history: { action: string; when: string; stage: Lead["stage"] | null }[] };
export type Invitation = {
  id: string;
  code: string;
  tier: Tier;
  trial_days: number;
  valid_until: string;
  lead_id: string | null;
  used_by: string | null;
};
export type Sales = { funnel: Record<"new" | "demo" | "trial" | "paid", number>; leads: Lead[]; invitations: Invitation[]; invite_only: boolean };
export type Billing = {
  monthly: { month: string; income_sum: number }[];
  tariffs: { tier: Tier; price_sum: number | null; annual_price_sum: number | null; period_months: number; trial_days: number }[];
  payments: Payment[];
  expenses: { id: string; title: string; category: "hosting" | "ads" | "other"; incurred_on: string; amount_sum: number }[];
  promotions: { id: string; code: string; discount: number; valid_until: string; enabled: boolean }[];
  churn: { cancelled: number; base: number; lifetime_days: number | null };
  subscriptions: Pick<
    Cabinet,
    "cabinet_id" | "email" | "owner_name" | "cabinet_title" | "tier" | "status" | "paid_until" | "trial_until" | "price_sum" | "period_months"
  >[];
};
export type News = {
  id: string;
  title: string;
  body: string;
  published: boolean;
  published_at: string | null;
  updated_at: string;
};
export type Inbox = { inbox: Message[]; news: News[]; announcement: string };
export type Journey = Record<"registered"|"first_clients"|"bookings"|"completed"|"repeated"|"upgraded"|"trials"|"converted"|
  "base1"|"base7"|"base30"|"day1"|"day7"|"day30",number> & {median_days:number|null};
export type Product = {
  journey?: Journey;
  cohorts: { cohort: string; size: number; age: number; active: number; incomplete: boolean }[];
  features: { feature: string; cabinets: number }[];
  cabinets: number;
  visits: number;
  photos: number;
  upgrades: number;
  usage: { cabinet_id: string; features: string[] }[];
  topics: { tag: string; count: number }[];
  ideas: { id: string; title: string; status: keyof typeof ideaStates; note: string }[];
};
export const ideaStates = { new: "Новая", next: "Запланирована", doing: "В работе", done: "Сделана", declined: "Отложена" };
export type Flag = {
  id: string;
  cabinet_id: string | null;
  feature: string;
  enabled: boolean | null;
  tier: Tier | null;
};
export type OwnerSecurity = {
  otp_enabled: boolean;
  sessions: { id: string; started_at: string; expires_at: string; current: boolean }[];
};
export type System = {
  runtime?: {operation:string; hits:number; failed:number; median:number|null; p95:number|null; slow:number}[];
  errors_week?: number;
  database_bytes: number;
  storage_bytes: number;
  cabinets: number;
  sessions: number;
  errors: { occurred_at: string; area: string; code: string }[];
  flags: Flag[];
  owner_name: string;
  observation: { deployed_at: string | null; deployed_version: string | null; backup_at: string | null;
    vercel_requests: number | null; vercel_transfer_mb: number | null; measured_on: string | null };
  settings: { invite_only: boolean; self_tier: boolean; downgrade_expired: boolean; show_internal: boolean; announcement: string; service_name: string; owner_contact: string; invoice_details: string };
};
export type Journal = {
  id: number;
  actor: string;
  action: string;
  target: string | null;
  cabinet_id: string | null;
  occurred_at: string;
  details: Record<string, string | number | boolean> & {
    before?: Record<string, string | number | boolean | null>;
    after?: Record<string, string | number | boolean | null>;
  };
};

const zone = "Asia/Tashkent";
const businessDate = new Intl.DateTimeFormat("sv-SE", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" });
export const tashkentDay = (iso: string) => iso.length === 10 ? iso : businessDate.format(new Date(iso));
export const today = () => businessDate.format(new Date());
const shortDay = new Intl.DateTimeFormat("ru-RU", {timeZone:zone,day:"2-digit",month:"2-digit"});
const longDay = new Intl.DateTimeFormat("ru-RU", {timeZone:zone,day:"2-digit",month:"2-digit",year:"numeric"});
export const day = (value?: string | null, short = false) =>
  value ? (short ? shortDay : longDay).format(new Date(value)) : "—";
export const addDays = (iso: string, count: number) =>
  new Date(Date.parse(tashkentDay(iso)) + count * 86400000).toISOString().slice(0, 10);
export const money = (n: number | null) => (n == null ? "Цена не задана" : (n < 0 ? "−" : "") + Math.abs(n).toLocaleString("ru-RU") + " сум");
export const bytes = (n: number) =>
  n < 1024
    ? n + " Б"
    : n < 1048576
      ? Math.ceil(n / 1024) + " КБ"
      : (n / 1048576).toLocaleString("ru-RU", { maximumFractionDigits: 1 }) + " МБ";
export const cabinetUrl = (id: string) => "/admin/cabinets/" + id;
export const cabinetName = (c: Pick<Cabinet, "cabinet_title"> & Partial<Pick<Cabinet, "owner_name">>) =>
  c.cabinet_title || c.owner_name || "Кабинет без названия";
export const ownerLabel = (c: Pick<Cabinet, "cabinet_title" | "owner_name" | "email">) =>
  cabinetName(c);
/** Названия повторяются, особенно у новых кабинетов. Подпись строим по
 * всему справочнику до фильтрации, чтобы она не изменялась при поиске. */
export function cabinetLabels(rows: Cabinet[]) {
  const key = (c: Cabinet) => cabinetName(c).trim().replace(/\s+/g, " ").toLowerCase();
  const frequency = new Map<string, number>();
  for (const row of rows) frequency.set(key(row), (frequency.get(key(row)) ?? 0) + 1);
  const duplicate = (c: Cabinet) => (frequency.get(key(c)) ?? 0) > 1;
  const withEmail = (c: Cabinet) => [...new Set([cabinetName(c), c.email])].filter(Boolean).join(" · ");
  const label = (c: Cabinet) => duplicate(c) ? withEmail(c) : cabinetName(c);
  const detail = (c: Cabinet) => duplicate(c) || !c.owner_name || c.owner_name === cabinetName(c) ? c.email : c.owner_name;
  return { duplicate, withEmail, label, detail };
}

/** Как в SQL продления — одно прибавление интервала с ограничением последним числом. */
export function subscriptionEnd(date: string, paidUntil: string | null, months: number) {
  const [y, m, d] = (paidUntil && paidUntil > date ? paidUntil : date).split("-").map(Number);
  const last = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

export const expiry = (c: Pick<Cabinet, "status" | "paid_until" | "trial_until">) =>
  c.status === "trial" ? c.trial_until : c.paid_until || c.trial_until;
