import type { ModuleSlots } from "../tier/slots";
import { cabinet } from "../../lib/practice";
import { Expenses } from "./expenses";
import { Goal, Profit } from "./report";

import { Installments, Deposit } from "./course";
import { Purchases, MarginAlerts } from "./purchases";
import {
  cashPreview,
  debtPreview,
  depositPreview,
  forecastPreview,
  goalPreview,
  installmentPreview,
  marginsPreview,
  purchasesPreview,
} from "./previews";
import { Forecast } from "./forecast";
import { AppointmentPromise, FinanceCash, Promises } from "./payments";

export const slots: ModuleSlots = {
  client: [
    { feature: "paymentPromises", load: Promises, preview: debtPreview },
    { feature: "installments", load: Installments, preview: installmentPreview },
  ],
  appointment: [
    { feature: "paymentPromises", load: AppointmentPromise, preview: debtPreview },
    { feature: "bookingDeposits", load: Deposit, preview: depositPreview },
  ],
  stock: [
    { feature: "usdPurchases", load: Purchases, preview: purchasesPreview },
  ],
  settingsExpenses: [
    {
      feature: "expenses",
      load: Expenses,
      preview: () =>
        cabinet(async (sql) => {
          const [r] = await sql`select count(*)::int as n from glow.expenses where reversal_of is null`;
          return { label: "Расходов в журнале кабинета", value: r.n };
        }),
    },
  ],
  finances: [
    {
      feature: "profit",
      load: Profit,
      preview: ({ from, to, clientId }) =>
        cabinet(async (sql) => {
          if (clientId) return null;
          const [r] = await sql`select after_costs from glow.finance_totals(${from},${to},null)`;
          return {
            label: "За выбранный период после списания препаратов",
            value: Number(r.after_costs),
            unit: "сум",
          };
        }),
    },
    { feature: "incomeGoal", load: Goal, preview: goalPreview },
    { feature: "forecast", load: Forecast, preview: forecastPreview },
    { feature: "cashCheck", load: FinanceCash, preview: cashPreview },
    // «Маржа услуг» — во вкладке «Услуги» «Финансов» строками «после препарата остаётся», не на «Препаратах» (K, 24.11).
    { feature: "marginAlerts", load: MarginAlerts, preview: marginsPreview },
  ],
};
