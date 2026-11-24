export const tiers = { basic: "Базовая", pro: "Pro" };
export const states = { trial: "Пробный", active: "Оплачена", overdue: "Просрочена", cancelled: "Отменена" };
export const stages = { new: "Новый", demo: "Показ", trial: "Пробный", paid: "Оплатил", lost: "Отказ" };
export const methods = { cash: "Наличные", transfer: "Перевод", payme: "Payme", click: "Click" };
export const inboxStates = { new: "Новое", working: "В работе", resolved: "Решено" };
export type Tier = keyof typeof tiers;
export type Cabinet = {
  cabinet_id: string;
  email: string;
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
};
export type Message = {
  id: string;
  cabinet_id: string;
  body: string;
  submitted_at: string;
  status: keyof typeof inboxStates;
  note: string;
};
export type CabinetDetail = Cabinet & { weekly: Week[]; features: string[]; payments: Payment[]; messages: Message[] };
export type Overview = {
  metrics: Record<
    | "cabinets"
    | "active_7d"
    | "active_30d"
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
  todo: {
    kind: "lead" | "cabinet" | "trial" | "overdue" | "message";
    target: string;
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
  due_on: string | null;
  note: string;
  cabinet_id: string | null;
};
export type Invitation = {
  id: string;
  code: string;
  tier: Tier;
  trial_days: number;
  valid_until: string;
  lead_id: string | null;
  used_by: string | null;
};
export type Sales = { leads: Lead[]; invitations: Invitation[]; invite_only: boolean };
export type Billing = {
  monthly: { month: string; income_sum: number }[];
  tariffs: { tier: Tier; price_sum: number | null; period_months: number; trial_days: number }[];
  payments: Payment[];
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
export type Product = {
  cohorts: { cohort: string; size: number; age: number; active: number; incomplete: boolean }[];
  features: { feature: string; cabinets: number }[];
  cabinets: number;
  visits: number;
  photos: number;
  upgrades: number;
};
export type Flag = {
  id: string;
  cabinet_id: string | null;
  feature: string;
  enabled: boolean | null;
  tier: Tier | null;
};
export type System = {
  database_bytes: number;
  storage_bytes: number;
  cabinets: number;
  sessions: number;
  errors: { occurred_at: string; area: string; code: string }[];
  flags: Flag[];
  settings: { invite_only: boolean; self_tier: boolean; downgrade_expired: boolean; show_internal: boolean; announcement: string };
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
export const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(),
  );
export const day = (value?: string | null, short = false) =>
  value
    ? new Date(value).toLocaleDateString("ru-RU", {
        timeZone: zone,
        day: "2-digit",
        month: "2-digit",
        ...(short ? {} : { year: "numeric" }),
      })
    : "—";
export const addDays = (iso: string, count: number) =>
  new Date(Date.parse(iso.slice(0, 10)) + count * 86400000).toISOString().slice(0, 10);
export const money = (n: number | null) => (n == null ? "Цена не задана" : n.toLocaleString("ru-RU") + " сум");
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
export const expiry = (c: Pick<Cabinet, "status" | "paid_until" | "trial_until">) =>
  c.status === "trial" ? c.trial_until : c.paid_until || c.trial_until;
