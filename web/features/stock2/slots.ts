import type { ModuleSlots } from "../tier/slots";
import { Forecast, forecastPreview, OpenVials, vialsPreview } from "./planning";
import "./stock2.css";

export const slots: ModuleSlots = {
  stock: [
    { feature:"stockForecast", Component:Forecast, preview:forecastPreview },
    { feature:"openVials", Component:OpenVials, preview:vialsPreview },
  ],
};
