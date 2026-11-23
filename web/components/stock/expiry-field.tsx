"use client";

import { useState } from "react";
import { Icon, Input } from "../ui";

/** «Годен до» в приходе: срок в прошлом — частая опечатка в годе (находка T3-06), поэтому просим подтвердить. */
export function ExpiryField({ today }: { today: string }) {
  const [value, setValue] = useState("");
  const late = value !== "" && value < today;
  return <>
    <Input label="Годен до" type="date" name="expiry" required value={value} onChange={event => setValue(event.target.value)} />
    {late && <div className="refund-warn st-expired-warn" role="alert">
      <p><Icon name="info" /><span><b>Срок годности уже прошёл.</b> Проверьте год. Просроченная партия не считается в остатке на складе.</span></p>
      <label className="check-row"><input type="checkbox" name="confirmExpired" required />Да, партия просрочена</label>
    </div>}
  </>;
}
