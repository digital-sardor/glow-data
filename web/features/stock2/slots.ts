import type { ModuleSlots } from "../tier/slots";
import { Forecast, forecastPreview, OpenVials, vialsPreview } from "./planning";
import { Inventory, inventoryPreview, Suppliers, suppliersPreview, Reactions, reactionsPreview } from "./registers";
import "./stock2.css";

export const slots: ModuleSlots = {
  stock: [
    { feature:"stockForecast", Component:Forecast, preview:forecastPreview },
    { feature:"openVials", Component:OpenVials, preview:vialsPreview },
    { feature:"inventory", Component:Inventory, preview:inventoryPreview },
    { feature:"suppliers", Component:Suppliers, preview:suppliersPreview },
    { feature:"batchReactions", Component:Reactions, preview:reactionsPreview },
  ],
};
