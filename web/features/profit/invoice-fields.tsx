"use client";

import { useState } from "react";
import { Input } from "../../components/ui";
import { fullNumber } from "../../lib/money-format";
import { convertInvoice } from "./fx";

export function InvoiceFields() {
  const [usd, setUsd] = useState(""),
    [rate, setRate] = useState("");
  const invoice = convertInvoice(usd, rate);
  return (
    <>
      <Input
        name="usd"
        label="Сумма всего счёта, USD"
        inputMode="decimal"
        value={usd}
        onChange={(e) => setUsd(e.target.value)}
        required
      />
      <Input
        name="rate"
        label="Курс за 1 USD, сум"
        inputMode="decimal"
        value={rate}
        onChange={(e) => setRate(e.target.value)}
        required
      />
      <p aria-live="polite">
        {invoice && (
          <>
            Стоимость партии в учёте — <b>{fullNumber(invoice.total)} сум</b>
          </>
        )}
      </p>
    </>
  );
}
