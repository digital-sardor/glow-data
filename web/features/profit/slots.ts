import type { ModuleSlots } from "../tier/slots";
import { cabinet } from "../../lib/practice";
import { Expenses } from "./expenses";
import { Goal, Profit } from "./report";

import { Forecast } from "./forecast";
import { AppointmentPromise, FinanceCash, Promises } from "./payments";

export const slots: ModuleSlots = {
  client: [{feature:"paymentPromises",Component:Promises}],
  appointment: [{feature:"paymentPromises",Component:AppointmentPromise}],
  settingsExpenses: [{ feature:"expenses", Component:Expenses, preview:()=>cabinet(async sql => {
    const [r]=await sql`select count(*)::int as n from glow.expenses where reversal_of is null`;
    return {label:"Расходов в журнале кабинета",value:r.n};
  }) }],
  finances: [
    {feature:"profit",Component:Profit,preview:({from,to,clientId})=>cabinet(async sql=>{
      if (clientId) return null;
      const [r]=await sql`select after_costs from glow.finance_totals(${from},${to},null)`;
      return {label:"За выбранный период после списания препаратов",value:Number(r.after_costs),unit:"сум"};
    })},
    {feature:"incomeGoal",Component:Goal},
    {feature:"forecast",Component:Forecast},
    {feature:"cashCheck",Component:FinanceCash},
  ],
};
