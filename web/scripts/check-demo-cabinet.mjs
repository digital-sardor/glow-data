// Сверка учебного кабинета с генератором. В базу и хранилище ничего не пишет.
import { checkDemoCabinet, demoEmail } from "./demo-cabinet-data.mjs";

checkDemoCabinet(demoEmail());
