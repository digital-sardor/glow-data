import type { ModuleSlots } from "../tier/slots";
import { Forecast, forecastPreview, OpenVials, vialsPreview } from "./planning";
import { Inventory, inventoryPreview, Suppliers, suppliersPreview, Reactions, reactionsPreview } from "./registers";
import "./stock2.css";

export const slots: ModuleSlots = {
  stock: [
    { feature:"stockForecast", load:Forecast, preview:forecastPreview },
    { feature:"openVials", load:OpenVials, preview:vialsPreview },
    { feature:"inventory", load:Inventory, preview:inventoryPreview },
    { feature:"suppliers", load:Suppliers, preview:suppliersPreview },
    { feature:"batchReactions", load:Reactions, preview:reactionsPreview },
  ],
};
