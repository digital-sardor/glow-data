import { randomUUID } from "node:crypto";
import { Input } from "../../components/ui";

export function ReceiptQuantity() {
  return <><input type="hidden" name="stockKey" value={randomUUID()} />
    <Input label="Количество" name="quantity" inputMode="decimal" maxLength={20} required
      hint="В выбранной единице, до трёх знаков после запятой." /></>;
}
